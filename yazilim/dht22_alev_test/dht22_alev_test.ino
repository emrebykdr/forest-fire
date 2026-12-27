/*
  DHT22 + IR alev sensoru (LM393) birlikte deneme - ESP32

  Baglanti (ESP32 USB asagida):
    DHT22 +    -> 3V3  (sag sira en alt)
    DHT22 -    -> GND  (sag sira alttan 2.)
    DHT22 out  -> D4   (sag sira alttan 5.)
    Alev VCC   -> 3V3  (DHT22 ile ayni pin)
    Alev GND   -> GND
    Alev AO    -> D35  (sol sira alttan 11.)
    Alev DO    -> bos

  Kutuphane: "DHT sensor library" (Adafruit)
  Seri monitor: 115200 baud
  Ilk 5 sn alev sensoru ortami olcer, sensoru aleve tutma.
*/
#include <DHT.h>

#define DHT_PIN  4
#define DHT_TIPI DHT22
#define ALEV_PIN 35

DHT dht(DHT_PIN, DHT_TIPI);

int alevOrtam = 0;                    // alev yokken ortalama deger
unsigned long sonDht = 0;
float sicaklik = NAN, nem = NAN;      // son basarili DHT okumasi

int alevOku() {
  long toplam = 0;
  for (int i = 0; i < 16; i++) { toplam += analogRead(ALEV_PIN); delay(2); }
  return toplam / 16;
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  dht.begin();
  analogSetPinAttenuation(ALEV_PIN, ADC_11db);

  Serial.println("\nDHT22 + alev testi. 5 sn ortam olculuyor, aleve tutma...");
  long toplam = 0;
  for (int i = 0; i < 50; i++) { toplam += alevOku(); delay(100); }
  alevOrtam = toplam / 50;
  Serial.printf("Alev ortam degeri: %d\n", alevOrtam);
  if (alevOrtam < 1000) Serial.println("UYARI: alev ortam degeri dusuk. Isik mi vuruyor? AO D35'te mi?");
}

void loop() {
  // DHT22: 2.5 sn'de bir
  if (millis() - sonDht >= 2500) {
    sonDht = millis();
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (isnan(t) || isnan(h)) {
      Serial.println("DHT22 okuma hatasi! (+ 3V3, - GND, out D4 kontrol et)");
    } else {
      sicaklik = t;
      nem = h;
    }
  }

  // Alev: her turda
  int alev = alevOku();
  int dusus = alevOrtam > 0 ? ((alevOrtam - alev) * 100) / alevOrtam : 0;
  if (dusus < 0) dusus = 0;
  bool alevVar = dusus >= 50;

  // 30-30 kurali: sicaklik > 30 C ve nem < %30 ise yangin riski yuksek
  bool risk = !isnan(sicaklik) && sicaklik > 30 && nem < 30;

  Serial.printf("Sicaklik: %5.1f C | Nem: %%%5.1f | Alev: %4d (dusus %%%3d) | ",
                sicaklik, nem, alev, dusus);
  if (alevVar && risk)  Serial.println("!!! YANGIN ALARMI !!!");
  else if (alevVar)     Serial.println("ALEV VAR");
  else if (risk)        Serial.println("RISK: sicak ve kuru");
  else                  Serial.println("normal");

  delay(500);
}
