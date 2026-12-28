import { useState } from "react"
import { Check, Siren } from "lucide-react"
import { Bos, DuzeyRozeti, Hap } from "@/components/ortak"
import { KameraSkor } from "@/components/KameraSkor"
import { useBildirimler, type Bildirim } from "@/lib/kamera"
import { sayi, tarih, turkce } from "@/lib/bicim"
import type { Duzey } from "@/lib/veri"

function Kart({ b }: { b: Bildirim }) {
  const [hata, setHata] = useState(false)
  const s = b.sensor
  const teslim = () =>
    fetch(`/api/bildirim/${b.id}/teslim`, { method: "PUT" })
      .then((r) => setHata(!r.ok))
      .catch(() => setHata(true))
  return (
    <article className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center gap-3 border-b px-6 py-4">
        <h2 className="baslik text-lg tracking-[-0.01em]">Yangın ihbarı {b.id}</h2>
        {!!b.deneme && <Hap className="bg-muted text-muted-foreground">Deneme alarmı</Hap>}
        <Hap className={b.teslim ? "bg-zemin-normal text-metin-normal" : "bg-zemin-yuksek text-metin-yuksek"}>{b.teslim ? "Teslim alındı" : "Yeni"}</Hap>
        <span className="etiket-mono sayi ml-auto text-muted-foreground">{tarih(b.zaman)}</span>
      </header>
      <div className="grid gap-6 p-6 md:grid-cols-[minmax(0,320px)_1fr]">
        {b.foto ? (
          <img src={`/api/bildirim/${b.id}/foto`} alt={`İhbar ${b.id} kamera görüntüsü`} className="aspect-[4/3] w-full rounded-lg bg-muted object-cover" />
        ) : (
          <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-muted text-[13px] text-muted-foreground">Görüntü kaydı yok</div>
        )}
        <div className="space-y-5">
          <dl className="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Kime</dt>
              <dd className="font-medium">{b.kime.join(", ")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Konum</dt>
              <dd className="font-medium">{b.konum ? `${b.konum.lat.toFixed(5)}, ${b.konum.lon.toFixed(5)}` : b.dugum ? `${b.dugum} kutusunun konumu girilmemiş` : "Kameranın konumu kayıtlı değil"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Sensör alarmı</dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium">
                {b.dugum ?? "Yok, ihbarı kamera tek başına açtı"} {s.duzey && <DuzeyRozeti duzey={s.duzey as Duzey} />} {s.neden && turkce(s.neden)}
              </dd>
            </div>
            {b.dugum && <div>
              <dt className="text-muted-foreground">Ölçümler</dt>
              <dd className="sayi font-medium">
                {sayi(s.T, 1)} °C · nem %{sayi(s.H, 1)} · gaz {sayi(s.gaz_mv)} mV · alev {sayi(s.alev_mv)} mV
              </dd>
            </div>}
          </dl>
          <div className="max-w-sm">
            <p className="mb-2 text-[13px] text-muted-foreground">Kameranın verdiği skorlar</p>
            <KameraSkor k={b.kamera} />
          </div>
          {b.teslim ? (
            <p className="text-[13px] text-muted-foreground">Teslim alındı: {tarih(b.teslim)}</p>
          ) : (
            <button
              onClick={teslim}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-[120ms] hover:bg-primary/90"
            >
              <Check className="size-4" aria-hidden />
              Teslim al
            </button>
          )}
          {hata && <p role="alert" className="text-[13px] text-metin-yuksek">Kaydedilemedi, yeniden deneyin.</p>}
        </div>
      </div>
    </article>
  )
}

export default function Itfaiye() {
  const liste = useBildirimler()
  return (
    <>
      <section className="flex items-start gap-4 rounded-xl border bg-card px-6 py-5">
        <Siren className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="baslik text-lg tracking-[-0.01em]">Sanal itfaiye ekranı</h2>
          <p className="mt-1 max-w-3xl text-[13px] text-muted-foreground">
            Bu bir simülasyondur, ihbarlar gerçek itfaiyeye gönderilmez. Kamera en az 5 saniye kesintisiz yangın tespit ederse ihbar açılır. Sensör alarmı da varsa beklemeden açılır. Aynı olay için 10 dakika içinde ikinci ihbar açılmaz.
          </p>
        </div>
      </section>
      {!liste ? (
        <p className="text-sm text-muted-foreground">Yükleniyor…</p>
      ) : liste.length === 0 ? (
        <Bos>Henüz ihbar yok</Bos>
      ) : (
        liste.map((b) => <Kart key={b.id} b={b} />)
      )}
    </>
  )
}
