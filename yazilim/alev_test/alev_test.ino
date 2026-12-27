/*
  IR alev sensoru (LM393 modul) deneme kodu - ESP32

  Baglanti (ESP32 USB asagida):
    VCC -> 3V3  (sag sira en alt)
    GND -> GND  (sag sira alttan 2.)
    AO  -> D35  (sol sira alttan 11.)
    DO  -> bos

  Ilk 5 sn ortam olculur (sensoru aleve tutma). Sonra ortama gore
  ne kadar dustugune bakilir; alev yaklastikca deger DUSER.
  Seri monitor: 115200 baud
*/

const int ALEV_PIN = 35;

int ortam = 0;   // alev yokken ortalama deger

int ortalamaOku() {
  long toplam = 0;
  for (int i = 0; i < 16; i++) { toplam += analogRead(ALEV_PIN); delay(2); }
  return toplam / 16;
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  analogSetPinAttenuation(ALEV_PIN, ADC_11db);   // 0-3.3 V
  Serial.println("\nAlev sensoru testi. 5 sn ortam olculuyor, aleve tutma...");

  long toplam = 0;
  for (int i = 0; i < 50; i++) { toplam += ortalamaOku(); delay(100); }
  ortam = toplam / 50;
  Serial.printf("Ortam degeri: %d\n", ortam);
  if (ortam < 1000) Serial.println("UYARI: ortam cok dusuk. Gunes/lamba sensore mi vuruyor? Ya da AO yanlis pinde.");
  if (ortam > 4000) Serial.println("Not: deger tavanda (4095). Normal, alev yokken boyle olabilir.");
}

void loop() {
  int deger = ortalamaOku();
  int dusus = ortam - deger;                       // ne kadar dustu
  int yuzde = ortam > 0 ? (dusus * 100) / ortam : 0;
  if (yuzde < 0) yuzde = 0;

  Serial.printf("Deger: %4d | Ortama gore dusus: %%%3d  ", deger, yuzde);
  if (yuzde >= 50)      Serial.println("-> ALEV VAR!");
  else if (yuzde >= 20) Serial.println("-> yakinda isik/isi kaynagi");
  else                  Serial.println("-> temiz");
  delay(300);
}
