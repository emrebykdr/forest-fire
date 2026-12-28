/*
  ESP32-CAM (AI-Thinker, OV2640): canli goruntu + yangin modeli kartin icinde calisir.

  sifreler.h'de INTERNET_AG doluysa: telefonun agina baglanir, fotograf ve skorlari HTTPS ile
  sunucuya yollar (internet.h). Bilgisayar gerekmez. Kirmizi LED surekli yanik = sunucuya ulasiyor,
  yavas yanip sonuyor = ag ya da sunucu yok.

  INTERNET_AG bossa kamera kendi Wi-Fi agini acar, internet gerekmez:
    Ag    : KameraTest          Sifre : sifreler.h
    Adres : http://192.168.4.1  goruntu + model sonucu
            /foto    tek fotograf (JPEG)
            /girdi   modelin gordugu 96x96 goruntu (renkler ters mi diye bakmak icin)
            /durum   JSON: iki sonuc, sure, kare sayisi
            :81/yayin canli yayin

  Kart    : AI Thinker ESP32-CAM
  Yukleme : IO0 - GND bagli, "Connecting..." yazinca RST'ye bas.
  Calisma : IO0 - GND kablosunu CIKAR, RST'ye bas.

  Arkadaki kirmizi LED: surekli yanik = hazir, hizli yanip sonuyor = kamera bulunamadi,
                        iki kez yanip bekliyor = model calismadi (goruntu yine gelir).

  Model: 96x96 RGB, 0-1 arasi, int8; 2 bagimsiz sonuc (sigmoid).
*/
#include <WiFi.h>
#include "esp_camera.h"
#include "esp_http_server.h"
#include "img_converters.h"
#include "tensorflow/lite/micro/micro_interpreter.h"
#include "tensorflow/lite/micro/micro_mutable_op_resolver.h"
#include "tensorflow/lite/schema/schema_generated.h"
#include "model.h"      // model/model_h_uret.py uretir
#include "sifreler.h"   // sifreler ve sunucu anahtari burada; git'e girmez
#include "internet.h"

const char *AG_ADI = "KameraTest";
const int SINIF_ATES = 0, SINIF_DUMAN = 1;           // ayni karelerde eski yazilimin fire/smoke degerleriyle olculdu
const char *ETIKET[2] = {"Alev", "Duman"};
const int LED_PIN = 33;                // karttaki kirmizi LED, LOW = yanik
const int KENAR = 96;
const uint32_t CIKARIM_ARALIK = 1000;  // ms
const size_t ALAN_BOYU = 200 * 1024;

httpd_handle_t sayfaSunucu = NULL, yayinSunucu = NULL;
tflite::MicroInterpreter *yorumlayici = nullptr;
uint8_t *rgb = nullptr;                // cozulmus kare (PSRAM)
size_t rgbBoy = 0;
uint8_t girdiKopya[KENAR * KENAR * 3]; // modelin son gordugu goruntu, RGB
bool bgr = false, modelHazir = false;
volatile float sonuc[2] = {0, 0};
volatile uint32_t kareNo = 0, sureMs = 0, sonMs = 0;

const char SAYFA[] PROGMEM = R"(<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Yangın kamerası</title>
<style>body{margin:0;background:#111;color:#eee;font:16px sans-serif;text-align:center}img{width:100%;max-width:800px;display:block;margin:12px auto}a{color:#8cf;margin:0 8px}#s{font-size:20px;min-height:3em;white-space:pre-line}</style>
</head><body><h3>Yangın kamerası</h3><img id="y" alt="Yayın bekleniyor"><div id="s">Model sonucu bekleniyor</div>
<p><a href="/foto" target="_blank">Tek fotoğraf</a><a href="/girdi" target="_blank">Modelin gördüğü</a></p>
<script>document.getElementById('y').src='http://'+location.hostname+':81/yayin'
const s=document.getElementById('s')
setInterval(()=>fetch('/durum').then(r=>r.json()).then(d=>{s.textContent=d.model?d.sonuc.map(x=>x.ad+': %'+Math.round(x.p*100)).join('\n')+'\n'+d.sure_ms+' ms':'Model çalışmıyor, Serial Monitor\'e bak'}).catch(()=>{s.textContent='Kameraya ulaşılamıyor'}),1000)</script></body></html>)";

