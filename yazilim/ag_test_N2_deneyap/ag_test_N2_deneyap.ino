/*
  IKI DUGUMLU CoAP TESTI - komsu onayli kademeli alarm (ESP32, 30 pin DOIT)

  Iki kutunun kodu ayni, sadece asagidaki "BU KUTUNUN AYARI" blogu farkli:
    ag_test_N1_mq2      -> MQ-2 olan kutu   (kok dugum, Wi-Fi agini kurar)
    ag_test_N2_deneyap  -> ikinci kutu, artik MQ-2 takili (N1'in agina baglanir)
  Kutularin birbiriyle haberlesmesi icin modem ya da internet gerekmez. N1, sifreler.h'de INTERNET_AG
  yaziliysa iki kutunun olcumlerini bilgisayar olmadan sunucuya da gonderir (internet.h).

  Pinler (iki kutuda da ayni):
    DHT22 out -> D4  | Alev AO -> D35 | Gaz analog -> D34
    Iki kutuda da MQ-2 var, 5 V ile beslenir, AO MUTLAKA gerilim bolucuden gecip D34'e gider.

  CoAP kaynaklari (UDP 5683):
    /sens    olcumler, komsuya onaysiz (NON) POST; GET ile de okunur
    /state   GET: son 120 sn icinde suphe var mi?
    /alarm   kok dugume onayli (CON) POST
    /health  GET: yasam sinyali
    /zaman   PUT {"utc": ms}: sunucu saati ayarlar (kok dugum komsulara iletir), GET: dugumun saati

  Veri (mesaj bicimi v1, yazilim_mimarisi.md):
    Her olcum seri porta "VERI {json}" satiri olarak yazilir. Kok dugum komsudan gelen
    olcumleri de yazar ve /zaman gonderen sunucuya CoAP NON POST /sens ile iletir.
    Alarm ve onemli olaylar "OLAY {json}" satiri olur, sunucuya POST /olay ile gider.
    Sunucu USB ile bagliysa saati seri porttan "Z<utc ms>" komutuyla da ayarlayabilir.

  Karar: 4 olcutten en az 2'si asilirsa SUPHE, komsunun /state kaynagi sorulur.
    m = 0             -> DUSUK (art arda 3 kez olursa ORTA)
    m = 1             -> ORTA, 60 sn sonra yeniden sorulur
    m >= 2            -> YUKSEK (en az 3 dugum ister, bu testte olusmaz)
    3+ olcut          -> komsu beklenmeden ORTA
    komsu cevapsiz    -> ORTA (guvenli taraf)

  Seri monitor 115200. Tek harfli komutlar:
    s = 30 sn yapay suphe   a = deneme alarmi gonder   p = 50 istekle baglanti olcumu
    r = taban degerleri yeniden olc                    ? = yardim
    Z1797300000000 = saati ayarla (UTC milisaniye, sunucu yazilimi kullanir)
  Mavi LED (D2): sonuk = normal, yanip sonen = suphe/DUSUK, surekli = ORTA/YUKSEK

  Kutuphaneler: "DHT sensor library" (Adafruit), "CoAP simple library" (Hirotaka Niisato)
*/
#include <WiFi.h>
#include <WiFiUdp.h>
#include <esp_wifi.h>
#include <esp_system.h>
#include <coap-simple.h>
#include <DHT.h>
#include <Preferences.h>

// ================= BU KUTUNUN AYARI =================
#define DUGUM_NO 2                         // 2 = N1'in agina baglanan dugum
const char* GAZ_MODUL = "MQ-2";
const char* GAZ_KOD = "mq2";                // veri mesajindaki kisa ad
const int   GAZ_ESIK_YUZDE = 30;           // tabana gore artis
const bool  ALEV_YUKSELIR = true;          // true = ciplak alici (alevde yukselir), false = hazir modul (alevde duser)
// ====================================================

const char* AG_ADI   = "YANGIN-TEST";
#include "sifreler.h"   // AG_SIFRE burada; git'e girmez
#if DUGUM_NO == 1 && defined(INTERNET_AG)
#define INTERNET_VAR 1
#include "internet.h"
#endif

const int DUGUM_SAYISI = 2;
const int KOK_NO = 1;
const int KOMSU_NO = DUGUM_NO == 1 ? 2 : 1;
const uint16_t COAP_PORT = 5683;

const int PIN_DHT = 4, PIN_ALEV = 35, PIN_GAZ = 34, PIN_LED = 2;

// ---------------- ESIKLER (baslangic degeri, testle ayarlanacak) ----------------
const float SICAKLIK_HIZ_ESIK = 3.0f;      // C/dk artis
const float NEM_HIZ_ESIK = -8.0f;          // %/dk dusus
const int   ALEV_ESIK_YUZDE = ALEV_YUKSELIR ? 10 : 40;   // yukselen: taban-tavan araliginin yuzdesi (~300 mV), dusen: tabana gore dusus
const float ALEV_TAVAN = 3100.0f;          // mV, ADC ust siniri

