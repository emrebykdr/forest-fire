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
- Genel bakış: 3D saha haritası (düğüm rengi = alarm düzeyi, halka = şüphe, duman = orta/yüksek), özet, düğüm kartları, gaz grafiği, son olaylar
- Düğümler: dört sensörün zaman grafiği, şüphe/alarm süreleri gölgeli
- Olaylar ve alarmlar: filtrelenebilir olay geçmişi
- Veri kalitesi: kayıp/tekrar mesaj, yeniden başlama, gecikme, kalite bayrakları
- Kamera: ESP32-CAM canlı yayın ve fotoğraf (`--kamera http://IP`)

Tasarım kuralları web-db referansından: dar palet + tek vurgu (kor), serif başlık + sans gövde + mono sayı,
tek 3D bölge, metin DOM'da, 3D kapatılabilir (üstten görünüm), `prefers-reduced-motion`'da hareket yok.
