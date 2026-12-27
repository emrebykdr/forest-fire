# Yazılım: veri akışı, veri kalitesi ve makine öğrenmesi

Bu not sunucu (bilgisayar) tarafının tasarımı. Düğüm kodları `yazilim/` klasöründe.

## 0. Bugünkü durum

- Düğümler (N1 kök, N2) kendi Wi-Fi ağlarında (`YANGIN-TEST`) CoAP ile konuşuyor: `/sens`, `/state`, `/alarm`, `/health` (`ag_test_N1_mq2.ino`).
- Karar düğümde, kurala dayalı: sıcaklık artış hızı, nem düşüşü, gaz artışı, alev düşüşü. 2 ölçüt aşılırsa şüphe, komşuya sorulur.
- `dugum_karar.ino` ölçümleri seri porta JSON satırı olarak yazıyor.
- Kamera (`kamera_test.ino`) kendi ağında görüntü veriyor, henüz düğüm ağına bağlı değil.
- Verilerin bilgisayara ulaştığı ve saklandığı bir sunucu tarafı yok.

Hedef akış:

```
düğümler ──CoAP──► kök düğüm (N1) ──Wi-Fi / USB seri──► sunucu (bilgisayar)
                                                         ├─ 1) ham veri (değişmez)
kamera ──foto──────────────────────────────────────────► ├─ 2) kalite kontrolü
                                                         ├─ 3) işlenmiş veri + özellikler
                                                         └─ 4) model / alarm
```

Bilgisayar `YANGIN-TEST` ağına bağlanır ve kök düğümden veri alır. Ağ yoksa kök düğüm USB ile bağlanır, aynı JSON satırları seri porttan okunur.

## 1. Ham veri ile işlenmiş veri ayrı

**Kural: ham veri hiçbir zaman değiştirilmez, silinmez, düzeltilmez.** Bütün temizleme ve hesaplama işlenmiş katmanda yapılır. Bir hesap yanlış çıkarsa ham veriden yeniden üretilir.

| Katman | Ne tutar | Nerede |
|---|---|---|
| Ham | Düğümden geldiği gibi mesaj + sunucuya varış zamanı | `veri/ham/2026-12-15.jsonl` (günlük dosya, sadece sona ekleme) |
| İşlenmiş | Birim çevrilmiş, zamanı düzeltilmiş, kalite bayraklı ölçümler | `veri/veri.sqlite` → `olcum` tablosu |
| Özellik | Pencere hesapları (eğim, sapma, tabandan fark) | `veri/veri.sqlite` → `ozellik` tablosu |
| Etiket | Deneylerde ne olduğu (normal, buhar, duman, alev...) | `veri/etiket.csv` |
| Model | Eğitilmiş model + hangi veriyle eğitildiği | `modeller/` |

Ham veriye **sensörün ilk değeri** yazılır: alev ve gaz için ADC'den okunan mV, DHT22 için °C ve %. Yüzde, oran gibi hesaplanmış değerler ham değildir. Düğüm bunları da gönderebilir ama sunucu kendisi yeniden hesaplar.

Her işlenmiş satır nereden geldiğini bilir: `ham_dosya`, `ham_satir`, `isleme_surumu`. Kalibrasyon ya da kod değişince sürüm artar, eski veri yeni sürümle yeniden işlenebilir.

### Mesaj biçimi (sürüm 1)

Düğümün göndereceği ölçüm:

```json
{"v": 1, "id": "N2", "boot": 7, "seq": 1532, "ms": 905211, "ts": 1797300000123,
 "T": 24.3, "H": 41.2, "alev_mv": 2870, "gaz_mv": 640, "gaz_modul": "deneyap",
 "rssi": -58, "isinma": 0}
```

| Alan | Anlamı |
|---|---|
| `v` | Mesaj biçimi sürümü |
| `id` | Düğüm adı |
| `boot` | Kaç kez açıldığı (`Preferences` içinde saklanır, her açılışta 1 artar) |
| `seq` | Açılıştan beri mesaj sırası, 0'dan başlar |
| `ms` | Açılıştan beri geçen süre (`millis()`) |
| `ts` | Ölçüm anı, UTC milisaniye. Saat henüz ayarlanmadıysa `0` |
| `T`, `H` | DHT22 sıcaklık (°C), nem (%). Okunamazsa `null` |
| `alev_mv`, `gaz_mv` | Ham ADC okuması (mV) |
| `isinma` | 1 ise gaz sensörü henüz ısınıyor |

Sunucu bunun yanına kendi `alis` zamanını (UTC ms) ekleyerek ham dosyaya yazar.

## 2. Zaman damgası, bayat veri ve yanlış veri

### Zaman

ESP32'nin pil yedekli saati yok, her açılışta zaman sıfırlanır. Çözüm:

1. Sunucu kök düğüme düzenli olarak (örneğin dakikada bir) şu anki UTC zamanını gönderir: CoAP `PUT /zaman`.
2. Kök düğüm aynı zamanı komşularına iletir.
3. Her düğüm `fark = utc - millis()` değerini saklar. Ölçüm anı `ts = millis() + fark` olur.
4. Saat ayarlanmadan önce `ts = 0` gönderilir. Sunucu sonradan `boot` + `ms` ile düzeltir: aynı açılışın ilk ayarlı mesajındaki farkı geriye uygular.

Her ölçümde üç zaman olur: `ms` (düğüm sayacı), `ts` (ölçüm anı, UTC), `alis` (sunucuya varış). Analizde `ts` kullanılır.

### Bayat veri

| Durum | Nasıl anlaşılır | Bayrak |
|---|---|---|
| Geç gelen veri | `alis - ts` > 30 sn | `GEC` |
| Düğüm sustu | Son mesajın üstünden normal aralığın 3 katı geçti (rapor 10 sn ise 30 sn) | düğüm durumu `KAYIP` |
| Kayıp mesaj | Aynı `boot` içinde `seq` atladı | `ARALIK` |
| Tekrar gelen mesaj | Aynı `id` + `boot` + `seq` daha önce geldi | atılmaz, `TEKRAR` işaretlenir |
| Yeniden başlama | `boot` arttı ya da `seq` sıfırlandı | olay: `YENIDEN_BASLADI` |
| Sensör aynı değerde takıldı | Değer belirlenen süre boyunca hiç değişmedi (DHT22 için 10 dk) | `SIKISMIS` |

Bayat veri alarm kararına girmez ama silinmez; panelde gri gösterilir.

### Yanlış veri

| Kontrol | Örnek kural | Bayrak |
|---|---|---|
| Okunamadı | `T` ya da `H` = `null` / NaN | `EKSIK` |
| Fiziksel aralık | `T` −40…80 °C, `H` 0…100 % | `ARALIK_DISI` |
| ADC doygunluğu | `alev_mv` ya da `gaz_mv` 30'un altında ya da 3100'ün üstünde, uzun süre sabit | `KABLO_SUPHESI` |
| Ani sıçrama | 2 sn içinde `T` 5 °C'den fazla değişti, sonra eski değere döndü | `SICRAMA` |
| Isınma | Gaz sensörü açıldıktan sonraki 3 dk | `ISINMA` |
| Komşuyla uyumsuzluk | İki düğümün `T` farkı uzun süre 8 °C'nin üstünde | `KOMSU_FARKI` (bilgi amaçlı) |

Eşikler başlangıç değeri, saha verisiyle ayarlanacak. Her ölçümün bir `kalite` alanı olur: `IYI` ya da virgülle ayrılmış bayraklar. Model eğitimine sadece `IYI` veriler girer.

## 3. Makine öğrenmesiyle yangın tespiti

### Neyi tespit edebiliriz?

| Hedef | Sensörlerle (DHT22 + IR alev + MQ-2) | Kamerayla |
|---|---|---|
| Normal / yangın | Evet | Evet |
| Yanlış alarm kaynakları (güneş, buhar, egzoz, sigara) | Kısmen, deneylerle öğretilirse | Evet |
| Alevli yanma / alevsiz, dumanlı (için için) yanma | Evet, alev ve duman sinyallerinin birlikte durumu farklı | Evet |
| Yanan malzemenin türü (odun, yaprak, plastik) | **Zor.** MQ-2 gazları birbirinden ayıramıyor, birçok gaza birlikte tepki veriyor | Sınırlı |

Bu yüzden önerilen sınıflar:

1. `normal`
2. `yaniltici`: güneş, buhar, egzoz, sigara, ısınan kutu
3. `dumanli_yanma`: duman var, alev yok ya da zayıf
4. `alevli_yanma`: alev titremesi + duman + sıcaklık artışı

Malzeme türü proje hedefi olacaksa farklı gazlara seçici sensörler gerekir (örneğin MQ-7 CO, MQ-135, ya da çok sensörlü bir dizi). Bunu bir sonraki aşama olarak yazmak daha dürüst.

### Özellikler

Ham değer tek başına yetmez. Kayan pencerelerde (30 sn ve 120 sn) hesaplanır:

- Tabandan fark: sıcaklık, nem, gaz mV, alev mV. Taban, son 10 dk'nın yavaş ortalaması.
- Eğim: °C/dk, %/dk, mV/dk
- Oynaklık: alev sinyalinin standart sapması. Alev titrer, güneş ışığı titremez.
- Oranlar: gaz artışı ile sıcaklık artışının birlikte oluşu
- Komşu düğümle fark
- Ortam: gündüz/gece, 30-30 risk durumu

### Model

- Veri azken **Random Forest** ya da **gradient boosting** (scikit-learn, LightGBM). Küçük veriyle iyi çalışır, hangi özelliğin işe yaradığını gösterir.
- Mevcut kural tabanlı karar referans (baseline) olarak kalır. Model ondan iyi değilse kullanılmaz.
- Model sunucuda çalışır. Düğümdeki kural sistemi yedek olarak her zaman açık kalır: sunucu kapalıyken de alarm verilir.