// ---------------- SURELER (ms) ----------------
const uint32_t GAZ_ISINMA = 180000;
const uint32_t OLCUT_HATIRLA = 30000;      // olcutler ayni saniyede gelmeyebilir
const uint32_t ONAY_PENCERE = 120000;      // /state: son 120 sn
const uint32_t YENIDEN_SOR_ORTA = 60000;
const uint32_t YENIDEN_SOR_DUSUK = 20000;
const uint32_t SENS_NORMAL = 2000, SENS_SUPHE = 2000;   // sahada 60 sn / 5 sn olacak
const uint32_t KOMSU_KAYIP = 35000;
const uint32_t ACK_BEKLE = 1000;           // her tekrarda iki katina cikar
const uint8_t  DENEME_SAYISI = 4;          // 1+2+4+8 = 15 sn sonra "ulasilamadi"
const uint32_t SUNUCU_KAYIP = 600000;      // 10 dk /zaman gelmezse sunucuya veri gonderimi durur

// ---------------- TURLER ----------------
enum Duzey { NORMAL, DUSUK, ORTA, YUKSEK };
const char* DUZEY_AD[] = {"NORMAL", "DUSUK", "ORTA", "YUKSEK"};
enum { O_SICAKLIK, O_NEM, O_GAZ, O_ALEV, O_ADET };
const char* OLCUT_AD[] = {"sicaklik", "nem", "gaz", "alev"};
enum IstekTur { I_STATE, I_ALARM, I_PING };

struct Istek {
  bool aktif;
  IstekTur tur;
  uint16_t mid;
  uint8_t deneme, enCok;
  uint32_t ilkMs, sonMs, bekle;
  char govde[160];
};

// ilk fonksiyon turlerden sonra gelmeli (Arduino bildirimleri buraya ekler)
IPAddress dugumIp(int no) { return IPAddress(192, 168, 4, no); }

// ---------------- DURUM ----------------
WiFiUDP udp;
Coap coap(udp, 512);
DHT dht(PIN_DHT, DHT22);
Istek istekler[4];
uint16_t siradakiMid;

float sicaklik = NAN, nem = NAN, sicaklikHiz = 0, nemHiz = 0;
const int GECMIS_N = 24;                   // 2.5 sn * 24 = 60 sn
float tGecmis[GECMIS_N], hGecmis[GECMIS_N];
uint32_t zGecmis[GECMIS_N];
int gI = 0, gDolu = 0, dhtHata = 0;

int gazMv = 0, alevMv = 0, gazYuzde = 0, alevYuzde = 0;
float gazTaban = -1, alevTaban = -1;
uint8_t gazSurekli = 0, alevSurekli = 0;

uint32_t olcutMs[O_ADET];                  // son asilma ani, 0 = hic
uint32_t yapayBitis = 0;
int olcutSayisi = 0;

Duzey duzey = NORMAL;
bool suphe = false, sorguVar = false;
uint32_t sonSupheMs = 0, sonSorguMs = 0;
int ardisikSuphe = 0;

uint32_t komsuSonMs = 0;
bool komsuVar = false;
uint32_t sonSensMs = 0, sonSaniyeMs = 0, sonDhtMs = 0, sonYaziMs = 0, sonWifiMs = 0;

bool pingCalisiyor = false;
int pingGiden = 0, pingGelen = 0;
uint32_t pingToplam = 0, pingEnAz = 0, pingEnCok = 0;
const int PING_ADET = 50;
const uint32_t PING_ARA = 100;
bool pingSirada = false;
uint32_t pingSonMs = 0;

uint16_t sonAlarmMid = 0;

// ---------------- VERI KAYDI ----------------
const int MESAJ_SURUMU = 1;
uint32_t bootNo = 0, seqNo = 0;            // bootNo: kac kez acildi (kalici), seqNo: acilistan beri olcum sirasi
int64_t zamanFark = 0;                     // utc_ms - millis()
bool saatVar = false;
uint32_t saatAyarMs = 0;
IPAddress sunucuIp;
bool sunucuVar = false;
uint32_t sunucuSonMs = 0;
bool alarmGeldi = false;

bool gecti(uint32_t once, uint32_t sure) { return millis() - once >= sure; }
uint32_t simdiMs() { uint32_t m = millis(); return m ? m : 1; }   // 0 "hic" demek

bool sonPenceredeSuphe() { return sonSupheMs && !gecti(sonSupheMs, ONAY_PENCERE); }

int rssiOku() {
#if DUGUM_NO == 1
  wifi_sta_list_t liste;
  if (esp_wifi_ap_get_sta_list(&liste) == ESP_OK && liste.num > 0) return liste.sta[0].rssi;
  return 0;
#else
  return WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
#endif
}

// JSON'da NaN gecersiz, okunamayan deger null yazilir
String sayi(float v) { return isnan(v) ? String("null") : String(v, 1); }

// olcum ani, UTC ms; saat henuz ayarlanmadiysa 0
uint64_t utcMs() { return saatVar ? (uint64_t)((int64_t)millis() + zamanFark) : 0; }
String utcStr() { char b[24]; snprintf(b, sizeof(b), "%llu", (unsigned long long)utcMs()); return String(b); }

