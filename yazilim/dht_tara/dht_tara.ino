/*
  DHT ariza bulucu (ESP32)
  - Her pinde DATA hattinin bos haldeki seviyesine bakar (pull-up var mi?)
  - Her pinde DHT11 ve DHT22 olarak okumayi dener
  Sonuc: sensor hangi pinde, hangi tipte calisiyor; hic calismiyorsa ipucu verir.
  Seri monitor: 115200 baud. 10 sn'de bir tarar.
*/
#include <DHT.h>

// Cikis verebilen, yukleme/flash icin kullanilmayan pinler
const int PINLER[] = {4, 2, 15, 13, 12, 14, 27, 26, 25, 33, 32, 5, 16, 17, 18, 19, 21, 22, 23};
const int PIN_SAYISI = sizeof(PINLER) / sizeof(PINLER[0]);

bool dene(int pin, uint8_t tip, float &t, float &h) {
  DHT d(pin, tip);
  d.begin();
  delay(tip == DHT11 ? 1200 : 2200);
  t = d.readTemperature();
  h = d.readHumidity();
  return !isnan(t) && !isnan(h);
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\nDHT ariza bulucu basladi.");
}

void loop() {
  Serial.println("\n--- 1) GPIO4 hat kontrolu ---");
  pinMode(4, INPUT_PULLDOWN);
  delay(50);
  int seviye = digitalRead(4);
  if (seviye == HIGH) {
    Serial.println("GPIO4 bosta HIGH: sensor beslemesi ve pull-up var gibi. Iyi.");
  } else {
    Serial.println("GPIO4 bosta LOW: DATA hatti GPIO4'e gelmiyor YA DA sensor beslenmiyor YA DA pull-up yok.");
    Serial.println("  -> VCC 3V3'te mi, GND GND'de mi, DATA gercekten D4'te mi kontrol et.");
  }

  Serial.println("\n--- 2) Pin pin DHT11 / DHT22 denemesi (~1 dk) ---");
  bool bulundu = false;
  for (int i = 0; i < PIN_SAYISI; i++) {
    int p = PINLER[i];
    pinMode(p, INPUT_PULLDOWN);
    delay(5);
    if (digitalRead(p) == LOW) continue;   // bu pinde pull-up'li bir sey yok, atla
    float t, h;
    if (dene(p, DHT11, t, h)) {
      Serial.printf("BULUNDU: GPIO%d, DHT11 -> %.1f C, %%%.1f\n", p, t, h);
      bulundu = true;
    } else if (dene(p, DHT22, t, h)) {
      Serial.printf("BULUNDU: GPIO%d, DHT22 -> %.1f C, %%%.1f\n", p, t, h);
      bulundu = true;
    } else {
      Serial.printf("GPIO%d HIGH ama DHT cevap vermiyor.\n", p);
    }
  }
  if (!bulundu) {
    Serial.println("Hicbir pinde sensor cevap vermedi.");
    Serial.println("  -> Bacak sirasini kontrol et (+ / out / -), kablolari ve breadboard temasini degistir.");
    Serial.println("  -> Sensor ters baglandiysa isinmis olabilir; elle dokun, sicaksa bozulmus olabilir.");
  }
  delay(10000);
}
