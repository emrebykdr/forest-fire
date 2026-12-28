/*
  Kameranin internete cikisi: son fotograf ve model skorlari HTTPS ile sunucuya (POST /api/kamera) gider.
  Gonderim ayri gorevde calisir, ag yavas olsa da model beklemez. Birikme yok: hep en yeni kare yollanir.
  Iki gonderim arasini sunucu soyler ("aralik"): panelde kamera izlenirken hizli, izlenmezken 3 sn.
  Govde ham JPEG, skorlar X-Kamera basliginda (JSON).
  Fotograf gonderim aninda cekilir, skorlar en son cikarimindir (en cok 1-2 sn eski).
  "dogrulandi": son DOGRU_PENCERE cikarimin en az DOGRU_EN_AZ tanesinde ALEV esigi gecmis.
  Duman skoru karara girmez: model bos duvar ve isik seridine %90 ustu duman dedi (28.12.2026), yalnizca gosterilir.
*/
#pragma once
#include <NetworkClientSecure.h>
#include <HTTPClient.h>
#include "esp_camera.h"

const float    ESIK = 0.50;                         // gercek alevle ayarlanacak
const int      DOGRU_PENCERE = 5, DOGRU_EN_AZ = 3;
const uint32_t NET_ARALIK = 3000, NET_EN_AZ = 100, NET_YENIDEN = 30000;
const size_t   FOTO_EN_COK = 150000;

SemaphoreHandle_t netKilit = NULL;
volatile size_t netFotoBoy = 0;
float netAtes = 0, netDuman = 0;
bool netDogru = false, netModel = false;
volatile uint32_t netSkorMs = 0, netGiden = 0, netSonTamam = 0;
volatile int netKod = 0;

bool internetAcik() { return INTERNET_AG[0] != 0; }
bool netTamam() { return netGiden && millis() - netSonTamam < 15000; }

void netSkorVer(float ates, float duman) {
  static uint8_t gecmis = 0;
  if (!netKilit) return;
  gecmis = (gecmis << 1 | (ates >= ESIK)) & ((1 << DOGRU_PENCERE) - 1);
  xSemaphoreTake(netKilit, portMAX_DELAY);
  netAtes = ates; netDuman = duman;
  netDogru = __builtin_popcount(gecmis) >= DOGRU_EN_AZ;
  netSkorMs = millis();
  xSemaphoreGive(netKilit);
}

void netGorev(void *) {
  char g[200];
  NetworkClientSecure tls;
  tls.useBuiltinCACertBundle();                     // sunucunun sertifikasi dogrulanir: araya giren aga goruntu ve anahtar gitmez
  tls.setHandshakeTimeout(15);
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(10000);
  http.setTimeout(10000);
  uint32_t sonAg = 0, sonGonderim = 0, aralik = NET_ARALIK;
  bool ilk = true;
  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(20));
    if (WiFi.status() != WL_CONNECTED) {
      if (ilk || millis() - sonAg >= NET_YENIDEN) { ilk = false; sonAg = millis(); WiFi.begin(INTERNET_AG, INTERNET_SIFRE); }
      continue;
    }
    if (millis() - sonGonderim < aralik) continue;
    sonGonderim = millis();
    xSemaphoreTake(netKilit, portMAX_DELAY);
    bool taze = netModel && netSkorMs && millis() - netSkorMs < 5000;
    int a = lroundf(netAtes * 100), d = lroundf(netDuman * 100);
    // durum: 0 calisiyor, 1 kare gelmiyor, 2 model calismiyor
    snprintf(g, sizeof(g), "{\"durum\":%d,\"ates\":%d,\"duman\":%d,\"skor\":%d,\"dogrulandi\":%s}",
                     taze ? 0 : netModel ? 1 : 2, taze ? a : 0, taze ? d : 0, taze ? max(a, d) : 0, taze && netDogru ? "true" : "false");
    xSemaphoreGive(netKilit);
    camera_fb_t *fb = taze ? esp_camera_fb_get() : NULL;
    if (fb && fb->len > FOTO_EN_COK) { esp_camera_fb_return(fb); fb = NULL; }
    if (fb) netFotoBoy = fb->len;
    int kod = -100;
    if (http.begin(tls, SUNUCU_URL)) {
      http.addHeader("Authorization", String("Bearer ") + DUGUM_ANAHTARI);
      http.addHeader("Content-Type", "image/jpeg");
      http.addHeader("X-Kamera", g);
      kod = http.POST(fb ? fb->buf : (uint8_t *)"", fb ? fb->len : 0);
      if (kod > 0) {
        String c = http.getString();
        int i = c.indexOf("\"aralik\":");
        aralik = kod == 200 && i >= 0 ? constrain((uint32_t)c.substring(i + 9).toInt(), NET_EN_AZ, 10000U) : NET_ARALIK;
      }
      http.end();
    }
    if (fb) esp_camera_fb_return(fb);
    netKod = kod;
    if (kod == 200) { netGiden = netGiden + 1; netSonTamam = millis(); }
    else { tls.stop(); vTaskDelay(pdMS_TO_TICKS(3000)); }
  }
}

void internetBaslat(bool model) {
  netModel = model;
  if (!psramFound()) { Serial.println("[INTERNET] bellek yok (PSRAM bulunamadi)"); return; }
  netKilit = xSemaphoreCreateMutex();
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);                     // denemeleri gorev yapar
  xTaskCreatePinnedToCore(netGorev, "internet", 12288, NULL, 1, NULL, 0);
  Serial.println("[INTERNET] aga baglaniliyor (2,4 GHz olmali)");
}

void netDurumYaz() {
  static uint32_t son = 0;
  if (millis() - son < 5000) return;
  son = millis();
  bool ag = WiFi.status() == WL_CONNECTED;
  Serial.printf("[INTERNET] ag %s", ag ? "bagli" : "YOK");
  if (ag) Serial.printf(" %d dBm", WiFi.RSSI());
  Serial.printf(" | sunucu %s (%d) | giden %lu | foto %u bayt | bos ic bellek %u\n", netKod == 200 ? "tamam" : netKod == 0 ? "denenmedi" : "HATA",
                netKod, (unsigned long)netGiden, (unsigned)netFotoBoy, (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
}