bool dugumMu(IPAddress ip) {
  for (int n = 1; n <= DUGUM_SAYISI; n++) if (ip == dugumIp(n)) return true;
  return false;
}

// kok dugum: olcum / olay sunucuya iletilir (sunucu /zaman gonderdiyse)
void sunucuyaGonder(const char* yol, const String &json) {
  if (DUGUM_NO != KOK_NO || !sunucuVar) return;
  if (gecti(sunucuSonMs, SUNUCU_KAYIP)) { sunucuVar = false; Serial.println("[SUNUCU] 10 dk ses yok, gonderim durdu"); return; }
  coap.send(sunucuIp, COAP_PORT, yol, COAP_NONCON, COAP_POST, NULL, 0,
            (const uint8_t*)json.c_str(), json.length(), COAP_APPLICATION_JSON, ++siradakiMid);
}

void veriYaz(const String &json) {
  Serial.print("VERI "); Serial.println(json);
  sunucuyaGonder("sens", json);
#ifdef INTERNET_VAR
  internetEkle(false, json);
#endif
}

void olayYaz(const char* tur, const char* ek) {
  char g[200];
  snprintf(g, sizeof(g), "{\"v\":%d,\"id\":\"N%d\",\"boot\":%lu,\"ms\":%lu,\"ts\":%s,\"tur\":\"%s\"%s%s}",
           MESAJ_SURUMU, DUGUM_NO, (unsigned long)bootNo, (unsigned long)millis(), utcStr().c_str(), tur, ek[0] ? "," : "", ek);
  Serial.print("OLAY "); Serial.println(g);
  sunucuyaGonder("olay", String(g));
#ifdef INTERNET_VAR
  internetEkle(true, String(g));
#endif
}

void saatKur(uint64_t utc, const char* kaynak) {
  if (utc < 1600000000000ULL) { Serial.println("[SAAT] gecersiz zaman, yok sayildi"); return; }
  bool ilk = !saatVar;
  zamanFark = (int64_t)utc - (int64_t)millis();
  saatVar = true;
  saatAyarMs = simdiMs();
  if (ilk) {
    Serial.printf("[SAAT] ayarlandi (%s)\n", kaynak);
    char ek[40]; snprintf(ek, sizeof(ek), "\"kaynak\":\"%s\"", kaynak);
    olayYaz("saat_ayarlandi", ek);
  }
}

// kok dugum kendi saatini komsuya iletir
void saatiIlet() {
  if (DUGUM_NO != KOK_NO || !saatVar) return;
  char b[48]; snprintf(b, sizeof(b), "{\"utc\":%llu}", (unsigned long long)utcMs());
  coap.send(dugumIp(KOMSU_NO), COAP_PORT, "zaman", COAP_NONCON, COAP_PUT, NULL, 0,
            (const uint8_t*)b, strlen(b), COAP_APPLICATION_JSON, ++siradakiMid);
}

// ---------------- CoAP: GIDEN ISTEKLER ----------------
void istekYolla(Istek &i) {
  int hedef = i.tur == I_ALARM ? KOK_NO : KOMSU_NO;
  const char* yol = i.tur == I_STATE ? "state" : i.tur == I_ALARM ? "alarm" : "health";
  COAP_METHOD m = i.tur == I_ALARM ? COAP_POST : COAP_GET;
  // ayni mesaj numarasi ile tekrar: alici yinelenen iletiyi ayirt edebilsin
  coap.send(dugumIp(hedef), COAP_PORT, yol, COAP_CON, m, NULL, 0,
            (const uint8_t*)i.govde, strlen(i.govde), i.govde[0] ? COAP_APPLICATION_JSON : COAP_NONE, i.mid);
  i.sonMs = millis();
  i.deneme++;
}

bool istekBaslat(IstekTur tur, const char* govde, uint8_t enCok) {
  for (Istek &i : istekler) {
    if (i.aktif) continue;
    i.aktif = true;
    i.tur = tur;
    if (++siradakiMid == 0) siradakiMid = 1;
    i.mid = siradakiMid;
    i.deneme = 0;
    i.enCok = enCok;
    i.bekle = ACK_BEKLE;
    strlcpy(i.govde, govde, sizeof(i.govde));
    i.ilkMs = millis();
    istekYolla(i);
    return true;
  }
  Serial.println("! istek kuyrugu dolu");
  return false;
}

void pingSonuc(bool geldi, uint32_t sure) {
  if (geldi) {
    pingGelen++;
    pingToplam += sure;
    if (pingGelen == 1 || sure < pingEnAz) pingEnAz = sure;
    if (sure > pingEnCok) pingEnCok = sure;
  }
  if (pingGiden < PING_ADET) { pingSirada = true; return; }
  pingCalisiyor = false;
  Serial.printf("\n[OLCUM] %d istek, %d cevap = %%%.1f", pingGiden, pingGelen, 100.0f * pingGelen / pingGiden);
  if (pingGelen) Serial.printf(" | gidis-donus en az/ort/en cok: %lu/%lu/%lu ms",
                               (unsigned long)pingEnAz, (unsigned long)(pingToplam / pingGelen), (unsigned long)pingEnCok);
  Serial.printf(" | RSSI %d dBm\n\n", rssiOku());
}