### Değerlendirme

- Veri **deney bazında** bölünür: bir yakma deneyinin tamamı ya eğitimde ya testte olur. Satırları rastgele bölmek aynı deneyden ardışık saniyeleri iki tarafa da koyar ve sonucu olduğundan iyi gösterir.
- Ölçülecekler:
  - Yangını kaçırmama oranı (recall)
  - Günde kaç yanlış alarm
  - Yangın başladıktan kaç saniye sonra fark edildiği

### Kendi verimizi toplama

Hazır veri setleri bizim sensörlerimizle birebir aynı değil. Asıl eğitim verisi kendi deneylerimizden gelecek.

| Senaryo | Etiket |
|---|---|
| Gündüz ve gece normal ortam, günlerce | `normal` |
| Sensöre güneş vurması, el feneri | `yaniltici` |
| Kaynayan su buharı, nefes, el ısısı | `yaniltici` |
| Araba egzozu, sönük sigara, tütsü | `yaniltici` / `dumanli_yanma` |
| Metal kovada kâğıt, kuru yaprak, odun parçası (alevli) | `alevli_yanma` |
| Söndürülmüş, tüten yaprak / talaş | `dumanli_yanma` |

Her deneyde `etiket.csv` dosyasına başlangıç-bitiş zamanı, düğüm, mesafe, senaryo ve kısa not yazılır.

**Güvenlik:** Yakma deneyleri sadece danışman öğretmen gözetiminde, açık ve yanıcı maddeden uzak bir alanda, yanında yangın söndürücü ve su varken yapılır. Orman içinde ya da yakınında kesinlikle yakma yapılmaz.

### Hazır veri setleri

| Veri seti | İçerik | Nasıl kullanılır |
|---|---|---|
| D-Fire | ~21.500 görüntü, alev ve duman kutuları (YOLO biçimi) | Kamera fotoğraflarında alev / duman tespiti modeli |
| FLAME | Drondan çekilmiş yangın / yangın yok görüntüleri | Orman ortamında görüntü sınıflandırma |
| Kaggle smoke detection (IoT) | Duman dedektörlerinden 1 Hz sensör ölçümleri | Sensör tarafında yöntem denemesi |

Kaggle setindeki sensörler bizimkilerden farklı, sadece sıcaklık ve nem ortak. Bu set modeli doğrudan eğitmek için değil, yöntemi (pencere özellikleri, deney bazlı bölme) önceden denemek için kullanılır. Lisanslar indirmeden önce kontrol edilecek.

### Kamerayla birleştirme

1. Düğüm şüpheye geçince kameradan fotoğraf istenir (`foto_iste` olayı zaten var).
2. Sunucu fotoğrafı D-Fire ile eğitilmiş küçük bir YOLO modelinden geçirir.
3. Son karar sensör skoru ile kamera skorunun birleşimi. İkisi de yangın diyorsa alarm güveni yüksek.

## 4. Sunucu klasör yapısı (öneri)

```
sunucu/
  alici.py        CoAP / seri porttan mesaj alır, ham dosyaya yazar, saati düğümlere gönderir
  kalite.py       bayat / yanlış veri bayrakları
  isle.py         ham ➜ işlenmiş + özellikler (sürümlü)
  etiketle.py     etiket.csv ile ölçümleri eşleştirir
  egit.py         model eğitimi + deney bazlı değerlendirme
  tahmin.py       canlı veride model skoru
  panel.py        canlı durum, düğümler, alarmlar (tarayıcıda)
veri/
  ham/            günlük .jsonl dosyaları (değişmez)
  veri.sqlite
  etiket.csv
modeller/
```

## 5. Yapılacaklar sırası

1. ~~Düğüm kodlarına `boot`, `seq`, ham mV alanları ve `/zaman` kaynağı eklenir.~~ Yapıldı (2026-12-16): `ag_test_N1_mq2`, `ag_test_N2_deneyap`. Ölçümler `VERI {json}`, olaylar `OLAY {json}` satırı olarak seri porta yazılır. Kök düğüm bunları `/zaman` gönderen sunucuya CoAP `POST /sens` ve `POST /olay` ile iletir. USB'den saat `Z<utc ms>` komutuyla ayarlanır. Kontrol aracı: `sunucu/seri_kontrol.py`. Kartta henüz denenmedi.
2. `alici.py` + ham kayıt. Sunucu 1 gün açık bırakılır, veri birikmesi kontrol edilir.
3. `kalite.py`: bayat ve yanlış veri bayrakları, sahte bozuk verilerle test edilir.
4. Deney protokolü ve `etiket.csv` ile veri toplama başlar.
5. Özellikler + Random Forest. Kural tabanlı sistemle karşılaştırılır.
6. Kamera fotoğrafı + D-Fire modeli, sonra ikisinin birleşimi.
