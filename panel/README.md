# Orman yangını izleme paneli

React + Vite + Tailwind v4 + shadcn/ui (base-nova) + Recharts + React Three Fiber (3D saha haritası).
Veriyi `../sunucu/panel_sunucu.py` sağlar (FastAPI + SQLite + WebSocket).

## Çalıştırma

```powershell
cd panel; npm install; npm run build
cd ..\sunucu; python panel_sunucu.py --demo          # kart yokken yapay veri (veri_demo/)
python panel_sunucu.py --seri COM15                   # kök düğüm USB'de
python panel_sunucu.py --coap --kok 192.168.4.1       # bilgisayar YANGIN-TEST ağında
```

Tarayıcı: http://127.0.0.1:8000

Geliştirme sırasında: sunucu açıkken `npm run dev` (http://localhost:5173, /api ve /ws 8000'e yönlenir).

## Sayfalar
- Genel bakış: temsilî 3D saha haritası (düğüm rengi = alarm düzeyi, halka = şüphe, duman = orta/yüksek) ya da gerçek harita (üstteki düğmeyle), özet, düğüm kartları, gaz grafiği, son olaylar
- Harita: gerçek harita üzerinde kutular, yangın olayları, itfaiyeye en hızlı rota, rüzgâr yönü ve 3 saatlik sapma, arazi
- Düğümler: dört sensörün zaman grafiği, şüphe/alarm süreleri gölgeli
- Olaylar ve alarmlar: filtrelenebilir olay geçmişi
- Veri kalitesi: kayıp/tekrar mesaj, yeniden başlama, gecikme, kalite bayrakları
- Kamera: ESP32-CAM canlı yayın ve fotoğraf (`--kamera http://IP`)

## Harita sayfası
Kod `src/harita/` ve `src/sayfalar/Harita.tsx`, sunucu tarafı `../sunucu/harita_api.py`. Kutunun haritada görünmesi için konumu
**Kutular** listesinden girilir (haritadan seçerek ya da telefonun GPS'iyle); kayıt `sunucu/veri/harita.json` dosyasındadır.

| Veri | Kaynak | Yenilenme |
|---|---|---|
| Harita | OpenFreeMap / OpenStreetMap | – |
| Yükselti, eğim, 3B arazi | AWS Terrain Tiles (SRTM) | – |
| Hava, rüzgâr tahmini | Open-Meteo (model verisi) | 10 dk |
| Rota, süre | OSRM açık sunucusu (otomobil, trafik yok) | 5 dk ya da 150 m hareket |
| İtfaiye, OGM | TİBDER, OGM sayfası; diğerleri OpenStreetMap | OSM 7 gün |

- Harita internet ister. Bağlantı kesilirse hava, rota ve istasyonlarda son alınan veri zamanıyla gösterilir.
- Telefonun GPS'i yalnızca https ya da localhost adresinde çalışır (tarayıcı kuralı).
- Ücretsiz servislerin kullanım sınırı vardır; gerçek kullanımda OSRM ve Overpass kendi sunucumuza kurulmalı.
- Koordinatı doğrulanamayan istasyon listede durur ama haritaya konmaz (`src/harita/birimler.ts`).

Tasarım kuralları web-db referansından: dar palet + tek vurgu (kor), serif başlık + sans gövde + mono sayı,
tek 3D bölge, metin DOM'da, 3D kapatılabilir (üstten görünüm), `prefers-reduced-motion`'da hareket yok.