void pingYurut() {
  if (!pingSirada || !gecti(pingSonMs, PING_ARA)) return;
  pingSonMs = millis();
  if (istekBaslat(I_PING, "", 1)) { pingSirada = false; pingGiden++; }
}

// ---------------- KARAR ----------------
void alarmGonder(const char* neden) {
  char g[160];
  snprintf(g, sizeof(g), "{\"id\":\"N%d\",\"boot\":%lu,\"ts\":%s,\"duzey\":\"%s\",\"neden\":\"%s\",\"olcut\":%d}",
           DUGUM_NO, (unsigned long)bootNo, utcStr().c_str(), DUZEY_AD[duzey], neden, olcutSayisi);
  if (DUGUM_NO == KOK_NO) {
    Serial.printf("[ALARM] kok dugum kaydetti: %s\n", g);
    char ek[110]; snprintf(ek, sizeof(ek), "\"kaynak\":\"N%d\",\"duzey\":\"%s\",\"neden\":\"%s\"", DUGUM_NO, DUZEY_AD[duzey], neden);
    olayYaz("alarm", ek);
  }
  else { Serial.printf("[ALARM] kok dugume CON gonderiliyor: %s\n", g); istekBaslat(I_ALARM, g, DENEME_SAYISI); }
}

void duzeyGec(Duzey yeni, const char* neden) {
  if (yeni == duzey) return;
  duzey = yeni;
  Serial.printf("\n>>> N%d DUZEY: %s (%s)\n", DUGUM_NO, DUZEY_AD[yeni], neden);
  char ek[100]; snprintf(ek, sizeof(ek), "\"duzey\":\"%s\",\"neden\":\"%s\"", DUZEY_AD[yeni], neden);
  olayYaz("duzey", ek);
  if (yeni >= ORTA) alarmGonder(neden);
}

void komsuyaSor() {
  if (sorguVar) return;
  Serial.printf("[CoAP] N%d'ye GET /state\n", KOMSU_NO);
  sonSorguMs = millis();
  sorguVar = istekBaslat(I_STATE, "", DENEME_SAYISI);
}

// m: onaylayan komsu sayisi, -1 = hicbir komsuya ulasilamadi
void onaySonucu(int m) {
  sorguVar = false;
  if (m < 0) Serial.println("[ONAY] komsu cevap vermedi");
  else Serial.printf("[ONAY] m = %d\n", m);

  if (!suphe && !sonPenceredeSuphe()) { ardisikSuphe = 0; duzeyGec(NORMAL, "suphe bitti"); return; }
  if (m >= 2) duzeyGec(YUKSEK, "iki komsu onayladi");
  else if (m == 1) duzeyGec(ORTA, "komsu onayladi");
  else if (!suphe) duzeyGec(NORMAL, "suphe bitti");
  else if (m < 0) duzeyGec(ORTA, "komsuya ulasilamadi");
  else if (olcutSayisi >= 3) duzeyGec(ORTA, "3 olcut asildi");
  else if (ardisikSuphe >= 3) duzeyGec(ORTA, "art arda 3 suphe");
  else duzeyGec(DUSUK, "komsu onaylamadi");
}

void karar() {
  olcutSayisi = 0;
  for (int i = 0; i < O_ADET; i++)
    if (olcutMs[i] && !gecti(olcutMs[i], OLCUT_HATIRLA)) olcutSayisi++;
  if (yapayBitis) {
    if ((int32_t)(yapayBitis - millis()) > 0) olcutSayisi = max(olcutSayisi, 2);
    else { yapayBitis = 0; Serial.println("[TEST] yapay suphe bitti"); }
  }

  bool yeni = olcutSayisi >= 2;
  if (sonSupheMs && gecti(sonSupheMs, ONAY_PENCERE)) { sonSupheMs = 0; ardisikSuphe = 0; }
  if (yeni) sonSupheMs = simdiMs();

  if (yeni && !suphe) {
    ardisikSuphe++;
    Serial.printf("\n>>> N%d SUPHE (%d olcut:", DUGUM_NO, olcutSayisi);
    if (yapayBitis) Serial.print(" yapay");
    for (int i = 0; i < O_ADET; i++)
      if (olcutMs[i] && !gecti(olcutMs[i], OLCUT_HATIRLA)) Serial.printf(" %s", OLCUT_AD[i]);
    Serial.printf(") art arda %d\n", ardisikSuphe);
    suphe = true;
    komsuyaSor();
  } else if (!yeni && suphe) {
    suphe = false;
    Serial.println("[KARAR] olcutler esik altina indi");
  }

  if (suphe && olcutSayisi >= 3 && duzey < ORTA) duzeyGec(ORTA, "3 olcut asildi");

  if (!sorguVar) {
    if (suphe && duzey == NORMAL) komsuyaSor();          // ilk sorgu gonderilememisse
    else if (duzey >= ORTA && gecti(sonSorguMs, YENIDEN_SOR_ORTA)) komsuyaSor();
    else if (duzey == DUSUK && gecti(sonSorguMs, YENIDEN_SOR_DUSUK)) {
      if (suphe) { ardisikSuphe++; komsuyaSor(); }       // suphe suruyor, bir kez daha say
      else duzeyGec(NORMAL, "suphe bitti");
    }
  }
}

