/*
  Orman yangini erken uyari - sensor dugumu karar mantigi (ESP32)

  Sensorler:
    DHT22  -> GPIO4 (10k pull-up), 3.3 V
    MQ-2   -> AO, 10k/20k bolucu ile GPIO34 (ADC1), modul 5 V
    Alev   -> AO, GPIO35 (ADC1), modul 3.3 V ile beslenir (5 V verirsen bolucu gerekir)

  Akis:
    1) Isinma: MQ-2 isiticisi oturana kadar (ISINMA_SN) duman puani verilmez.
    2) Her saniye uc sensorden ozellik cikarilir:
         alev  : taban degerden dusus (mV) + titreme (std, mV). Gunes isigi dusus yapar ama titremez.
         duman : Rs / taban Rs ve Rs / R0 (temiz hava). Duman Rs'yi dusurur.
         isi   : son 60 sn'deki sicaklik artis hizi (C/dk) + tabandan fark.
    3) Her sensor 0 / 1 (zayif) / 2 (guclu) puan verir; puan PENCERE_SN boyunca hatirlanir.
    4) Durum:
         NORMAL -> SUPHE : toplam puan >= 2   (kameradan fotograf istenir)
         -> ALARM        : toplam >= 3 ve en az 2 farkli sensor, art arda ONAY_SN saniye
         ALARM kilitli kalir; TEMIZ_SN boyunca puan 0 olunca NORMAL'e doner.
    5) Risk modu (30-30 kurali): T > 30 C ve nem < %30 ise pencere uzar, rapor sikligi artar,
       duman esigi hassaslasir.

  Ciktilar Serial'e JSON satiri olarak yazilir. Mesh / MQTT / CoAP gonderimi icin
  sadece olayGonder() fonksiyonunu degistirmen yeter.

  Seri komutlar (115200): "kal" -> MQ-2 R0'i yeniden olc (temiz havada), "esik" -> esikleri yaz
  Kutuphane: "DHT sensor library" (Adafruit)
*/
#include <DHT.h>
#include <Preferences.h>

// ---------------- PINLER / DONANIM ----------------
const char* DUGUM_ID = "N1";
const int PIN_DHT = 4;
const int PIN_MQ2 = 34;
const int PIN_ALEV = 35;

const float BOLUCU = 1.5f;        // 10k/20k: Vao = Vadc * (10+20)/20
const float MQ_RL_K = 1.0f;       // MQ-2 modulundeki yuk direnci (kOhm). Kartta olc: genelde 1k (102)
const float MQ_VC = 5.0f;

// ---------------- ZAMANLAMA ----------------
const uint32_t ISINMA_SN = 180;   // ilk kullanimdan once ayrica 24-48 saat yakili tut
const uint32_t PENCERE_SN = 120;  // puan hafizasi
const uint32_t PENCERE_RISK_SN = 180;
const uint32_t ONAY_SN = 5;       // ALARM icin kosul art arda bu kadar saniye surmeli
const uint32_t SUPHE_BITIS_SN = 60;
const uint32_t TEMIZ_SN = 300;    // ALARM'dan cikis
const uint32_t RAPOR_SN = 60;
const uint32_t RAPOR_RISK_SN = 15;
const float TABAN_TAU_SN = 600.0f; // taban degerler ~10 dk'da yavasca takip eder

// ---------------- ESIKLER (baslangic degeri, testle ayarla) ----------------
// alev: dusus = taban - ortalama (mV), titreme = 1 sn icindeki std (mV)
const float ALEV_ZAYIF_DUSUS = 250, ALEV_ZAYIF_TITREME = 15;
const float ALEV_GUCLU_DUSUS = 600, ALEV_GUCLU_TITREME = 40;
const uint8_t ALEV_SURE_SN = 3;
// duman: oran = Rs / Rs_taban (ani degisim), oran0 = Rs / R0 (temiz havaya gore)
const float DUMAN_ZAYIF_ORAN = 0.80f, DUMAN_ZAYIF_ORAN_RISK = 0.85f;
const float DUMAN_GUCLU_ORAN = 0.60f, DUMAN_GUCLU_ORAN0 = 0.50f;
const uint8_t DUMAN_SURE_SN = 5;
// isi: artis hizi (C/dk) veya tabandan fark (C)
const float ISI_ZAYIF_HIZ = 1.0f, ISI_GUCLU_HIZ = 2.5f;
const float ISI_ZAYIF_FARK = 5.0f, ISI_GUCLU_FARK = 10.0f;
// 30-30 risk kurali (histerezisli)
const float RISK_T = 30.0f, RISK_NEM = 30.0f;