bool kameraBaslat() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0;
  c.ledc_timer = LEDC_TIMER_0;
  // AI-Thinker pinleri
  c.pin_d0 = 5;  c.pin_d1 = 18; c.pin_d2 = 19; c.pin_d3 = 21;
  c.pin_d4 = 36; c.pin_d5 = 39; c.pin_d6 = 34; c.pin_d7 = 35;
  c.pin_xclk = 0;
  c.pin_pclk = 22;
  c.pin_vsync = 25;
  c.pin_href = 23;
  c.pin_sccb_sda = 26;
  c.pin_sccb_scl = 27;
  c.pin_pwdn = 32;
  c.pin_reset = -1;
  c.xclk_freq_hz = 20000000;
  c.pixel_format = PIXFORMAT_JPEG;
  c.jpeg_quality = internetAcik() ? 18 : 12;   // buyuk sayi = kucuk foto; internette hiz icin
  c.frame_size = psramFound() ? FRAMESIZE_VGA : FRAMESIZE_QVGA;
  c.fb_location = psramFound() ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  c.fb_count = psramFound() ? 3 : 1;
  c.grab_mode = psramFound() ? CAMERA_GRAB_LATEST : CAMERA_GRAB_WHEN_EMPTY;
  esp_err_t hata = esp_camera_init(&c);
  if (hata != ESP_OK) {
    Serial.printf("Kamera HATASI: 0x%x\n", hata);
    return false;
  }
  return true;
}

// ---------------- MODEL ----------------
// Kutuphane surumune gore cozulen JPEG BGR ya da RGB sirali gelebiliyor; kirmizi bir resimle olculur.
void renkSirasiniBul() {
  static uint8_t t[16 * 16 * 3];
  if (!fmt2rgb888(KIRMIZI_JPG, sizeof(KIRMIZI_JPG), PIXFORMAT_JPEG, t)) { Serial.println("UYARI: renk sirasi olculemedi"); return; }
  bgr = t[2] > t[0];
  Serial.printf("Renk sirasi: %s\n", bgr ? "BGR (cevriliyor)" : "RGB");
}

bool calistir(uint32_t &ms) {
  uint32_t t = millis();
  if (yorumlayici->Invoke() != kTfLiteOk) return false;
  ms = millis() - t;
  return true;
}

bool modelBaslat() {
  const tflite::Model *m = tflite::GetModel(MODEL);
  if (m->version() != TFLITE_SCHEMA_VERSION) { Serial.println("Model surumu uymuyor"); return false; }
  static tflite::MicroMutableOpResolver<5> islem;
  islem.AddConv2D();
  islem.AddDepthwiseConv2D();
  islem.AddMean();
  islem.AddFullyConnected();
  islem.AddLogistic();
  uint8_t *alan = (uint8_t *)heap_caps_aligned_alloc(16, ALAN_BOYU, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  if (!alan) { Serial.println("Model icin bellek yok (PSRAM bulunamadi)"); return false; }
  static tflite::MicroInterpreter y(m, islem, alan, ALAN_BOYU);
  if (y.AllocateTensors() != kTfLiteOk) { Serial.println("Model bellege sigmadi"); return false; }
  TfLiteTensor *g = y.input(0);
  if (g->type != kTfLiteInt8 || g->bytes != KENAR * KENAR * 3 || y.output(0)->bytes != 2) { Serial.println("Model girdisi beklenenden farkli"); return false; }
  yorumlayici = &y;

  // sinav: ayni girdi bilgisayarda da hesaplandi
  int8_t *p = g->data.int8;
  for (int a = 0; a < KENAR; a++)
    for (int b = 0; b < KENAR; b++)
      for (int c = 0; c < 3; c++) *p++ = (int8_t)(90 + (a * DENEME_K + b * (3 - c)) / 8 - 128);
  uint32_t ms = 0;
  if (!calistir(ms)) { Serial.println("Model calistirilamadi"); return false; }
  int8_t *o = y.output(0)->data.int8;
  // kart kutuphanesi ara sonuclari baska yuvarlar; 12 adim = yaklasik %5 fark
  bool uydu = abs(o[0] - DENEME_BEKLENEN[0]) <= 12 && abs(o[1] - DENEME_BEKLENEN[1]) <= 12;
  Serial.printf("Model sinavi: kart %d %d, bilgisayar %d %d: %s (%lu ms, bellek %u)\n", o[0], o[1], DENEME_BEKLENEN[0], DENEME_BEKLENEN[1],
                uydu ? "UYUYOR" : "UYMUYOR", (unsigned long)ms, (unsigned)y.arena_used_bytes());
  return uydu;
}

bool cikarim() {
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) { Serial.println("Kare alinamadi."); return false; }
  int G = fb->width, Y = fb->height;
  size_t gerek = (size_t)G * Y * 3;
  if (gerek > rgbBoy) {
    heap_caps_free(rgb);
    rgb = (uint8_t *)heap_caps_malloc(gerek, MALLOC_CAP_SPIRAM);
    rgbBoy = rgb ? gerek : 0;
  }
  bool ok = rgb && fmt2rgb888(fb->buf, fb->len, fb->format, rgb);
  esp_camera_fb_return(fb);
  if (!ok) { Serial.println("Kare cozulemedi."); return false; }

  // butun kare 96x96'ya, her hucrenin ortalamasi alinarak kucultulur
  TfLiteTensor *g = yorumlayici->input(0);
  for (int a = 0; a < KENAR; a++) {
    int y0 = a * Y / KENAR, y1 = (a + 1) * Y / KENAR;
    for (int b = 0; b < KENAR; b++) {
      int x0 = b * G / KENAR, x1 = (b + 1) * G / KENAR;
      uint32_t t[3] = {0, 0, 0}, n = (y1 - y0) * (x1 - x0);
      for (int y = y0; y < y1; y++) {
        const uint8_t *s = rgb + ((size_t)y * G + x0) * 3;
        for (int x = x0; x < x1; x++, s += 3) { t[0] += s[0]; t[1] += s[1]; t[2] += s[2]; }
      }
      uint8_t *k = girdiKopya + (a * KENAR + b) * 3;
      for (int c = 0; c < 3; c++) k[c] = t[bgr ? 2 - c : c] / n;
    }
  }
  for (size_t i = 0; i < sizeof(girdiKopya); i++) g->data.int8[i] = (int8_t)((int)girdiKopya[i] - 128);  // olcek 1/255, sifir -128

  uint32_t ms = 0;
  if (!calistir(ms)) return false;
  TfLiteTensor *o = yorumlayici->output(0);
  for (int i = 0; i < 2; i++) sonuc[i] = (o->data.int8[i] - o->params.zero_point) * o->params.scale;
  sureMs = ms;
  sonMs = millis();
  kareNo = kareNo + 1;
  netSkorVer(sonuc[SINIF_ATES], sonuc[SINIF_DUMAN]);
  return true;
}

