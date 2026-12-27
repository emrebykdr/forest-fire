# ESP32-CAM notları

## Besleme: 5 V yükseltici (MT3608) gerekiyor mu?

| Besleme | MT3608 |
|---|---|
| Telefon adaptörü, powerbank, USB | Gerekmez, zaten 5 V veriyor |
| Tek 18650 pil | Gerekir, önce 5,0 V'a ayarlanmalı |

- 18650 doluyken 4,2 V, boşalırken 3 V civarı verir. ESP32-CAM'in 5V pininden giren gerilim kartın üstündeki 3,3 V regülatöründen geçer, regülatör yaklaşık 1 V fazlasını ister. Pil doğrudan 5V pinine bağlanırsa pil biraz düşünce ya da Wi-Fi yayını başlayınca kart "Brownout" verip yeniden başlar.
- Pil 3V3 pinine de bağlanmaz: dolu pil 4,2 V verir, kartı yakabilir.
- Powerbank'te pil, şarj devresi ve 5 V yükseltici zaten içinde. TP4056, MT3608 ve anahtara gerek kalmaz. Bazı powerbank'ler az akım çekilince kendini kapatır, kamera yayındayken yarım saat denenmeli.
- QC/PD trigger (hızlı şarj tetikleyen) modül kullanılmaz, 5 V'tan fazla verebilir. Kamerayı takmadan önce çıkış ölçülür: +4,9 ile +5,1 V.

## Besleme seçenekleri

1. **Lehimsiz:** 5 V adaptör / powerbank ➜ USB'den vidalı klemense dönüştürücü ➜ dişi jumper ➜ ESP32-CAM 5V ve GND. Pertinaks, TP4056, MT3608, anahtar yok.
   - Mevcut kamera kutusuna sığmıyor: kartın arkasında ~13 mm yer var, düz takılan jumper soketi ~17 mm istiyor. Kutu derinleştirilip yeniden basılmalı.
2. **Pilli, az lehimli:** 18650 ➜ TP4056 ➜ anahtar ➜ MT3608 (5,0 V) ➜ ESP32-CAM. Kırmızı ve siyah kablo kartın 5V ve GND pinlerine doğrudan lehimlenir (pertinaks gerekmez). TP4056, MT3608 ve anahtarın bağlantıları da lehim ister. Mevcut kutuya sığar.

Karar: kamera prize ya da powerbank'e yakın duracaksa 1, ormanda kendi piliyle çalışacaksa 2.

## Pinler (AI-Thinker)

Kart lens bakana dönük, microSD yuvası üstteyken: **5V sol sıranın en üstü, GND hemen altı**. Sağdaki 3V3 ve VCC pinlerine 5 V verilmez.

## Kod yükleme (MB programlayıcı olmadan, 30 pinli DevKit ile)

| DevKit | ESP32-CAM |
|---|---|
| VIN | 5V |
| GND | GND |
| TX0 | U0T |
| RX0 | U0R |
| EN ile GND birbirine | |
| | IO0 ile GND birbirine (sadece yüklerken) |

- EN–GND, DevKit'in kendi işlemcisini durdurur, sadece USB çeviricisi çalışır. Bu yüzden TX0–U0T düz bağlanır.
- Arduino IDE'de kart: AI Thinker ESP32-CAM. `Connecting...` yazınca kameradaki RST'ye basılır.
- Yükleme bitince IO0–GND çıkarılır, RST'ye basılır. İş bitince EN–GND dahil bütün jumper'lar sökülür, DevKit sensör kutusuna geri takılır.
- Kod yüklendikten sonra kamera DevKit'e ihtiyaç duymaz. DevKit sadece kodu değiştirmek ya da seri mesajları görmek için gerekir.
- ESP32-C3 kameranın yerine geçemez (kamera arayüzü yok).

## Test (2026-12-14)

- Kod: `yazilim/kamera_test/kamera_test.ino`. Kamera kendi Wi-Fi ağını açıyor: ağ `KameraTest`, şifre `(yazilim/kamera_test/sifreler.h içinde)`, adres http://192.168.4.1
- DevKit üzerinden yüklendi, açılışta "Kamera tamam" yazdı, telefonda görüntü geldi.
- Sıradaki: kamera kutusunun besleme yoluna karar vermek, sonra sensör düğümleriyle ortak Wi-Fi ağına bağlamak.

## Dosyalar

- 3D rehber: `kamera_rehberi.html` (2. adım DevKit ile yükleme)
- Kutu: `kamera.py`, `stl/kamera_govde.stl`, `stl/kamera_on_kapak.stl`, `stl/kamera_arka_plaka.stl`