// ---------------- CoAP: GELENLER ----------------
void komsuDuyuldu(IPAddress ip) {
  if (ip != dugumIp(KOMSU_NO)) return;
  komsuSonMs = simdiMs();
  if (!komsuVar) { komsuVar = true; Serial.printf("\n*** N%d ILE BAGLANTI VAR ***\n", KOMSU_NO); }
}

void govdeAl(CoapPacket &p, char* hedef, size_t boy) {
  size_t n = p.payload ? min(p.payloadlen, boy - 1) : 0;
  if (n) memcpy(hedef, p.payload, n);
  hedef[n] = 0;
}

void cevapla(CoapPacket &p, IPAddress ip, int port, const char* govde, COAP_RESPONSE_CODE kod) {
  if (p.type != COAP_CON) return;          // onaysiz iletiye cevap verilmez
  coap.sendResponse(ip, port, p.messageid, govde, strlen(govde), kod, COAP_APPLICATION_JSON, p.token, p.tokenlen);
}

// Olcum mesaji v1. Ham alanlar: T, H, alev_mv, gaz_mv. gazY / alevY / olcut / duzey dugumun kendi hesabi.
String sensJson() {
  String s = "{\"v\":" + String(MESAJ_SURUMU) + ",\"id\":\"N" + String(DUGUM_NO) + "\",\"boot\":" + String(bootNo);
  s += ",\"seq\":" + String(seqNo) + ",\"ms\":" + String(millis()) + ",\"ts\":" + utcStr();
  s += ",\"T\":" + sayi(sicaklik) + ",\"H\":" + sayi(nem);
  s += ",\"alev_mv\":" + String(alevMv) + ",\"gaz_mv\":" + String(gazMv) + ",\"gaz_modul\":\"" + GAZ_KOD + "\"";
  s += ",\"isinma\":" + String(millis() < GAZ_ISINMA ? 1 : 0) + ",\"rssi\":" + String(rssiOku());
  s += ",\"gazY\":" + String(gazYuzde) + ",\"alevY\":" + String(alevYuzde);
  s += ",\"olcut\":" + String(olcutSayisi) + ",\"duzey\":\"" + DUZEY_AD[duzey] + "\"}";
  return s;
}

void sensIstegi(CoapPacket &p, IPAddress ip, int port) {
  komsuDuyuldu(ip);
  if (p.code == COAP_POST) {
    char g[400]; govdeAl(p, g, sizeof(g));
    cevapla(p, ip, port, "", COAP_CHANGED);
    if (DUGUM_NO == KOK_NO) veriYaz(String(g));          // komsunun olcumu sunucuya
    else Serial.printf("[CoAP] gelen /sens: %s\n", g);
  } else if (p.code == COAP_GET) cevapla(p, ip, port, sensJson().c_str(), COAP_CONTENT);
  else cevapla(p, ip, port, "", COAP_METHOD_NOT_ALLOWED);
}

void stateIstegi(CoapPacket &p, IPAddress ip, int port) {
  komsuDuyuldu(ip);
  if (p.code != COAP_GET) { cevapla(p, ip, port, "", COAP_METHOD_NOT_ALLOWED); return; }
  bool var = sonPenceredeSuphe();
  char g[80];
  snprintf(g, sizeof(g), "{\"id\":\"N%d\",\"suphe\":%d,\"duzey\":\"%s\"}", DUGUM_NO, var, DUZEY_AD[duzey]);
  cevapla(p, ip, port, g, COAP_CONTENT);
  Serial.printf("[CoAP] /state soruldu, cevap: suphe = %s\n", var ? "EVET" : "hayir");
}

void alarmIstegi(CoapPacket &p, IPAddress ip, int port) {
  komsuDuyuldu(ip);
  if (p.code != COAP_POST) { cevapla(p, ip, port, "", COAP_METHOD_NOT_ALLOWED); return; }
  cevapla(p, ip, port, "", COAP_CHANGED);
  if (alarmGeldi && p.messageid == sonAlarmMid) return;   // ACK kaybolmus, ayni alarm tekrar geldi
  alarmGeldi = true;
  sonAlarmMid = p.messageid;
  char g[200]; govdeAl(p, g, sizeof(g));
  Serial.printf("\n!!! KOK DUGUME ALARM GELDI: %s\n\n", g);
  String ek = "\"kaynak\":\"komsu\",\"alarm\":" + String(g[0] == '{' ? g : "null");
  olayYaz("alarm", ek.c_str());
}