// ---------------- WEB ----------------
esp_err_t sayfaVer(httpd_req_t *r) {
  httpd_resp_set_type(r, "text/html");
  return httpd_resp_send(r, SAYFA, HTTPD_RESP_USE_STRLEN);
}

esp_err_t fotoVer(httpd_req_t *r) {
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) return httpd_resp_send_500(r);
  httpd_resp_set_type(r, "image/jpeg");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  esp_err_t s = httpd_resp_send(r, (const char *)fb->buf, fb->len);
  esp_camera_fb_return(fb);
  return s;
}

esp_err_t girdiVer(httpd_req_t *r) {   // 24 bit BMP: asagidan yukari, BGR
  const uint32_t veri = KENAR * KENAR * 3, boy = 54 + veri;
  uint8_t *b = (uint8_t *)heap_caps_calloc(1, boy, MALLOC_CAP_SPIRAM);
  if (!b) return httpd_resp_send_500(r);
  b[0] = 'B'; b[1] = 'M';
  auto yaz = [&](int yer, uint32_t v) { memcpy(b + yer, &v, 4); };
  yaz(2, boy); yaz(10, 54); yaz(14, 40); yaz(18, KENAR); yaz(22, KENAR); b[26] = 1; b[28] = 24; yaz(34, veri);
  for (int y = 0; y < KENAR; y++)
    for (int x = 0; x < KENAR; x++)
      for (int c = 0; c < 3; c++) b[54 + ((KENAR - 1 - y) * KENAR + x) * 3 + c] = girdiKopya[(y * KENAR + x) * 3 + 2 - c];
  httpd_resp_set_type(r, "image/bmp");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  esp_err_t s = httpd_resp_send(r, (const char *)b, boy);
  heap_caps_free(b);
  return s;
}

esp_err_t durumVer(httpd_req_t *r) {
  char g[256];
  snprintf(g, sizeof(g), "{\"model\":%s,\"sonuc\":[{\"ad\":\"%s\",\"p\":%.3f},{\"ad\":\"%s\",\"p\":%.3f}],\"sure_ms\":%lu,\"kare\":%lu,\"yas_ms\":%lu}",
           modelHazir && kareNo ? "true" : "false", ETIKET[0], (float)sonuc[0], ETIKET[1], (float)sonuc[1],
           (unsigned long)sureMs, (unsigned long)kareNo, (unsigned long)(millis() - sonMs));
  httpd_resp_set_type(r, "application/json");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  httpd_resp_set_hdr(r, "Access-Control-Allow-Origin", "*");   // panel baska adresten okuyabilsin
  return httpd_resp_send(r, g, HTTPD_RESP_USE_STRLEN);
}

