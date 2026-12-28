/*
  Kameranin internete cikisi: son fotograf ve model skorlari HTTPS ile sunucuya (POST /api/kamera) gider.
  Gonderim ayri gorevde calisir, ag yavas olsa da model beklemez. Birikme yok: hep en yeni kare yollanir.
  "dogrulandi": son DOGRU_PENCERE cikarimin en az DOGRU_EN_AZ tanesinde ALEV esigi gecmis.
  Duman skoru karara girmez: model bos duvar ve isik seridine %90 ustu duman dedi (28.12.2026), yalnizca gosterilir.
*/
#pragma once
#include <NetworkClientSecure.h>
#include <HTTPClient.h>
#include "mbedtls/base64.h"

const float    ESIK = 0.50;                         // gercek alevle ayarlanacak
const int      DOGRU_PENCERE = 5, DOGRU_EN_AZ = 3;
const uint32_t NET_ARALIK = 3000, NET_YENIDEN = 30000;
const size_t   FOTO_EN_COK = 150000;

SemaphoreHandle_t netKilit = NULL;
uint8_t *netFoto = nullptr;
size_t netFotoBoy = 0;
float netAtes = 0, netDuman = 0;
bool netDogru = false, netModel = false;
volatile uint32_t netSkorMs = 0, netGiden = 0, netSonTamam = 0;
volatile int netKod = 0;

bool internetAcik() { return INTERNET_AG[0] != 0; }
bool netTamam() { return netGiden && millis() - netSonTamam < 15000; }

void netFotoAl(const uint8_t *b, size_t n) {
  if (!netKilit || n > FOTO_EN_COK) return;
  xSemaphoreTake(netKilit, portMAX_DELAY);
  memcpy(netFoto, b, n);
  netFotoBoy = n;
  xSemaphoreGive(netKilit);
}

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
  const size_t YER = FOTO_EN_COK * 4 / 3 + 256;
  char *g = (char *)heap_caps_malloc(YER, MALLOC_CAP_SPIRAM);
  NetworkClientSecure tls;
  tls.useBuiltinCACertBundle();                     // sunucunun sertifikasi dogrulanir: araya giren aga goruntu ve anahtar gitmez
  tls.setHandshakeTimeout(15);
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(10000);
  http.setTimeout(10000);
  uint32_t sonAg = 0, sonGonderim = 0;
  bool ilk = true;
  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(100));
    if (WiFi.status() != WL_CONNECTED) {
      if (ilk || millis() - sonAg >= NET_YENIDEN) { ilk = false; sonAg = millis(); WiFi.begin(INTERNET_AG, INTERNET_SIFRE); }
      continue;
    }
    if (!g || millis() - sonGonderim < NET_ARALIK) continue;
    sonGonderim = millis();
    xSemaphoreTake(netKilit, portMAX_DELAY);
    bool taze = netModel && netSkorMs && millis() - netSkorMs < 5000;
    int a = lroundf(netAtes * 100), d = lroundf(netDuman * 100);
    // durum: 0 calisiyor, 1 kare gelmiyor, 2 model calismiyor
    int n = snprintf(g, 200, "{\"durum\":%d,\"ates\":%d,\"duman\":%d,\"skor\":%d,\"dogrulandi\":%s,\"foto\":",
                     taze ? 0 : netModel ? 1 : 2, taze ? a : 0, taze ? d : 0, taze ? max(a, d) : 0, taze && netDogru ? "true" : "false");
    size_t y = 0;
    if (taze && netFotoBoy) {
      g[n++] = '"';
      mbedtls_base64_encode((unsigned char *)g + n, YER - n - 4, &y, netFoto, netFotoBoy);
      n += y;
      g[n++] = '"';
    } else n += sprintf(g + n, "null");
    xSemaphoreGive(netKilit);
    g[n++] = '}';
    int kod = -100;
    if (http.begin(tls, SUNUCU_URL)) {
      http.addHeader("Authorization", String("Bearer ") + DUGUM_ANAHTARI);
      http.addHeader("Content-Type", "application/json");
      kod = http.POST((uint8_t *)g, n);
      if (kod > 0) http.getString();
      http.end();
    }
    netKod = kod;
    if (kod == 200) { netGiden = netGiden + 1; netSonTamam = millis(); }
    else { tls.stop(); vTaskDelay(pdMS_TO_TICKS(3000)); }
  }
}

void internetBaslat(bool model) {
  netModel = model;
  netFoto = (uint8_t *)heap_caps_malloc(FOTO_EN_COK, MALLOC_CAP_SPIRAM);
  if (!netFoto) { Serial.println("[INTERNET] bellek yok (PSRAM bulunamadi)"); return; }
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