// PUT {"utc": 1797300000123} : saat. Kok dugum ayni zamani komsulara iletir.
void zamanIstegi(CoapPacket &p, IPAddress ip, int port) {
  if (p.code == COAP_GET) {
    char g[80];
    snprintf(g, sizeof(g), "{\"id\":\"N%d\",\"saat\":%d,\"ts\":%s}", DUGUM_NO, saatVar, utcStr().c_str());
    cevapla(p, ip, port, g, COAP_CONTENT);
    return;
  }
  if (p.code != COAP_PUT && p.code != COAP_POST) { cevapla(p, ip, port, "", COAP_METHOD_NOT_ALLOWED); return; }
  char g[80]; govdeAl(p, g, sizeof(g));
  const char* u = strstr(g, "\"utc\":");
  if (!u) { cevapla(p, ip, port, "", COAP_BAD_REQUEST); return; }
  uint64_t utc = strtoull(u + 6, NULL, 10);
  cevapla(p, ip, port, "", COAP_CHANGED);
  if (dugumMu(ip)) { komsuDuyuldu(ip); saatKur(utc, "kok dugum"); return; }
  // dugum degilse sunucudur
  if (!sunucuVar || sunucuIp != ip) Serial.printf("[SUNUCU] %s baglandi\n", ip.toString().c_str());
  sunucuIp = ip; sunucuVar = true; sunucuSonMs = simdiMs();
  saatKur(utc, "sunucu");
  saatiIlet();
}

void healthIstegi(CoapPacket &p, IPAddress ip, int port) {
  komsuDuyuldu(ip);
  char g[80];
  snprintf(g, sizeof(g), "{\"id\":\"N%d\",\"sn\":%lu,\"rssi\":%d}", DUGUM_NO, (unsigned long)(millis() / 1000), rssiOku());
  cevapla(p, ip, port, g, COAP_CONTENT);
}

void cevapGeldi(CoapPacket &p, IPAddress ip, int port) {
  komsuDuyuldu(ip);
  for (Istek &i : istekler) {
    if (!i.aktif || i.mid != p.messageid) continue;
    uint32_t sure = millis() - i.ilkMs;
    IstekTur tur = i.tur;
    i.aktif = false;
    if (tur == I_PING) { pingSonuc(true, sure); return; }
    bool basarili = (p.code >> 5) == 2;
    char g[120]; govdeAl(p, g, sizeof(g));
    if (tur == I_ALARM) Serial.printf("[ALARM] kok dugum %s (%lu ms, %d. deneme)\n",
                                      basarili ? "ONAYLADI (ACK)" : "hata dondurdu", (unsigned long)sure, i.deneme);
    if (tur == I_STATE) {
      Serial.printf("[CoAP] /state cevabi %lu ms: %s\n", (unsigned long)sure, g);
      onaySonucu(!basarili ? -1 : strstr(g, "\"suphe\":1") ? 1 : 0);
    }
    return;
  }
}

void istekleriYurut() {
  for (Istek &i : istekler) {
    if (!i.aktif || !gecti(i.sonMs, i.bekle)) continue;
    if (i.deneme < i.enCok) { i.bekle *= 2; istekYolla(i); continue; }
    IstekTur tur = i.tur;
    i.aktif = false;
    if (tur == I_PING) pingSonuc(false, 0);
    else if (tur == I_STATE) onaySonucu(-1);
    else Serial.println("[ALARM] KOK DUGUME ULASILAMADI");
  }
}

// ---------------- SENSORLER ----------------
int mvOku(int pin) {
  uint32_t t = 0;
  for (int i = 0; i < 16; i++) t += analogReadMilliVolts(pin);
  return t / 16;
}

void tabanlariOlc() {
  Serial.println("Taban olculuyor (3 sn), sensorlere dokunma...");
  uint32_t g = 0, a = 0;
  for (int i = 0; i < 30; i++) { g += mvOku(PIN_GAZ); a += mvOku(PIN_ALEV); delay(100); }
  gazTaban = g / 30.0f;
  alevTaban = a / 30.0f;
  memset(olcutMs, 0, sizeof(olcutMs));
  gazSurekli = alevSurekli = 0;
  Serial.printf("Taban: gaz %.0f mV, alev %.0f mV\n", gazTaban, alevTaban);
  if (gazTaban < 30)   Serial.println("UYARI: gaz 0'a yakin. Modul enerji aliyor mu, analog uc D34'te mi?");
  if (gazTaban > 3000) Serial.println("UYARI: D34 ust sinirda. USB'yi cek, bolucuyu / A0 gerilimini olc.");
  if (ALEV_YUKSELIR && alevTaban > 1000) Serial.println("UYARI: alev tabani yuksek. Gunes ya da lamba goruyor olabilir.");
  if (!ALEV_YUKSELIR && alevTaban < 800) Serial.println("UYARI: alev tabani dusuk. Isik goruyor olabilir ya da AO D35'te degil.");
}