// ---------------- DURUM ----------------
enum Durum { ISINMA, NORMAL, SUPHE, ALARM };
const char* DURUM_AD[] = {"ISINMA", "NORMAL", "SUPHE", "ALARM"};
enum { S_ALEV, S_DUMAN, S_ISI, S_ADET };
const char* SENSOR_AD[] = {"alev", "duman", "isi"};

#define SENSOR_TIPI DHT22   // mavi sensor kullanirsan DHT11 yap
DHT dht(PIN_DHT, SENSOR_TIPI);
Preferences ayar;

Durum durum = ISINMA;
bool riskModu = false;
uint32_t baslangicMs, sonSaniyeMs, sonDhtMs, sonRaporMs, sonAlevOrnekMs;
uint32_t saniye = 0;               // calisma suresi (sn)
uint32_t onaySayac = 0, temizSayac = 0;

// her sensor icin: son zayif / guclu gorulme ani (sn), surekli kosul sayaci, ariza
uint32_t sonZayif[S_ADET], sonGuclu[S_ADET];
uint8_t surekliZayif[S_ADET], surekliGuclu[S_ADET];
bool ariza[S_ADET];
uint8_t puan[S_ADET];

// alev: 100 Hz ornek, 1 sn'lik pencere
const int ALEV_N = 100;
uint16_t alevBuf[ALEV_N];
int alevI = 0;
float alevOrt = 0, alevStd = 0, alevTaban = -1;

// duman
float mqRs = 0, mqTaban = -1, mqR0 = -1, mqOran = 1, mqOran0 = 1;
float r0Toplam = 0; int r0Adet = 0; bool r0Olcuyor = false;

// isi: DHT her 2.5 sn, son 25 olcum (~62 sn)
const int T_N = 25;
float tGecmis[T_N]; uint32_t tZaman[T_N]; int tI = 0, tDolu = 0;
float sicaklik = NAN, nem = NAN, tTaban = NAN, isiHiz = 0;
uint8_t dhtHata = 0;

// --------------------------------------------------------------
void olayGonder(const char* tur) {
  // Buraya mesh / MQTT / CoAP gonderimi gelecek. Simdilik Serial'e JSON.
  Serial.printf("{\"id\":\"%s\",\"tur\":\"%s\",\"sn\":%lu,\"durum\":\"%s\",\"risk\":%d,"
                "\"T\":%.1f,\"nem\":%.1f,\"isiHiz\":%.2f,\"mqOran\":%.2f,\"mqOran0\":%.2f,"
                "\"alevDusus\":%.0f,\"titreme\":%.0f,\"puan\":[%d,%d,%d],\"ariza\":[%d,%d,%d]}\n",
                DUGUM_ID, tur, (unsigned long)saniye, DURUM_AD[durum], riskModu,
                sicaklik, nem, isiHiz, mqOran, mqOran0,
                alevTaban < 0 ? 0 : alevTaban - alevOrt, alevStd,
                puan[0], puan[1], puan[2], ariza[0], ariza[1], ariza[2]);
}

void fotoIste() {
  // Kamera dugumune "fotograf cek" istegi (mesh uzerinden). Simdilik olay olarak yaz.
  olayGonder("foto_iste");
}

float tabanGuncelle(float taban, float deger) {
  if (taban < 0 || isnan(taban)) return deger;
  return taban + (deger - taban) / TABAN_TAU_SN;   // saniyede bir cagrilir
}

// ---------------- SENSOR OKUMA ----------------
void alevOrnekle() {
  alevBuf[alevI++] = analogReadMilliVolts(PIN_ALEV);
  if (alevI < ALEV_N) return;
  alevI = 0;
  float t = 0, k = 0;
  for (int i = 0; i < ALEV_N; i++) t += alevBuf[i];
  alevOrt = t / ALEV_N;
  for (int i = 0; i < ALEV_N; i++) k += (alevBuf[i] - alevOrt) * (alevBuf[i] - alevOrt);
  alevStd = sqrtf(k / ALEV_N);
  // modul AO'su ya 0'a ya ust sinira yapisik ve hic oynamiyorsa ariza
  ariza[S_ALEV] = (alevStd < 0.5f && (alevOrt < 30 || alevOrt > 3200));
}

