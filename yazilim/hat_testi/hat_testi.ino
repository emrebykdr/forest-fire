/*
  HAT TESTI - sensor kablolarini kontrol eder (ESP32, 30 pin DOIT)
  Pinler: DHT22 out -> D4 | Alev -> D35 | Gaz -> D34 (MQ-2 AO, bolucuden). Seri monitor 115200.

  Saniyede 2 satir: analog pinlerin son 0.5 sn icindeki en az/ortalama/en cok ham degeri (0-4095).
  Gaz: MQ-2 acilistan sonra 3 dk isinir. Bu surede ham deger yazilir ama yorumlanmaz.
       Isinma bitince 5 sn taban olculur, sonra tabana gore degisim (%) gosterilir.
  2.5 sn'de bir DHT22 ve D4 hattinin durumu:
    asagi=1            hatta cekme direnci ya da calisan sensor var
    asagi=0 yukari=1   hat bosta, ya da sensorde besleme / cekme direnci yok
    yukari=0           hat GND'ye cekiliyor
*/
#include <DHT.h>

const int PIN_DHT = 4, PIN_ALEV = 35, PIN_GAZ = 34;
const uint32_t GAZ_ISINMA = 180000;        // ms, MQ-2 isinma suresi
const int TABAN_ORNEK = 10;                // 10 x 0.5 sn = 5 sn

DHT dht(PIN_DHT, DHT22);
uint32_t sonDht = 0;
float gazTaban = -1, tabanTop = 0;
int tabanN = 0;

void setup() {
  Serial.begin(115200);
  dht.begin();
  Serial.println("\nHAT TESTI basladi. Gaz sensoru 3 dk isinacak, alev ve DHT hemen okunur.");
}

void gazDurumu(int ort) {
  uint32_t t = millis();
  if (t < GAZ_ISINMA) {
    Serial.printf("isiniyor, kalan %lu sn", (unsigned long)((GAZ_ISINMA - t) / 1000 + 1));
  } else if (gazTaban < 0) {
    tabanTop += ort;
    if (++tabanN >= TABAN_ORNEK) gazTaban = tabanTop / tabanN;
    Serial.print("isindi, taban olculuyor");
  } else {
    float yuzde = 100.0f * (ort - gazTaban) / max(gazTaban, 1.0f);
    Serial.printf("taban %.0f, degisim %+.0f%%%s", gazTaban, yuzde, yuzde >= 30 ? "  << GAZ ARTTI" : "");
  }
  if (ort >= 4090) Serial.print("  UYARI: tavanda, bolucuyu kontrol et");
}

void loop() {
  int aMin = 4095, aMax = 0, gMin = 4095, gMax = 0, n = 0;
  uint32_t aTop = 0, gTop = 0, bas = millis();
  while (millis() - bas < 500) {
    int a = analogRead(PIN_ALEV), g = analogRead(PIN_GAZ);
    aMin = min(aMin, a); aMax = max(aMax, a); aTop += a;
    gMin = min(gMin, g); gMax = max(gMax, g); gTop += g;
    n++;
    delay(2);
  }
  int aOrt = aTop / n, gOrt = gTop / n;
  Serial.printf("ALEV %4d/%4d/%4d  GAZ %4d/%4d/%4d  ", aMin, aOrt, aMax, gMin, gOrt, gMax);
  gazDurumu(gOrt);
  Serial.println();

  if (millis() - sonDht > 2500) {
    sonDht = millis();
    pinMode(PIN_DHT, INPUT_PULLDOWN); delay(5); int asagi = digitalRead(PIN_DHT);
    pinMode(PIN_DHT, INPUT_PULLUP); delay(5); int yukari = digitalRead(PIN_DHT);
    float t = dht.readTemperature(false, true), h = dht.readHumidity();
    Serial.printf("DHT  T=%.1f H=%.1f | D4 asagi=%d yukari=%d\n", t, h, asagi, yukari);
  }
}
