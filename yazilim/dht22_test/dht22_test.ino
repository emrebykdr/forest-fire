/*
  DHT11 / DHT22 deneme kodu (ESP32)

  Baglanti (kablolama rehberi 5. adim):
    DHT22 VCC  -> ESP32 3V3
    DHT22 DATA -> ESP32 GPIO4
    DHT22 GND  -> ESP32 GND
    Ciplak 4 bacakli DHT22 ise DATA ile VCC arasina 10k direnc koy (modulde zaten var).

  Kutuphane: Arduino IDE > Kutuphane Yoneticisi > "DHT sensor library" (Adafruit)
             (yanindaki "Adafruit Unified Sensor" da kurulsun)
  Seri monitor: 115200 baud
*/
#include <DHT.h>

const int PIN_DHT = 4;
const unsigned long OKUMA_ARALIGI = 2500;   // DHT11 1 sn, DHT22 2 sn aralikla okunabilir

// Elindeki sensore gore sec: DHT11 (mavi) veya DHT22 (beyaz)
#define SENSOR_TIPI DHT11
DHT dht(PIN_DHT, SENSOR_TIPI);

unsigned long sonOkuma = 0;
unsigned long basarili = 0, hatali = 0;
float tMin = 1000, tMax = -1000;

void setup() {
  Serial.begin(115200);
  delay(500);
  dht.begin();
  Serial.println();
  Serial.println("DHT testi basladi (GPIO4). Ilk okuma 2-3 sn surer.");
  Serial.println("Ipucu: sensore nefes ver, nem yukselmeli; elinle tut, sicaklik yavasca artmali.");
}

void loop() {
  if (millis() - sonOkuma < OKUMA_ARALIGI) return;
  sonOkuma = millis();

  float t = dht.readTemperature();   // C
  float h = dht.readHumidity();      // %

  if (isnan(t) || isnan(h)) {
    hatali++;
    Serial.printf("HATA: okunamadi (%lu basarili, %lu hatali)\n", basarili, hatali);
    if (hatali >= 3 && basarili == 0) {
      Serial.println("  Kontrol et: DATA kablosu GPIO4'te mi? VCC 3V3'te mi? GND ortak mi?");
      Serial.println("  Ciplak sensorse DATA-VCC arasinda 10k direnc var mi? Kablo cok uzun mu?");
    }
    return;
  }

  basarili++;
  if (t < tMin) tMin = t;
  if (t > tMax) tMax = t;
  float hissedilen = dht.computeHeatIndex(t, h, false);

  Serial.printf("Sicaklik: %.1f C | Nem: %%%.1f | Hissedilen: %.1f C | min %.1f / max %.1f",
                t, h, hissedilen, tMin, tMax);
  if (t > 30 && h < 30) Serial.print(" | 30-30 RISK");   // karar kodundaki risk kurali
  Serial.printf(" | (%lu ok, %lu hata)\n", basarili, hatali);
}