void dhtOku() {
  float t = dht.readTemperature(), h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    if (++dhtHata == 4) { sicaklik = nem = NAN; sicaklikHiz = nemHiz = 0; gDolu = gI = 0; }
    return;
  }
  dhtHata = 0;
  sicaklik = t; nem = h;
  int eski = gDolu < GECMIS_N ? 0 : gI;
  if (gDolu > 0) {
    float dk = (millis() - zGecmis[eski]) / 60000.0f;
    if (dk >= 0.3f) { sicaklikHiz = (t - tGecmis[eski]) / dk; nemHiz = (h - hGecmis[eski]) / dk; }
  }
  tGecmis[gI] = t; hGecmis[gI] = h; zGecmis[gI] = millis();
  gI = (gI + 1) % GECMIS_N;
  if (gDolu < GECMIS_N) gDolu++;
  if (sicaklikHiz >= SICAKLIK_HIZ_ESIK) olcutMs[O_SICAKLIK] = simdiMs();
  if (nemHiz <= NEM_HIZ_ESIK) olcutMs[O_NEM] = simdiMs();
}

void analogOku() {                         // saniyede bir
  static bool isindi = false;
  gazMv = mvOku(PIN_GAZ);
  alevMv = mvOku(PIN_ALEV);
  if (!isindi && millis() >= GAZ_ISINMA) { isindi = true; gazTaban = gazMv; Serial.println("[GAZ] isinma bitti, gaz olcutu acildi"); }

  gazYuzde = gazTaban >= 30 ? (int)((gazMv - gazTaban) * 100 / gazTaban) : 0;
  if (ALEV_YUKSELIR) alevYuzde = alevTaban < 2500 ? (int)((alevMv - alevTaban) * 100 / (ALEV_TAVAN - alevTaban)) : 0;
  else alevYuzde = alevTaban >= 800 ? (int)((alevTaban - alevMv) * 100 / alevTaban) : 0;
  gazSurekli = isindi && gazYuzde >= GAZ_ESIK_YUZDE ? min(gazSurekli + 1, 200) : 0;
  alevSurekli = alevYuzde >= ALEV_ESIK_YUZDE ? min(alevSurekli + 1, 200) : 0;
  if (gazSurekli >= 3) olcutMs[O_GAZ] = simdiMs();
  if (alevSurekli >= 2) olcutMs[O_ALEV] = simdiMs();

  // taban yavas izlenir, yukselen duman tabana karismasin diye sadece sakinken
  if (!suphe && gazSurekli == 0) gazTaban += (gazMv - gazTaban) / (gazMv < gazTaban ? 30.0f : 600.0f);
  if (!suphe && alevSurekli == 0) alevTaban += (alevMv - alevTaban) / 600.0f;
}

// ---------------- ARAYUZ ----------------
void yardim() {
  Serial.println("Komutlar: s = yapay suphe (30 sn) | a = deneme alarmi | p = baglanti olcumu | r = tabani yeniden olc");
}

void komutOku() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 's') { yapayBitis = simdiMs() + 30000; Serial.println("[TEST] 30 sn yapay suphe"); }
    else if (c == 'a') alarmGonder("deneme");
    else if (c == 'r') tabanlariOlc();
    else if (c == '?') yardim();
    else if (c == 'Z') {                     // Z<utc ms>\n : sunucu USB'den saati ayarlar
      uint64_t utc = 0; uint32_t bas = millis();
      while (millis() - bas < 100) {
        if (!Serial.available()) continue;
        char d = Serial.read();
        if (d < '0' || d > '9') break;
        utc = utc * 10 + (d - '0');
      }
      saatKur(utc, "seri port");
      saatiIlet();
    }
    else if (c == 'p' && !pingCalisiyor) {
      pingCalisiyor = true;
      pingGiden = pingGelen = 0; pingToplam = pingEnAz = pingEnCok = 0;
      Serial.printf("[OLCUM] N%d'ye %d istek gonderiliyor...\n", KOMSU_NO, PING_ADET);
      pingSirada = true;
    }
  }
}

void durumYaz() {
  Serial.printf("N%d | T %s C (%+.1f/dk) | Nem %%%s (%+.1f/dk) | Gaz %d mV (%+d%%)", DUGUM_NO,
                sayi(sicaklik).c_str(), sicaklikHiz, sayi(nem).c_str(), nemHiz, gazMv, gazYuzde);
  if (millis() < GAZ_ISINMA) Serial.printf(" isiniyor %lu sn", (unsigned long)((GAZ_ISINMA - millis()) / 1000));
  Serial.printf(" | Alev %d mV (%+d%%) | %s | N%d %s", alevMv, ALEV_YUKSELIR ? alevYuzde : -alevYuzde, DUZEY_AD[duzey], KOMSU_NO, komsuVar ? "bagli" : "YOK");
  if (komsuVar) Serial.printf(" %d dBm", rssiOku());
  Serial.printf(" | saat %s", saatVar ? "var" : "YOK");
  if (DUGUM_NO == KOK_NO) Serial.printf(" | sunucu %s", sunucuVar ? "bagli" : "yok");
  Serial.println();
#ifdef INTERNET_VAR
  internetDurumYaz();
#endif
  if (dhtHata >= 4) Serial.println("UYARI: DHT22 okunamiyor (+ 3V3, - GND, out D4)");
}

