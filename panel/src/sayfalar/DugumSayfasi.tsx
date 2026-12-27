import { useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card"
import { BaglantiNoktasi, Bos, DuzeyRozeti, SayfaBaslik, Secici } from "@/components/ortak"
import { Grafik } from "@/components/Grafik"
import { useCanli, useSimdi, yasHesapla } from "@/lib/veri"
import { duzeyBolgeleri, useOlcumler, zaman } from "@/lib/useOlcumler"
import { once, sayi, yuzde } from "@/lib/bicim"

const ARALIKLAR: [number, string][] = [
  [15, "15 dk"],
  [60, "1 sa"],
  [360, "6 sa"],
  [1440, "24 sa"],
]

const GRAFIKLER = [
  { anahtar: "T", ad: "Sıcaklık", birim: "°C", ondalik: 1, renk: "var(--chart-5)", aciklama: "DHT22" },
  { anahtar: "H", ad: "Bağıl nem", birim: "%", ondalik: 1, renk: "var(--chart-1)", aciklama: "DHT22" },
  { anahtar: "gaz_mv", ad: "Gaz", birim: "mV", ondalik: 0, renk: "var(--chart-3)", aciklama: "Ham ADC, ısınma hariç" },
  { anahtar: "alev_mv", ad: "Alev", birim: "mV", ondalik: 0, renk: "var(--chart-4)", aciklama: "Ham ADC, düşmesi alev demek" },
] as const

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
      olcumler.map((o) => ({
        t: zaman(o),
        T: o.T,
        H: o.H,
        gaz_mv: o.isinma ? null : o.gaz_mv,
        alev_mv: o.alev_mv,
      })),
    [olcumler],
  )
  const bolgeler = useMemo(() => duzeyBolgeleri(olcumler), [olcumler])
  const iyi = olcumler.filter((o) => o.kalite === "IYI").length

  if (!durum) return <Bos>Sunucuya bağlanılıyor…</Bos>
  if (!d) return <Bos>Henüz düğüm yok</Bos>

  return (
    <>
      <SayfaBaslik
        baslik={`Düğüm ${d.dugum}`}
        aciklama="Sensör ölçümlerinin zaman grafiği. Renkli alanlar düğümün şüphe ya da alarm düzeyinde olduğu süreleri gösterir."
        sag={
          <div className="flex flex-wrap items-center gap-3">
            <Secici deger={ad!} secenekler={dugumler.map((x) => [x.dugum, x.dugum])} degis={(v) => git("dugum/" + v)} />
            <Secici deger={dakika} secenekler={ARALIKLAR} degis={setDakika} />
          </div>
        }
      />

      <Card size="sm">
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          <DuzeyRozeti duzey={d.duzey} />
          <BaglantiNoktasi acik={yasHesapla(d, saatFarki, simdi).cevrimici} etiket={`Son ölçüm ${once(yasHesapla(d, saatFarki, simdi).yas)}`} />
          <Bilgi ad="Gaz modülü" deger={d.gaz_modul} />
          <Bilgi ad="Açılış / sıra" deger={`${d.boot} / ${d.seq}`} />
          <Bilgi ad="Sağlanan ölçüt" deger={`${d.olcut} / 4`} />
          <Bilgi ad="Saat" deger={d.saat ? "ayarlı" : "yok"} />
          {d.rssi !== 0 && <Bilgi ad="Sinyal" deger={`${d.rssi} dBm`} />}
          <Bilgi ad="Aralıktaki ölçüm" deger={`${sayi(olcumler.length)} (${olcumler.length ? yuzde(iyi / olcumler.length, 0) : "—"} iyi)`} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {GRAFIKLER.map((g) => (
          <Card key={g.anahtar}>
            <CardHeader>
              <CardTitle>{g.ad}</CardTitle>
              <CardDescription>{g.aciklama}</CardDescription>
              <CardAction className="sayi font-mono text-lg font-medium">
                {sayi(d[g.anahtar], g.ondalik)}
                <span className="ml-1 text-xs font-normal text-muted-foreground">{g.birim}</span>
              </CardAction>
            </CardHeader>
            <CardContent>
              {yukleniyor && !veri.length ? (
                <div className="h-[200px] animate-pulse rounded-md bg-muted/40" />
              ) : veri.length ? (
                <Grafik
                  veri={veri}
                  seriler={[{ anahtar: g.anahtar, ad: g.ad, renk: g.renk }]}
                  birim={g.birim}
                  ondalik={g.ondalik}
                  bolgeler={bolgeler}
                />
              ) : (
                <Bos>Bu aralıkta ölçüm yok</Bos>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  )
}

function Bilgi({ ad, deger }: { ad: string; deger: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{ad}</div>
      <div className="sayi font-mono text-sm">{deger}</div>
    </div>
  )
}
