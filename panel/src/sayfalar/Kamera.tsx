import { useEffect, useState } from "react"
import { Camera, ExternalLink, Pause, Play, VideoOff } from "lucide-react"
import { Bos, Hap } from "@/components/ortak"
import { KameraSkor } from "@/components/KameraSkor"
import { useKamera } from "@/lib/kamera"
import { useCanli } from "@/lib/veri"
import { once, saat, tarih } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const DUGME =
  "inline-flex min-h-8 items-center gap-1.5 rounded-lg border bg-card px-3 text-[13px] font-medium transition-colors duration-[120ms] hover:bg-muted"

function Zaman({ fark }: { fark: number }) {
  const [t, setT] = useState(Date.now())
  useEffect(() => {
    const z = setInterval(() => setT(Date.now()), 1000)
    return () => clearInterval(z)
  }, [])
  return <>{new Date(t + fark).toLocaleDateString("tr-TR")} {saat(t + fark)}</>
}

function SunucudanKamera({ k }: { k: ReturnType<typeof useKamera> }) {
  const son = k.son!
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <section className="overflow-hidden rounded-xl border bg-card lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
          <h2 className="baslik flex items-center gap-2 text-lg tracking-[-0.01em]">
            <span className={cn("size-2 rounded-full", k.canli ? "bg-duzey-normal" : "bg-cizgi")} aria-hidden />
            ESP32-CAM
          </h2>
          <span className="etiket-mono text-muted-foreground">{k.canli ? "Canlı, 2-3 saniyede bir kare" : `Kamera sessiz, son veri ${once(k.yas)}`}</span>
        </div>
        <div className="relative flex aspect-[4/3] items-center justify-center bg-[#0f1512]">
          {k.foto ? (
            <img src={k.foto} alt="ESP32-CAM son görüntü" className={cn("h-full w-full object-contain", !k.canli && "opacity-50")} />
          ) : (
            <span className="text-[13px] text-white/70">Görüntü bekleniyor</span>
          )}
          {son.foto_zaman > 0 && <span className="etiket-mono sayi absolute bottom-3 left-3 rounded-md bg-black/70 px-3 py-1.5 text-white">{tarih(son.foto_zaman)}</span>}
        </div>
      </section>
      <section className="rounded-xl border bg-card p-6">
        <h2 className="baslik text-lg tracking-[-0.01em]">Yapay zekâ sonucu</h2>
        <div className="mt-3">
          {!k.canli ? (
            <Hap className="bg-muted text-muted-foreground">Güncel değil</Hap>
          ) : son.durum !== 0 ? (
            <Hap className="bg-zemin-orta text-metin-orta">Kamera hatası {son.durum}</Hap>
          ) : son.dogrulandi ? (
            <Hap className="bg-zemin-yuksek text-metin-yuksek">Yangın tespit edildi</Hap>
          ) : (
            <Hap className="bg-zemin-normal text-metin-normal">Yangın tespiti yok</Hap>
          )}
        </div>
        <div className="mt-5">
          <KameraSkor k={son} />
        </div>
        <p className="mt-5 text-[13px] text-muted-foreground">
          Skorları ve kararı kameradaki model verir. Kamera tek başına ihbar açmaz, sensör alarmı da gerekir.
        </p>
      </section>
    </div>
  )
}

