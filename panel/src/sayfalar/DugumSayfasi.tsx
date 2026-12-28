import { useMemo, useState } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Bos, DuzeyRozeti, Hap, SayfaBaslik, Secici } from "@/components/ortak"
import { Grafik } from "@/components/Grafik"
import { useCanli, useSimdi, yasHesapla } from "@/lib/veri"
import { duzeyBolgeleri, useOlcumler, zaman } from "@/lib/useOlcumler"
import { once, sayi, yuzde } from "@/lib/bicim"
import { modulAdi } from "@/sayfalar/GenelBakis"
import { cn } from "@/lib/utils"

const ARALIKLAR: [number, string][] = [
  [15, "15 dk"],
  [60, "1 sa"],
  [360, "6 sa"],
  [1440, "24 sa"],
]

const GRAFIKLER = [
  { anahtar: "T", ad: "Sıcaklık", birim: "°C", ondalik: 1, renk: "var(--chart-1)", aciklama: "DHT22" },
  { anahtar: "H", ad: "Bağıl nem", birim: "%", ondalik: 1, renk: "var(--chart-1)", aciklama: "DHT22" },
  { anahtar: "gaz_mv", ad: "Gaz", birim: "mV", ondalik: 0, renk: "var(--chart-3)", aciklama: "Ham ADC, kesik çizgi: sensör ısınıyor" },
  { anahtar: "alev_mv", ad: "Alev", birim: "mV", ondalik: 0, renk: "var(--chart-4)", aciklama: "Ham ADC, tabandan sapması alev demek" },
] as const

/** Bundan uzun veri kesintisinde çizgi birleştirilmez. Uzun aralıkta sunucu veriyi 1500 noktaya seyreltir, sınır ona göre büyür. */
const kesintiSiniri = (dakika: number) => Math.max(30_000, (dakika * 60_000 * 3) / 1500)

const birimli = (v: string, birim: string) => (birim === "%" ? `%${v}` : `${v} ${birim}`)

