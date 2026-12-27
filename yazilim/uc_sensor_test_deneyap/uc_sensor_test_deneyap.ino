/*
  DHT22 + IR alev (LM393) + Deneyap Duman Dedektoru (M39, icinde MQ-2) - ESP32 (30 pin DOIT)

  Baglanti:
    DHT22 +            -> 3V3
    DHT22 -            -> GND
    DHT22 out          -> D4
    Alev VCC           -> 3V3   (breadboard 3. sira)
    Alev GND           -> GND   (breadboard 7. sira)
    Alev AO            -> D35
    Deneyap kirmizi    -> 3V3   (breadboard 3. sira)   VIN'e / 5 V'a TAKMA
    Deneyap siyah      -> GND   (breadboard 7. sira)
    Deneyap mavi  SDA  -> D21   (breadboard 11. sira)
    Deneyap sari  SCL  -> D19   (breadboard 15. sira)
  SCL normalde D22'dir; 12'li soket D22'ye yetismedigi icin D19 kullaniliyor.

  Kutuphane: "DHT sensor library" (Adafruit). Deneyap icin ek kutuphane gerekmez.
  Seri monitor: 115200 baud
  Acilista gaz sensoru 180 sn isinir, sonra 5 sn ortam olculur: sensorlere dokunma.
*/
#include <DHT.h>
#include <Wire.h>

#define DHT_PIN  4
#define DHT_TIPI DHT22
#define ALEV_PIN 35
#define SDA_PIN  21
#define SCL_PIN  19

const uint8_t GAZ_ADRES = 0x20;        // Deneyap varsayilan I2C adresi
const uint8_t KOMUT_ANALOG = 0x01;     // Deneyap kutuphanesindeki AN_READ_SMOKE
const unsigned long ISINMA_SN = 180;   // MQ-2 isitici bekleme

DHT dht(DHT_PIN, DHT_TIPI);

int alevOrtam = 0, gazOrtam = 0;       // temiz ortam degerleri
unsigned long sonDht = 0;
float sicaklik = NAN, nem = NAN;

int alevOku() {
  long toplam = 0;
  for (int i = 0; i < 16; i++) { toplam += analogRead(ALEV_PIN); delay(2); }
  return toplam / 16;
}

// Gaz degeri; okunamazsa -1
int gazOku() {
  Wire.beginTransmission(GAZ_ADRES);
  Wire.write(KOMUT_ANALOG);
  if (Wire.endTransmission() != 0) return -1;
  if (Wire.requestFrom(GAZ_ADRES, (uint8_t)2) != 2) return -1;
  int dusuk = Wire.read();
  int yuksek = Wire.read();
  return (yuksek << 8) | dusuk;
}

void i2cTara() {
  int bulunan = 0;
  for (uint8_t a = 1; a < 127; a++) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) { Serial.printf("I2C cihaz bulundu: 0x%02X\n", a); bulunan++; }
  }
  if (!bulunan) Serial.println("I2C cihaz YOK. Mavi D21'de, sari D19'da, kirmizi 3V3'te, siyah GND'de mi?");
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  dht.begin();
  analogSetPinAttenuation(ALEV_PIN, ADC_11db);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(50000);                // Deneyap kutuphanesinin kullandigi hiz

  Serial.println("\n3 sensor testi basladi (Deneyap gaz sensoru).");
  i2cTara();

  for (unsigned long s = ISINMA_SN; s > 0; s--) {
    if (s % 10 == 0) Serial.printf("Gaz sensoru isiniyor... %lu sn (deger: %d)\n", s, gazOku());
    delay(1000);
  }

  Serial.println("Ortam olculuyor (5 sn), sensorlere dokunma...");
  long a = 0, g = 0;
  int gSayi = 0;
  for (int i = 0; i < 50; i++) {
    a += alevOku();
    int d = gazOku();
    if (d >= 0) { g += d; gSayi++; }
    delay(70);
  }
  alevOrtam = a / 50;
  gazOrtam = gSayi ? g / gSayi : 0;
  Serial.printf("Alev ortam: %d | Gaz ortam: %d\n", alevOrtam, gazOrtam);
  if (alevOrtam < 1000) Serial.println("UYARI: alev ortam dusuk. Isik mi vuruyor? AO D35'te mi?");
  if (!gSayi)           Serial.println("UYARI: gaz sensoru okunamadi. I2C kablolarini kontrol et.");
}

void loop() {
  // DHT22: 2.5 sn'de bir
  if (millis() - sonDht >= 2500) {
    sonDht = millis();
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (isnan(t) || isnan(h)) Serial.println("DHT22 okuma hatasi! (+ 3V3, - GND, out D4)");
    else { sicaklik = t; nem = h; }
  }

  // Alev: alev yaklastikca deger DUSER
  int alev = alevOku();
  int alevDusus = alevOrtam > 0 ? ((alevOrtam - alev) * 100) / alevOrtam : 0;
  if (alevDusus < 0) alevDusus = 0;
  bool alevVar = alevDusus >= 50;

  // Gaz: duman/gaz geldikce deger ARTAR
  int gaz = gazOku();
  int gazArtis = (gaz >= 0 && gazOrtam > 0) ? ((gaz - gazOrtam) * 100) / gazOrtam : 0;
  if (gazArtis < 0) gazArtis = 0;
  bool dumanVar = gazArtis >= 50;
  if (gaz < 0) Serial.println("Gaz sensoru okuma hatasi! (mavi D21, sari D19, kirmizi 3V3, siyah GND)");

  bool kuruSicak = !isnan(sicaklik) && sicaklik > 30 && nem < 30;   // 30-30 kurali

  Serial.printf("T: %5.1f C | Nem: %%%5.1f | Alev: %4d (-%%%3d) | Gaz: %4d (+%%%3d) | ",
                sicaklik, nem, alev, alevDusus, gaz, gazArtis);

  int isaret = alevVar + dumanVar + kuruSicak;
  if (alevVar && dumanVar)  Serial.println("!!! YANGIN ALARMI !!!");
  else if (isaret >= 2)     Serial.println("YUKSEK RISK");
  else if (alevVar)         Serial.println("ALEV VAR");
  else if (dumanVar)        Serial.println("DUMAN/GAZ VAR");
  else if (kuruSicak)       Serial.println("RISK: sicak ve kuru");
  else                      Serial.println("normal");

  delay(500);
}