export default function Kamera() {
  const sunucudan = useKamera()
  const { durum, saatFarki } = useCanli()
  const adres = durum?.kamera?.replace(/\/$/, "") ?? ""
  const [fotolar, setFotolar] = useState<{ url: string; t: number }[]>([])
  const [yayin, setYayin] = useState(true)
  const [hata, setHata] = useState(false)
  const yayinUrl = adres ? `${adres.replace(/:\d+$/, "")}:81/yayin` : ""
  const cek = () => setFotolar((f) => [{ url: `${adres}/foto?t=${Date.now()}`, t: Date.now() + saatFarki }, ...f].slice(0, 6))

  if (sunucudan.son) return <SunucudanKamera k={sunucudan} />
  if (sunucudan.yukleniyor) return null
  if (!adres)
    return (
      <section className="rounded-xl border bg-card p-6">
        <h2 className="baslik text-lg tracking-[-0.01em]">Kameradan görüntü gelmiyor</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          ESP32-CAM bilgisayara USB ile bağlıyken görüntüyü iletmek için bu komutu çalıştırın:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg border bg-muted px-4 py-3 font-mono text-[13px]">
          python kamera_koprusu.py
        </pre>
      </section>
    )

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="overflow-hidden rounded-xl border bg-card lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
            <h2 className="baslik flex items-center gap-2 text-lg tracking-[-0.01em]">
              <span className={cn("size-2 rounded-full", yayin && !hata ? "bg-duzey-normal" : "bg-cizgi")} aria-hidden />
              ESP32-CAM canlı akış
            </h2>
            <span className="etiket-mono text-muted-foreground">MJPEG · bağlantı noktası 81</span>
          </div>
          <div className="relative flex aspect-video items-center justify-center bg-[#0f1512]">
            {yayin && !hata ? (
              <img src={yayinUrl} alt="ESP32-CAM canlı görüntü" className="h-full w-full object-contain" onError={() => setHata(true)} />
            ) : (
              <span className="flex flex-col items-center gap-2 text-[13px] text-white/70">
                <VideoOff className="size-6" aria-hidden />
                {hata ? "Kameraya ulaşılamadı" : "Yayın durduruldu"}
              </span>
            )}
            <div className="etiket-mono absolute inset-x-3 bottom-3 flex flex-wrap justify-between gap-2 rounded-md bg-black/70 px-3 py-1.5 text-white">
              <span className="sayi">
                <Zaman fark={saatFarki} /> · ESP32-CAM
              </span>
              <span className="text-white/70">{yayinUrl}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t bg-muted/50 px-6 py-3">
            <button
              className={DUGME}
              onClick={() => {
                setHata(false)
                setYayin((y) => !y)
              }}
            >
              {yayin ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {yayin ? "Durdur" : "Başlat"}
            </button>
            <button className={cn(DUGME, "border-primary bg-primary text-primary-foreground hover:bg-primary/90")} onClick={cek}>
              <Camera className="size-3.5" />
              Fotoğraf çek
            </button>
            <a href={adres} target="_blank" rel="noreferrer" className={cn(DUGME, "ml-auto text-muted-foreground")}>
              Kameranın kendi sayfası <ExternalLink className="size-3.5" />
            </a>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-6">
          <h2 className="baslik text-lg tracking-[-0.01em]">Kamera modülleri</h2>
          <div className="mt-4 space-y-3">
            <div className={cn("rounded-lg border p-4", !hata ? "border-primary/40 bg-birincil-zemin" : "bg-muted")}>
              <div className="flex items-center justify-between gap-2">
                <span className="etiket-mono font-semibold">ESP32-CAM · OV2640</span>
                {hata ? <Hap className="bg-muted text-muted-foreground">Ulaşılamıyor</Hap> : <Hap className="bg-card text-primary">Tanımlı</Hap>}
              </div>
              <div className="etiket-mono mt-2 break-all text-muted-foreground">{adres}</div>
            </div>
            {durum?.dugumler.map((d) => (
              <div key={d.dugum} className="rounded-lg border bg-muted/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="etiket-mono font-semibold">{d.dugum} · sensör düğümü</span>
                  <span className="etiket-mono text-muted-foreground">Kamera yok</span>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">Bu düğümde ESP32-CAM donanımı bulunmuyor.</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="baslik text-lg tracking-[-0.01em]">Çekilen görüntüler</h2>
          <span className="etiket-mono text-muted-foreground">Bu oturumda elle çekilen kareler</span>
        </div>
        <div className="mt-4">
          {fotolar.length === 0 ? (
            <Bos>Henüz fotoğraf çekilmedi. Canlı akışın altındaki "Fotoğraf çek" düğmesini kullanın.</Bos>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fotolar.map((f) => (
                <figure key={f.t} className="overflow-hidden rounded-lg border">
                  <img src={f.url} alt={`ESP32-CAM fotoğrafı, ${saat(f.t)}`} className="aspect-[4/3] w-full bg-muted object-cover" />
                  <figcaption className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className="text-[13px] font-medium">ESP32-CAM · elle çekim</span>
                    <span className="etiket-mono sayi text-muted-foreground">
                      {new Date(f.t).toLocaleDateString("tr-TR")} {saat(f.t)}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