export default function DugumSayfasi({ secili, git }: { secili: string | null; git: (y: string) => void }) {
  const { durum, saatFarki } = useCanli()
  const simdi = useSimdi()
  const [dakika, setDakika] = useState(60)
  const dugumler = durum?.dugumler ?? []
  const ad = secili && dugumler.some((d) => d.dugum === secili) ? secili : (dugumler[0]?.dugum ?? null)
  const d = dugumler.find((x) => x.dugum === ad)
  const { olcumler, yukleniyor } = useOlcumler(ad, dakika)

  const veri = useMemo(
    () =>
      olcumler.flatMap((o, i) => {
        const t = zaman(o)
        const onceki = olcumler[i - 1]
        const nokta = {
          t,
          T: o.T,
          H: o.H,
          gaz_mv: o.isinma ? null : o.gaz_mv,
          // ısınma çizgisi ilk geçerli ölçüme kadar uzar, arada boşluk kalmaz
          gaz_isinma: o.isinma || onceki?.isinma ? o.gaz_mv : null,
          alev_mv: o.alev_mv,
        }
        const kesinti = onceki && t - zaman(onceki) > kesintiSiniri(dakika)
        return kesinti ? [{ t: t - 1, T: null, H: null, gaz_mv: null, gaz_isinma: null, alev_mv: null }, nokta] : [nokta]
      }),
    [olcumler, dakika],
  )
  const bolgeler = useMemo(() => duzeyBolgeleri(olcumler), [olcumler])
  const iyi = olcumler.filter((o) => o.kalite === "IYI").length

  if (!durum) return <Bos>Sunucuya bağlanılıyor…</Bos>
  if (!d) return <Bos>Henüz düğüm yok</Bos>
  const yas = yasHesapla(d, saatFarki, simdi)

  return (
    <>
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
          <h2 className="baslik text-lg tracking-[-0.01em]">Kayıtlı sensör düğümleri</h2>
          <span className="etiket-mono text-muted-foreground">Wi-Fi yıldız ağı · CoAP · 2 sn örnekleme</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Düğüm</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Sensör tipi</TableHead>
              <TableHead>Son ölçüm</TableHead>
              <TableHead>Sıcaklık</TableHead>
              <TableHead>Nem</TableHead>
              <TableHead>Gaz</TableHead>
              <TableHead>Alev</TableHead>
              <TableHead>Wi-Fi</TableHead>
              <TableHead className="pr-6 text-right">Ayrıntı</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="sayi font-mono text-[13px]">
            {dugumler.map((x) => {
              const y = yasHesapla(x, saatFarki, simdi)
              return (
                <TableRow key={x.dugum} className={cn(x.dugum === ad && "bg-birincil-zemin/40")}>
                  <TableCell className="pl-6 font-semibold">{x.dugum}</TableCell>
                  <TableCell>
                    {y.cevrimici ? (
                      <Hap className="bg-zemin-normal text-metin-normal">Çevrimiçi</Hap>
                    ) : (
                      <Hap className="bg-muted text-muted-foreground">Sessiz</Hap>
                    )}
                  </TableCell>
                  <TableCell className="font-sans whitespace-nowrap text-muted-foreground" title="DHT22, gaz ve alev sensörü">{modulAdi(x.gaz_modul)}</TableCell>
                  <TableCell>{once(y.yas)}</TableCell>
                  <TableCell>{sayi(x.T, 1)} °C</TableCell>
                  <TableCell>%{sayi(x.H, 1)}</TableCell>
                  <TableCell>{sayi(x.gaz_mv)} mV</TableCell>
                  <TableCell>{sayi(x.alev_mv)} mV</TableCell>
                  <TableCell>{x.rssi ? `${x.rssi} dBm` : "—"}</TableCell>
                  <TableCell className="pr-6 text-right">
                    <button
                      onClick={() => git("dugum/" + x.dugum)}
                      aria-current={x.dugum === ad ? "true" : undefined}
                      className="min-h-7 rounded-md px-2 font-sans text-[13px] font-medium text-primary transition-colors duration-[120ms] hover:bg-birincil-zemin"
                    >
                      İncele
                    </button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </section>

      <SayfaBaslik
        baslik={`Düğüm ${d.dugum} · Geçmiş ölçümler`}
        aciklama="Sensör ölçümlerinin zaman grafiği. Renkli alanlar düğümün şüphe ya da alarm düzeyinde olduğu süreleri gösterir."
        sag={
          <div className="flex flex-wrap items-center gap-2">
            <Secici etiket="Düğüm" deger={ad!} secenekler={dugumler.map((x) => [x.dugum, x.dugum])} degis={(v) => git("dugum/" + v)} />
            <Secici etiket="Zaman aralığı" deger={dakika} secenekler={ARALIKLAR} degis={setDakika} />
          </div>
        }
      />

      <div className="rounded-xl border bg-card px-6 py-5">
        <div className="flex flex-wrap items-center gap-4">
          {yas.cevrimici ? <DuzeyRozeti duzey={d.duzey} /> : <Hap className="bg-muted text-muted-foreground">Sessiz</Hap>}
          <span className="etiket-mono text-muted-foreground">Son ölçüm: {once(yas.yas)}</span>
        </div>
        <dl className="etiket-mono mt-4 flex flex-wrap gap-x-8 gap-y-2 text-muted-foreground">
          <Bilgi ad="Gaz modülü" deger={d.gaz_modul} />
          <Bilgi ad="Açılış / sıra" deger={`${d.boot} / ${d.seq}`} />
          <Bilgi ad="Sağlanan ölçüt" deger={`${d.olcut} / 4`} />
          <Bilgi ad="Saat" deger={d.saat ? "ayarlı" : "yok"} />
          {d.rssi !== 0 && <Bilgi ad="Sinyal" deger={`${d.rssi} dBm`} />}
          <Bilgi ad="Aralıktaki ölçüm" deger={`${sayi(olcumler.length)} (${olcumler.length ? yuzde(iyi / olcumler.length, 0) : "—"} iyi)`} />
        </dl>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {GRAFIKLER.map((g) => (
          <section key={g.anahtar} className="min-w-0 rounded-xl border bg-card p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="baslik text-lg tracking-[-0.01em]">{g.ad}</h3>
                <p className="etiket-mono mt-1 text-muted-foreground">{g.aciklama}</p>
              </div>
              <div className="olcu text-xl">{birimli(sayi(d[g.anahtar], g.ondalik), g.birim)}</div>
            </div>
            <div className="mt-5">
              {yukleniyor && !veri.length ? (
                <div className="h-[180px] animate-pulse rounded-md bg-muted" />
              ) : veri.length ? (
                <Grafik
                  veri={veri}
                  seriler={[
                    ...(g.anahtar === "gaz_mv" ? [{ anahtar: "gaz_isinma", ad: "Gaz (ısınıyor)", renk: g.renk, kesik: true }] : []),
                    { anahtar: g.anahtar, ad: g.ad, renk: g.renk },
                  ]}
                  birim={g.birim}
                  ondalik={g.ondalik}
                  bolgeler={bolgeler}
                  yukseklik={180}
                />
              ) : (
                <Bos>Bu aralıkta ölçüm yok</Bos>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

function Bilgi({ ad, deger }: { ad: string; deger: string }) {
  return (
    <div className="flex gap-1.5">
      <dt>{ad}:</dt>
      <dd className="sayi font-semibold text-foreground">{deger}</dd>
    </div>
  )
}
