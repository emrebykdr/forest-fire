/*
  DHT22 + IR alev (LM393) + MQ-2 gaz/duman birlikte deneme - ESP32 (30 pin DOIT)

  Baglanti (ESP32 USB asagida):
    DHT22 +    -> 3V3   (sag sira en alt)
    DHT22 -    -> GND
    DHT22 out  -> D4    (sag sira alttan 5.)
    Alev VCC   -> 3V3
    Alev GND   -> GND
    Alev AO    -> D35   (sol sira alttan 11.)
    MQ-2 VCC   -> VIN   (sol sira en alt, USB'den ~5 V)
    MQ-2 GND   -> GND   (sol sira alttan 2.)
    MQ-2 AO    -> 10k -> [orta nokta] -> 20k -> GND
                         orta nokta -> D34 (sol sira alttan 12.)
    (MQ-2 AO 5 V'a kadar cikar, bolucu bunu 3.3 V'a indirir. Bolucusuz D34'e TAKMA.)

  Kutuphane: "DHT sensor library" (Adafruit)
  Seri monitor: 115200 baud
  Acilista MQ-2 60 sn isinir, sonra 5 sn ortam olculur: sensorlere dokunma.
*/
#include <DHT.h>

#define DHT_PIN  4
#define DHT_TIPI DHT22
#define ALEV_PIN 35
#define GAZ_PIN  34

const unsigned long ISINMA_SN = 60;   // MQ-2 isitici bekleme

DHT dht(DHT_PIN, DHT_TIPI);

int alevOrtam = 0, gazOrtam = 0;      // temiz ortam degerleri
unsigned long sonDht = 0;
float sicaklik = NAN, nem = NAN;

int ortalamaOku(int pin) {
  long toplam = 0;
  for (int i = 0; i < 16; i++) { toplam += analogRead(pin); delay(2); }
  return toplam / 16;
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  dht.begin();
  analogSetPinAttenuation(ALEV_PIN, ADC_11db);
  analogSetPinAttenuation(GAZ_PIN, ADC_11db);

  Serial.println("\n3 sensor testi basladi.");
  for (unsigned long s = ISINMA_SN; s > 0; s--) {
    if (s % 10 == 0) Serial.printf("MQ-2 isiniyor... %lu sn (gaz degeri: %d)\n", s, ortalamaOku(GAZ_PIN));
    delay(1000);
  }

  Serial.println("Ortam olculuyor (5 sn), sensorlere dokunma...");
  long a = 0, g = 0;
  for (int i = 0; i < 50; i++) { a += ortalamaOku(ALEV_PIN); g += ortalamaOku(GAZ_PIN); delay(100); }
  alevOrtam = a / 50;
  gazOrtam = g / 50;
  Serial.printf("Alev ortam: %d | Gaz ortam: %d\n", alevOrtam, gazOrtam);
  if (alevOrtam < 1000) Serial.println("UYARI: alev ortam dusuk. Isik mi vuruyor? AO D35'te mi?");
  if (gazOrtam < 50)    Serial.println("UYARI: gaz degeri ~0. MQ-2 VIN'e bagli mi? Bolucu orta noktasi D34'te mi?");
  if (gazOrtam > 3500)  Serial.println("UYARI: gaz degeri cok yuksek. Bolucu dogru mu? (10k AO tarafinda, 20k GND tarafinda)");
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
  int alev = ortalamaOku(ALEV_PIN);
  int alevDusus = alevOrtam > 0 ? ((alevOrtam - alev) * 100) / alevOrtam : 0;
  if (alevDusus < 0) alevDusus = 0;
  bool alevVar = alevDusus >= 50;

  // Gaz: duman/gaz geldikce deger ARTAR
  int gaz = ortalamaOku(GAZ_PIN);
  int gazArtis = gazOrtam > 0 ? ((gaz - gazOrtam) * 100) / gazOrtam : 0;
  if (gazArtis < 0) gazArtis = 0;
  bool dumanVar = gazArtis >= 50;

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