void mqOku() {
  uint32_t t = 0;
  for (int i = 0; i < 16; i++) t += analogReadMilliVolts(PIN_MQ2);
  float vao = (t / 16.0f) / 1000.0f * BOLUCU;
  ariza[S_DUMAN] = (vao < 0.05f || vao > 4.9f);
  if (ariza[S_DUMAN]) return;
  mqRs = MQ_RL_K * (MQ_VC - vao) / vao;
  if (mqTaban < 0) mqTaban = mqRs;
  mqOran = mqRs / mqTaban;
  mqOran0 = mqR0 > 0 ? mqRs / mqR0 : 1;
  if (r0Olcuyor) {
    r0Toplam += mqRs;
    if (++r0Adet >= 30) {
      mqR0 = r0Toplam / r0Adet;
      ayar.putFloat("r0", mqR0);
      r0Olcuyor = false;
      Serial.printf("# R0 kaydedildi: %.2f kOhm\n", mqR0);
    }
  }
}

void dhtOku() {
  float t = dht.readTemperature(), h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    if (dhtHata < 255) dhtHata++;
    ariza[S_ISI] = dhtHata >= 3;
    return;
  }
  dhtHata = 0; ariza[S_ISI] = false;
  sicaklik = t; nem = h;
  tGecmis[tI] = t; tZaman[tI] = millis();
  tI = (tI + 1) % T_N; if (tDolu < T_N) tDolu++;
  int eski = tDolu < T_N ? 0 : tI;      // en eski olcum
  float dk = (millis() - tZaman[eski]) / 60000.0f;
  isiHiz = dk > 0.3f ? (t - tGecmis[eski]) / dk : 0;
  // risk modu, 2 derece / 5 puan histerezis
  if (!riskModu && t > RISK_T && h < RISK_NEM) { riskModu = true; olayGonder("risk_basladi"); }
  else if (riskModu && (t < RISK_T - 2 || h > RISK_NEM + 5)) { riskModu = false; olayGonder("risk_bitti"); }
}

// ---------------- PUANLAMA ----------------
// kosul art arda 'sure' saniye surerse o seviye "goruldu" sayilir
void seviyeIsle(int s, bool zayif, bool guclu, uint8_t sure) {
  surekliZayif[s] = zayif ? min(surekliZayif[s] + 1, 250) : 0;
  surekliGuclu[s] = guclu ? min(surekliGuclu[s] + 1, 250) : 0;
  if (surekliZayif[s] >= sure) sonZayif[s] = saniye;
  if (surekliGuclu[s] >= sure) sonGuclu[s] = saniye;
}

void puanla() {
  uint32_t pencere = riskModu ? PENCERE_RISK_SN : PENCERE_SN;

  // alev: dusus VE titreme birlikte olmali (gunes isigi titremez)
  float dusus = alevTaban < 0 ? 0 : alevTaban - alevOrt;
  bool aZ = !ariza[S_ALEV] && dusus > ALEV_ZAYIF_DUSUS && alevStd > ALEV_ZAYIF_TITREME;
  bool aG = !ariza[S_ALEV] && dusus > ALEV_GUCLU_DUSUS && alevStd > ALEV_GUCLU_TITREME;
  seviyeIsle(S_ALEV, aZ, aG, ALEV_SURE_SN);

  // duman: isinma bitmeden puan yok
  bool isindi = durum != ISINMA;
  float zEsik = riskModu ? DUMAN_ZAYIF_ORAN_RISK : DUMAN_ZAYIF_ORAN;
  bool dZ = isindi && !ariza[S_DUMAN] && (mqOran < zEsik);
  bool dG = isindi && !ariza[S_DUMAN] && (mqOran < DUMAN_GUCLU_ORAN || (mqR0 > 0 && mqOran0 < DUMAN_GUCLU_ORAN0));
  seviyeIsle(S_DUMAN, dZ, dG, DUMAN_SURE_SN);

  // isi
  float fark = isnan(tTaban) ? 0 : sicaklik - tTaban;
  bool iZ = !ariza[S_ISI] && (isiHiz > ISI_ZAYIF_HIZ || fark > ISI_ZAYIF_FARK);
  bool iG = !ariza[S_ISI] && (isiHiz > ISI_GUCLU_HIZ || fark > ISI_GUCLU_FARK);
  seviyeIsle(S_ISI, iZ, iG, 1);

  for (int s = 0; s < S_ADET; s++) {
    if (ariza[s]) { puan[s] = 0; continue; }
    if (sonGuclu[s] && saniye - sonGuclu[s] <= pencere) puan[s] = 2;
    else if (sonZayif[s] && saniye - sonZayif[s] <= pencere) puan[s] = 1;
    else puan[s] = 0;
  }
}

// ---------------- DURUM MAKINESI ----------------
void durumGec(Durum yeni) {
  if (yeni == durum) return;
  durum = yeni;
  olayGonder("durum");
  if (yeni == SUPHE || yeni == ALARM) fotoIste();
}

