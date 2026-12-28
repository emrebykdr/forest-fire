/*
  Kok dugumun internete cikisi: olcum ve olaylar, bilgisayar olmadan HTTPS ile sunucuya gider.
  Ayarlar sifreler.h'de (INTERNET_AG, INTERNET_SIFRE, SUNUCU_URL, DUGUM_ANAHTARI). INTERNET_AG bos ise kapali.

  Gonderim ayri gorevde calisir; baglanti yavas ya da kopuk olsa da olcum ve komsu haberlesmesi beklemez.
  Baglanti yokken satirlar bellekte bekler. Yer dolarsa once en eski OLCUM atilir, olaylar (alarm) ayri kuyruktadir.
  ESP32 yalnizca 2,4 GHz agi gorur. Kutunun kendi agi da internet aginin kanalina gecer, komsu yeniden baglanir.
*/
#pragma once
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HTTPClient.h>

const int      NET_VERI_N = 240, NET_OLAY_N = 40;   // 240 olcum = iki kutu icin yaklasik 4 dk
const uint32_t NET_BOS_BELLEK = 80000;              // sifreli baglantiya kalmasi gereken bellek
const uint32_t NET_YENIDEN = 30000;                 // ag yokken deneme araligi (arama kutunun kendi agini da kesintiye ugratir)
const int      NET_PAKET_SATIR = 20;

QueueHandle_t netVeri = NULL, netOlay = NULL, netSaat = NULL;
volatile uint32_t netDusen = 0, netGiden = 0;
volatile bool netMesgul = false;                    // istek suruyor: bellegin bir bolumunu sifreleme kullanir
volatile int netKod = 0;                            // son HTTP sonucu, eksi = baglanti hatasi

bool internetAcik() { return INTERNET_AG[0] != 0; }

void internetEkle(bool olay, const String &json) {
  if (!netVeri) return;
  QueueHandle_t k = olay ? netOlay : netVeri;
  char* eski;
  while (uxQueueSpacesAvailable(k) == 0 || ESP.getFreeHeap() < (netMesgul ? 30000 : NET_BOS_BELLEK)) {
    if (xQueueReceive(netVeri, &eski, 0) != pdTRUE && (!olay || xQueueReceive(netOlay, &eski, 0) != pdTRUE)) break;
    free(eski);
    netDusen++;
    if (olay && uxQueueSpacesAvailable(k) == 0 && xQueueReceive(netOlay, &eski, 0) == pdTRUE) { free(eski); netDusen++; }
  }
  char* s = (char*)malloc(json.length() + 6);
  if (!s) { netDusen++; return; }
  strcpy(s, olay ? "OLAY " : "VERI ");
  strcat(s, json.c_str());
  if (xQueueSend(k, &s, 0) != pdTRUE) { free(s); netDusen++; }
}

void internetGorev(void*) {
  NetworkClientSecure tls;
  tls.useBuiltinCACertBundle();                     // sunucunun sertifikasi dogrulanir: araya giren aga veri ve anahtar gitmez
  tls.setHandshakeTimeout(15);
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(10000);
  http.setTimeout(10000);
  String govde;
  uint32_t oturum = esp_random(), no = 0, sonDeneme = 0, bekle = 2000;
  bool ilk = true;
  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(200));
    if (WiFi.status() != WL_CONNECTED) {
      if (ilk || millis() - sonDeneme >= NET_YENIDEN) {
        ilk = false;
        sonDeneme = millis();
        WiFi.begin(INTERNET_AG, INTERNET_SIFRE);
      }
      continue;
    }
    if (!govde.length()) {
      char* s;
      for (int i = 0; i < NET_PAKET_SATIR; i++) {
        if (xQueueReceive(netOlay, &s, 0) != pdTRUE && xQueueReceive(netVeri, &s, 0) != pdTRUE) break;
        govde += s; govde += '\n';
        free(s);
      }
      if (!govde.length()) continue;
      no++;
    }
    // cevap kaybolursa ayni paket ayni numarayla yeniden gider, sunucu ikinci kez yazmaz
    char paket[32]; snprintf(paket, sizeof(paket), "%08lx-%lu", (unsigned long)oturum, (unsigned long)no);
    int kod = -100;
    netMesgul = true;
    if (http.begin(tls, SUNUCU_URL)) {
      http.addHeader("Authorization", String("Bearer ") + DUGUM_ANAHTARI);
      http.addHeader("Content-Type", "text/plain");
      http.addHeader("X-Paket", paket);
      kod = http.POST(govde);
      if (kod == 200) {
        String c = http.getString();
        int u = c.indexOf("\"utc\":");
        uint64_t utc = u >= 0 ? strtoull(c.c_str() + u + 6, NULL, 10) : 0;
        if (utc) xQueueOverwrite(netSaat, &utc);
      }
      http.end();
    }
    netMesgul = false;
    netKod = kod;
    if (kod == 200) { netGiden++; govde = ""; bekle = 2000; continue; }
    if (kod == 400 || kod == 413) { govde = ""; netDusen++; continue; }   // sunucu bu paketi hic kabul etmeyecek
    tls.stop();
    vTaskDelay(pdMS_TO_TICKS(bekle));
    bekle = min<uint32_t>(bekle * 2, 30000);
  }
}

// kutunun kendi agi kurulduktan sonra cagrilir
void internetBaslat() {
  if (!internetAcik()) { Serial.println("[INTERNET] ayar yok, veriler yalnizca USB / CoAP ile gider"); return; }
  netVeri = xQueueCreate(NET_VERI_N, sizeof(char*));
  netOlay = xQueueCreate(NET_OLAY_N, sizeof(char*));
  netSaat = xQueueCreate(1, sizeof(uint64_t));
  WiFi.setAutoReconnect(false);                     // denemeleri gorev yapar
  xTaskCreatePinnedToCore(internetGorev, "internet", 12288, NULL, 1, NULL, 0);
  Serial.printf("[INTERNET] %s agina baglaniliyor (2,4 GHz olmali)\n", INTERNET_AG);
}

void internetDurumYaz() {
  if (!internetAcik()) return;
  bool ag = WiFi.status() == WL_CONNECTED;
  Serial.printf("[INTERNET] ag %s", ag ? "bagli" : "YOK");
  if (ag) Serial.printf(" %d dBm", WiFi.RSSI());
  Serial.printf(" | sunucu %s (%d) | giden %lu paket | bekleyen %u | atilan %lu | bos bellek %lu\n",
                netKod == 200 ? "tamam" : netKod == 0 ? "denenmedi" : "HATA", netKod, (unsigned long)netGiden,
                (unsigned)(uxQueueMessagesWaiting(netVeri) + uxQueueMessagesWaiting(netOlay)), (unsigned long)netDusen,
                (unsigned long)ESP.getFreeHeap());
}