esp_err_t yayinVer(httpd_req_t *r) {
  char bas[80];
  esp_err_t s = httpd_resp_set_type(r, "multipart/x-mixed-replace;boundary=kare");
  while (s == ESP_OK) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) { Serial.println("Kare alinamadi."); return ESP_FAIL; }
    int n = snprintf(bas, sizeof(bas), "\r\n--kare\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", (unsigned)fb->len);
    s = httpd_resp_send_chunk(r, bas, n);
    if (s == ESP_OK) s = httpd_resp_send_chunk(r, (const char *)fb->buf, fb->len);
    esp_camera_fb_return(fb);
  }
  return s;   // telefon sayfayi kapatinca buradan cikar
}

void ekle(httpd_handle_t s, const char *yol, esp_err_t (*f)(httpd_req_t *)) {
  httpd_uri_t u = {};
  u.uri = yol; u.method = HTTP_GET; u.handler = f;
  httpd_register_uri_handler(s, &u);
}

void sunucuBaslat() {
  httpd_config_t a = HTTPD_DEFAULT_CONFIG();
  if (httpd_start(&sayfaSunucu, &a) == ESP_OK) {
    ekle(sayfaSunucu, "/", sayfaVer);
    ekle(sayfaSunucu, "/foto", fotoVer);
    ekle(sayfaSunucu, "/girdi", girdiVer);
    ekle(sayfaSunucu, "/durum", durumVer);
  } else Serial.println("Web sunucusu acilamadi!");
  a.server_port = 81;
  a.ctrl_port += 1;
  if (httpd_start(&yayinSunucu, &a) == ESP_OK) ekle(yayinSunucu, "/yayin", yayinVer);
}

// ---------------- ANA ----------------
void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH);
  Serial.println("\nESP32-CAM yangin kamerasi basladi.");
  if (esp_reset_reason() == ESP_RST_BROWNOUT) Serial.println("UYARI: onceki kapanis BESLEME dususunden. 5V pininden, guclu kaynaktan besle.");
  Serial.printf("PSRAM: %s\n", psramFound() ? "var" : "YOK");

  if (!kameraBaslat()) {
    Serial.println("Enerjiyi kes, kamera seridini cikarip duz tak, siyah mandali kapat.");
    while (true) { digitalWrite(LED_PIN, !digitalRead(LED_PIN)); delay(150); }
  }
  camera_fb_t *fb = esp_camera_fb_get();
  if (fb) { Serial.printf("Kamera tamam, ilk kare %ux%u, %u bayt.\n", fb->width, fb->height, (unsigned)fb->len); esp_camera_fb_return(fb); }
  else Serial.println("Kamera bulundu ama KARE GELMIYOR: serit kabloyu ve beslemeyi kontrol et.");

  renkSirasiniBul();
  modelHazir = modelBaslat();

  if (internetAcik()) { internetBaslat(modelHazir); return; }

  WiFi.mode(WIFI_AP);
  if (!WiFi.softAP(AG_ADI, AG_SIFRE)) Serial.println("Wi-Fi agi acilamadi!");
  sunucuBaslat();
  Serial.printf("'%s' agina baglan, tarayicida ac: http://%s\n", AG_ADI, WiFi.softAPIP().toString().c_str());
  digitalWrite(LED_PIN, LOW);
}

void loop() {
  static uint32_t son = 0;
  if (internetAcik()) {
    netDurumYaz();
    digitalWrite(LED_PIN, netTamam() ? LOW : (millis() / 600) % 2);
    if (modelHazir && millis() - sonMs > 60000 && millis() > 60000) { Serial.println("60 sn'dir kare yok, yeniden basliyor"); delay(100); ESP.restart(); }
  }
  if (!modelHazir) {                   // iki kisa yanip sonme
    for (int i = 0; i < 2; i++) { digitalWrite(LED_PIN, HIGH); delay(120); digitalWrite(LED_PIN, LOW); delay(120); }
    digitalWrite(LED_PIN, HIGH);
    delay(1200);
    return;
  }
  if (millis() - son >= CIKARIM_ARALIK) {
    son = millis();
    if (cikarim()) Serial.printf("%s %%%d | %s %%%d | %lu ms\n", ETIKET[0], (int)(sonuc[0] * 100), ETIKET[1], (int)(sonuc[1] * 100), (unsigned long)sureMs);
  }
  delay(5);
}