void karar() {
  int toplam = 0, aktif = 0, saglam = 0;
  for (int s = 0; s < S_ADET; s++) {
    toplam += puan[s];
    if (puan[s] > 0) aktif++;
    if (!ariza[s]) saglam++;
  }
  // iki sensor arizaliysa tek saglam sensorun guclu sinyali yeterli sayilir
  int gerekenSensor = saglam >= 2 ? 2 : 1;
  bool alarmKosulu = (toplam >= 3 && aktif >= gerekenSensor) || (saglam == 1 && toplam >= 2);

  onaySayac = alarmKosulu ? onaySayac + 1 : 0;
  temizSayac = toplam == 0 ? temizSayac + 1 : 0;

  switch (durum) {
    case ISINMA:
      // isinmada duman puani yok ama alev + isi birlikte yine de alarm verebilir
      if (onaySayac >= ONAY_SN) durumGec(ALARM);
      else if (saniye >= ISINMA_SN) {
        durumGec(NORMAL);
        if (mqR0 < 0) { r0Olcuyor = true; r0Toplam = 0; r0Adet = 0; Serial.println("# R0 olculuyor (30 sn, temiz hava)"); }
      }
      break;
    case NORMAL:
      if (onaySayac >= ONAY_SN) durumGec(ALARM);
      else if (toplam >= 2) durumGec(SUPHE);
      break;
    case SUPHE:
      if (onaySayac >= ONAY_SN) durumGec(ALARM);
      else if (temizSayac >= SUPHE_BITIS_SN) durumGec(NORMAL);
      break;
    case ALARM:
      if (temizSayac >= TEMIZ_SN) durumGec(NORMAL);
      break;
  }

  // tabanlar sadece sakin durumda guncellenir (yangin tabana "yedirilmesin")
  if (durum == NORMAL || durum == ISINMA) {
    if (alevOrt > 0) alevTaban = tabanGuncelle(alevTaban, alevOrt);
    if (mqRs > 0 && !r0Olcuyor) mqTaban = tabanGuncelle(mqTaban, mqRs);
    if (!isnan(sicaklik)) tTaban = isnan(tTaban) ? sicaklik : tTaban + (sicaklik - tTaban) / TABAN_TAU_SN;
  }
}

// ---------------- SERI KOMUTLAR ----------------
void komutOku() {
  if (!Serial.available()) return;
  String k = Serial.readStringUntil('\n'); k.trim();
  if (k == "kal") { r0Olcuyor = true; r0Toplam = 0; r0Adet = 0; Serial.println("# R0 olculuyor (30 sn, temiz hava)"); }
  else if (k == "esik") {
    Serial.printf("# alev zayif %.0f/%.0f guclu %.0f/%.0f mV | duman %.2f/%.2f (R0 %.2f) | isi %.1f/%.1f C/dk\n",
                  ALEV_ZAYIF_DUSUS, ALEV_ZAYIF_TITREME, ALEV_GUCLU_DUSUS, ALEV_GUCLU_TITREME,
                  DUMAN_ZAYIF_ORAN, DUMAN_GUCLU_ORAN, mqR0, ISI_ZAYIF_HIZ, ISI_GUCLU_HIZ);
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_MQ2, ADC_11db);
  analogSetPinAttenuation(PIN_ALEV, ADC_11db);
  dht.begin();
  ayar.begin("dugum", false);
  mqR0 = ayar.getFloat("r0", -1);
  baslangicMs = sonSaniyeMs = sonDhtMs = sonRaporMs = sonAlevOrnekMs = millis();
  Serial.printf("# %s basladi, MQ-2 isinmasi %lu sn, R0 = %.2f\n", DUGUM_ID, (unsigned long)ISINMA_SN, mqR0);
  olayGonder("acilis");
}

void loop() {
  uint32_t simdi = millis();
  if (simdi - sonAlevOrnekMs >= 10) { sonAlevOrnekMs += 10; alevOrnekle(); }   // 100 Hz
  if (simdi - sonDhtMs >= 2500) { sonDhtMs = simdi; dhtOku(); }
  if (simdi - sonSaniyeMs >= 1000) {
    sonSaniyeMs += 1000;
    saniye = (simdi - baslangicMs) / 1000;
    mqOku();
    puanla();
    karar();
  }
  uint32_t raporAraligi = (riskModu || durum >= SUPHE ? RAPOR_RISK_SN : RAPOR_SN) * 1000UL;
  if (simdi - sonRaporMs >= raporAraligi) { sonRaporMs = simdi; olayGonder("rapor"); }
  komutOku();
}