void ledGuncelle() {
  bool yan = duzey >= ORTA || ((suphe || duzey == DUSUK) && (millis() / 250) % 2);
  digitalWrite(PIN_LED, yan);
}

void agKur() {
#if DUGUM_NO == 1
#ifdef INTERNET_VAR
  WiFi.mode(internetAcik() ? WIFI_AP_STA : WIFI_AP);
  WiFi.setSleep(false);
#else
  WiFi.mode(WIFI_AP);
#endif
  WiFi.softAPConfig(dugumIp(1), dugumIp(1), IPAddress(255, 255, 255, 0), dugumIp(10));   // telefon/PC .10'dan baslar
  bool tamam = WiFi.softAP(AG_ADI, AG_SIFRE, 6);
  Serial.printf("Ag %s: %s, IP %s\n", tamam ? "kuruldu" : "KURULAMADI", AG_ADI, WiFi.softAPIP().toString().c_str());
#else
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.config(dugumIp(DUGUM_NO), dugumIp(1), IPAddress(255, 255, 255, 0));
  WiFi.begin(AG_ADI, AG_SIFRE);
  Serial.printf("%s agina baglaniliyor...\n", AG_ADI);
#endif
}

void agiKoru() {
#if DUGUM_NO != 1
  if (WiFi.status() == WL_CONNECTED || !gecti(sonWifiMs, 10000)) return;
  sonWifiMs = millis();
  Serial.println("[AG] N1'in agi bulunamadi, yeniden deneniyor...");
  WiFi.disconnect();
  WiFi.begin(AG_ADI, AG_SIFRE);
#endif
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  pinMode(PIN_LED, OUTPUT);
  Serial.printf("\n=== DUGUM N%d (%s)%s ===\n", DUGUM_NO, GAZ_MODUL, DUGUM_NO == KOK_NO ? " - KOK" : "");
  if (esp_reset_reason() == ESP_RST_BROWNOUT)
    Serial.println("UYARI: gerilim dustugu icin yeniden basladi. Besleme yetmiyor!");

  analogSetPinAttenuation(PIN_GAZ, ADC_11db);
  analogSetPinAttenuation(PIN_ALEV, ADC_11db);
  dht.begin();
  siradakiMid = esp_random();
  {
    Preferences p;
    p.begin("veri", false);
    bootNo = p.getUInt("boot", 0) + 1;
    p.putUInt("boot", bootNo);
    p.end();
  }
  Serial.printf("Acilis no: %lu\n", (unsigned long)bootNo);

  agKur();
  coap.server(sensIstegi, "sens");
  coap.server(stateIstegi, "state");
  coap.server(alarmIstegi, "alarm");
  coap.server(healthIstegi, "health");
  coap.server(zamanIstegi, "zaman");
  coap.response(cevapGeldi);
  coap.start(COAP_PORT);
#ifdef INTERNET_VAR
  internetBaslat();
#endif

  tabanlariOlc();
  yardim();
  sonWifiMs = millis();
  char ek[60]; snprintf(ek, sizeof(ek), "\"neden\":%d,\"gaz_modul\":\"%s\"", (int)esp_reset_reason(), GAZ_KOD);
  olayYaz("acilis", ek);
}

void loop() {
  coap.loop();
  istekleriYurut();
  pingYurut();
  agiKoru();
  komutOku();
#ifdef INTERNET_VAR
  {                                          // sunucu her cevapta saati yollar, dakikada bir kullanilir
    uint64_t utc;
    if (netSaat && (!saatVar || gecti(saatAyarMs, 60000)) && xQueueReceive(netSaat, &utc, 0) == pdTRUE) { saatKur(utc, "internet"); saatiIlet(); }
  }
#endif

  if (gecti(sonDhtMs, 2500)) { sonDhtMs = millis(); dhtOku(); }
  if (gecti(sonSaniyeMs, 1000)) { sonSaniyeMs = millis(); analogOku(); karar(); }
  if (komsuVar && gecti(komsuSonMs, KOMSU_KAYIP)) { komsuVar = false; Serial.printf("\n*** N%d BAGLANTISI KOPTU ***\n", KOMSU_NO); }

  if (gecti(sonSensMs, suphe || duzey >= ORTA ? SENS_SUPHE : SENS_NORMAL)) {
    sonSensMs = millis();
    String s = sensJson();
    seqNo++;
    veriYaz(s);
    coap.send(dugumIp(KOMSU_NO), COAP_PORT, "sens", COAP_NONCON, COAP_POST, NULL, 0,
              (const uint8_t*)s.c_str(), s.length(), COAP_APPLICATION_JSON, ++siradakiMid);
  }
  if (gecti(sonYaziMs, 5000) && !pingCalisiyor) { sonYaziMs = millis(); durumYaz(); }
  ledGuncelle();
}
