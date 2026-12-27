/*
  Montaj sonrasi sensor testi - ESP32 (30 pin DOIT)

  DHT22 out -> D4 | Alev AO -> D35
  Gaz sensoru (Deneyap M39), iki baglantidan biri; kod acilista kendisi bulur:
    - I2C   : mavi SDA -> D21, sari SCL -> D19
    - analog: A0 -> D34
  Uc sensorun beslemesi de 3V3. VIN / 5 V'a baglama.

  Kutuphane: "DHT sensor library" (Adafruit)
  Seri monitor: 115200 baud
  Komutlar: s = alev ve gaz ortam degerini yeniden olc, r = sonuclari sifirla

  Bir sensor ancak gercek bir tepki gorulunce TAMAM olur:
    DHT22: ust uste 3 gecerli okuma ve nemde +5 (sensore hohla)
    Alev : ortama gore %50 dusus (cakmak alevi)
    Gaz  : 3 dk isinmadan sonra ortama gore %30 artis
*/
#include <DHT.h>
#include <Wire.h>
#include <esp_system.h>

#define DHT_PIN  4
#define ALEV_PIN 35
#define GAZ_PIN  34
#define SDA_PIN  21
#define SCL_PIN  19

const uint8_t GAZ_ADRES = 0x20;
const uint8_t KOMUT_ANALOG = 0x01;
const unsigned long ISINMA_MS = 180000UL;

DHT dht(DHT_PIN, DHT22);

bool gazI2c = false, gazHazir = false;
bool dhtTamam = false, alevTamam = false, gazTamam = false, bittiYazildi = false;
int alevOrtam = 0, gazOrtam = 0;
int dhtGecerli = 0, dhtHata = 0;
float sicaklik = NAN, nem = NAN, nemEnAz = NAN;
unsigned long sonDht = 0, sonYazi = 0;

int mvOku(int pin) {
  long t = 0;
  for (int i = 0; i < 16; i++) { t += analogReadMilliVolts(pin); delay(1); }
  return t / 16;
}

// Analogda mV, I2C'de modulun ham degeri; okunamazsa -1
int gazOku() {
  if (!gazI2c) return mvOku(GAZ_PIN);
  Wire.beginTransmission(GAZ_ADRES);
  Wire.write(KOMUT_ANALOG);
  if (Wire.endTransmission() != 0) return -1;
  if (Wire.requestFrom(GAZ_ADRES, (uint8_t)2) != 2) return -1;
  int dusuk = Wire.read();
  int yuksek = Wire.read();
  return (yuksek << 8) | dusuk;
}

void alevOrtamOlc() {
  long t = 0;
  for (int i = 0; i < 40; i++) { t += mvOku(ALEV_PIN); delay(30); }
  alevOrtam = t / 40;
  Serial.printf("Alev ortam: %d mV\n", alevOrtam);
  if (alevOrtam < 800)
    Serial.println("UYARI: alev ortami dusuk. Gunes/ampul goruyor olabilir ya da AO D35'te degil.");
}

void gazOrtamOlc() {
  long t = 0; int n = 0;
  for (int i = 0; i < 40; i++) { int d = gazOku(); if (d >= 0) { t += d; n++; } delay(30); }
  gazOrtam = n ? t / n : 0;
  gazHazir = true;
  Serial.printf("Gaz ortam: %d%s\n", gazOrtam, gazI2c ? "" : " mV");
  if (!gazI2c && gazOrtam < 30)
    Serial.println("UYARI: gaz degeri 0'a yakin. Modul 3V3 aliyor mu, A0 D34'te mi?");
  if (!gazI2c && gazOrtam > 3000)
    Serial.println("UYARI: D34 ust sinira yakin. USB'yi cek, A0 gerilimini multimetreyle olc.");
}

void sifirla() {
  dhtTamam = alevTamam = gazTamam = bittiYazildi = false;
  dhtGecerli = dhtHata = 0;
  nemEnAz = NAN;
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n=== MONTAJ TESTI ===");
  if (esp_reset_reason() == ESP_RST_BROWNOUT)
    Serial.println("UYARI: kart gerilim dustugu icin yeniden basladi. Besleme yetmiyor!");

  dht.begin();
  analogSetPinAttenuation(ALEV_PIN, ADC_11db);
  analogSetPinAttenuation(GAZ_PIN, ADC_11db);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(50000);
  Wire.beginTransmission(GAZ_ADRES);
  gazI2c = Wire.endTransmission() == 0;
  Serial.println(gazI2c ? "Gaz sensoru: I2C (D21/D19), 0x20 bulundu"
                        : "Gaz sensoru: I2C'de yok, A0 -> D34 okunuyor");

  Serial.println("Alev ortami olculuyor, sensore isik/alev tutma...");
  alevOrtamOlc();
  Serial.println("Gaz sensoru 3 dk isiniyor. Bu arada DHT22 ve alevi test et.\n");
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 's') { alevOrtamOlc(); if (gazHazir) gazOrtamOlc(); }
    if (c == 'r') { sifirla(); Serial.println("Sonuclar sifirlandi."); }
  }

  if (!gazHazir && millis() >= ISINMA_MS) {
    Serial.println("\nGaz isinmasi bitti, ortam olculuyor...");
    gazOrtamOlc();
  }

  if (millis() - sonDht >= 2500) {
    sonDht = millis();
    float t = dht.readTemperature(), h = dht.readHumidity();
    if (isnan(t) || isnan(h)) {
      dhtGecerli = 0;
      sicaklik = nem = NAN;
      if (++dhtHata % 4 == 1) Serial.println("DHT22 okunamadi: + 3V3, - GND, out D4 kontrol et");
    } else {
      sicaklik = t; nem = h; dhtGecerli++;
      if (isnan(nemEnAz) || h < nemEnAz) nemEnAz = h;
      if (dhtGecerli >= 3 && h - nemEnAz >= 5) dhtTamam = true;
    }
  }

  int alev = mvOku(ALEV_PIN);
  int dusus = alevOrtam > 0 ? (alevOrtam - alev) * 100 / alevOrtam : 0;
  if (alevOrtam >= 800 && dusus >= 50) alevTamam = true;

  int gaz = gazOku();
  int artis = (gazHazir && gaz >= 0 && gazOrtam > 0) ? (gaz - gazOrtam) * 100 / gazOrtam : 0;
  if (gazHazir && gazOrtam >= 30 && artis >= 30) gazTamam = true;

  if (millis() - sonYazi >= 1000) {
    sonYazi = millis();
    Serial.printf("DHT22 %.1fC %%%.0f [%s] | Alev %d mV (%+d%%) [%s] | Gaz ",
                  sicaklik, nem, dhtTamam ? "TAMAM" : "bekliyor",
                  alev, -dusus, alevTamam ? "TAMAM" : "bekliyor");
    if (gaz < 0) Serial.println("OKUNAMADI [kabloyu kontrol et]");
    else if (!gazHazir) Serial.printf("%d [isiniyor %lu sn]\n", gaz, millis() < ISINMA_MS ? (ISINMA_MS - millis()) / 1000 : 0UL);
    else Serial.printf("%d (%+d%%) [%s]\n", gaz, artis, gazTamam ? "TAMAM" : "bekliyor");
  }

  if (dhtTamam && alevTamam && gazTamam && !bittiYazildi) {
    bittiYazildi = true;
    Serial.println("\n*** UC SENSOR DE CALISIYOR ***\n");
  }
}
