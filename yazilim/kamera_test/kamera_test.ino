/*
  ESP32-CAM (AI-Thinker, OV2640) goruntu testi

  Kamera kendi Wi-Fi agini acar, ev agi gerekmez:
    Ag    : KameraTest
    Sifre : (sifreler.h)
    Adres : http://192.168.4.1

  Kart    : AI Thinker ESP32-CAM
  Yukleme : IO0 - GND bagli, "Connecting..." yazinca RST'ye bas.
  Calisma : IO0 - GND kablosunu cikar, RST'ye bas.

  Arkadaki kirmizi LED: surekli yanik = hazir, hizli yanip sonuyor = kamera bulunamadi.
*/
#include <WiFi.h>
#include "esp_camera.h"
#include "esp_http_server.h"

const char *AG_ADI = "KameraTest";
#include "sifreler.h"   // AG_SIFRE burada; git'e girmez
const int LED_PIN = 33;                // karttaki kirmizi LED, LOW = yanik

httpd_handle_t sayfaSunucu = NULL, yayinSunucu = NULL;

const char SAYFA[] PROGMEM = R"(<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Kamera testi</title>
<style>body{margin:0;background:#111;color:#eee;font:16px sans-serif;text-align:center}img{width:100%;max-width:800px;display:block;margin:12px auto}a{color:#8cf}</style>
</head><body><h3>Kamera testi</h3><img id="y" alt="Yayin bekleniyor">
<p><a href="/foto" target="_blank">Tek fotograf ac</a></p>
<script>document.getElementById('y').src='http://'+location.hostname+':81/yayin'</script></body></html>)";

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
  c.jpeg_quality = 12;
  if (psramFound()) {
    c.frame_size = FRAMESIZE_VGA;      // 640x480
    c.fb_location = CAMERA_FB_IN_PSRAM;
    c.fb_count = 2;
    c.grab_mode = CAMERA_GRAB_LATEST;
  } else {
    Serial.println("PSRAM yok, dusuk cozunurluk kullaniliyor.");
    c.frame_size = FRAMESIZE_QVGA;     // 320x240
    c.fb_location = CAMERA_FB_IN_DRAM;
    c.fb_count = 1;
    c.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  }
  esp_err_t hata = esp_camera_init(&c);
  if (hata != ESP_OK) {
    Serial.printf("Kamera HATASI: 0x%x\n", hata);
    return false;
  }
  return true;
}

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

void sunucuBaslat() {
  httpd_config_t a = HTTPD_DEFAULT_CONFIG();
  httpd_uri_t sayfa = {}, foto = {}, yayin = {};
  sayfa.uri = "/";      sayfa.method = HTTP_GET; sayfa.handler = sayfaVer;
  foto.uri = "/foto";   foto.method = HTTP_GET;  foto.handler = fotoVer;
  yayin.uri = "/yayin"; yayin.method = HTTP_GET; yayin.handler = yayinVer;

  if (httpd_start(&sayfaSunucu, &a) == ESP_OK) {
    httpd_register_uri_handler(sayfaSunucu, &sayfa);
    httpd_register_uri_handler(sayfaSunucu, &foto);
  }
  a.server_port = 81;
  a.ctrl_port += 1;
  if (httpd_start(&yayinSunucu, &a) == ESP_OK) httpd_register_uri_handler(yayinSunucu, &yayin);
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH);
  Serial.println("\nESP32-CAM goruntu testi basladi.");

  if (!kameraBaslat()) {
    Serial.println("Enerjiyi kes, kamera seridini cikarip duz tak, siyah mandali kapat.");
    while (true) { digitalWrite(LED_PIN, !digitalRead(LED_PIN)); delay(150); }
  }
  Serial.println("Kamera tamam.");

  WiFi.mode(WIFI_AP);
  if (!WiFi.softAP(AG_ADI, AG_SIFRE)) Serial.println("Wi-Fi agi acilamadi!");
  sunucuBaslat();

  Serial.printf("Telefonda '%s' agina baglan, sifre: %s\n", AG_ADI, AG_SIFRE);
  Serial.printf("Tarayicida ac: http://%s\n", WiFi.softAPIP().toString().c_str());
  digitalWrite(LED_PIN, LOW);
}

void loop() {
  delay(1000);
}
