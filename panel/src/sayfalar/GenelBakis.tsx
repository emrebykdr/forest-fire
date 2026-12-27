import { lazy, Suspense, useEffect, useMemo, useState } from "react"
import { ArrowUpRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardAction } from "@/components/ui/card"
import { BaglantiNoktasi, Bos, DuzeyRozeti, KaliteRozeti } from "@/components/ortak"
// grafik kutuphanesi agir; ilk boyamayi bekletmesin
const Grafik = lazy(() => import("@/components/Grafik").then((m) => ({ default: m.Grafik })))
import { OlayListesi } from "@/sayfalar/Olaylar"
import { SahaBolumu } from "@/components/SahaBolumu"
import { getir, sistemOzeti, useCanli, useSimdi, yasHesapla, type DugumDurum, type Kalite } from "@/lib/veri"
import { useOlcumler, zaman } from "@/lib/useOlcumler"
import { once, sayi, yuzde } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const DUGUM_RENK = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"]

function Ozet({ baslik, deger, alt, vurgu }: { baslik: string; deger: string; alt: string; vurgu?: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <div className="text-xs text-muted-foreground">{baslik}</div>
        <div className={cn("sayi text-2xl font-semibold tracking-tight", vurgu)}>{deger}</div>
        <div className="text-xs text-muted-foreground">{alt}</div>
      </CardContent>
    </Card>
  )
}

function Deger({ ad, deger, birim, ek }: { ad: string; deger: string; birim: string; ek?: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{ad}</div>
      <div className="sayi mt-0.5 font-mono text-lg font-medium">
        {deger}
        <span className="ml-1 text-xs font-normal text-muted-foreground">{birim}</span>
      </div>
      {ek && <div className="sayi text-xs text-muted-foreground">{ek}</div>}
    </div>
  )
}

function DugumKarti({ d, git, yas }: { d: DugumDurum; git: (y: string) => void; yas: { yas: number; cevrimici: boolean } }) {
  const kayip = !yas.cevrimici
  return (
    <Card className={cn(d.duzey === "ORTA" || d.duzey === "YUKSEK" ? "ring-duzey-orta/50" : "", kayip && "opacity-70")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {d.dugum}
          <span className="text-xs font-normal text-muted-foreground">{d.gaz_modul === "mq2" ? "MQ-2" : "Deneyap gaz"}</span>
        </CardTitle>
        <CardDescription>
          <BaglantiNoktasi acik={!kayip} etiket={kayip ? `Sessiz · son ölçüm ${once(yas.yas)}` : `Son ölçüm ${once(yas.yas)}`} />
        </CardDescription>
        <CardAction>
          <DuzeyRozeti duzey={d.duzey} />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Deger ad="Sıcaklık" deger={sayi(d.T, 1)} birim="°C" />
          <Deger ad="Nem" deger={sayi(d.H, 1)} birim="%" />
          <Deger ad="Gaz" deger={sayi(d.gaz_mv)} birim="mV" ek={d.isinma ? "ısınıyor" : `tabana göre +%${d.gazY}`} />
          <Deger ad="Alev" deger={sayi(d.alev_mv)} birim="mV" ek={`tabana göre −%${d.alevY}`} />
        </div>
        <div className="flex items-center gap-3 border-t pt-3 text-xs text-muted-foreground">
          <KaliteRozeti kalite={d.kalite} />
          <span className="sayi min-w-0 flex-1 truncate text-right font-mono">
            açılış {d.boot} · sıra {d.seq}
            {d.rssi ? ` · ${d.rssi} dBm` : ""}
            {!d.saat && " · saat yok"}
          </span>
          <button
            onClick={() => git("dugum/" + d.dugum)}
            className="group -my-1 inline-flex shrink-0 min-h-7 items-center gap-1 rounded-md px-2 text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            Ayrıntı <ArrowUpRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>
      </CardContent>
    </Card>
  )
}

function GazGrafigi({ dugumler }: { dugumler: string[] }) {
  // her dugum icin ayri istek; birlestirilmis zaman serisi
  const a = useOlcumler(dugumler[0] ?? null, 60)
  const b = useOlcumler(dugumler[1] ?? null, 60)
  const veri = useMemo(() => {
    const satir: Record<string, number | null>[] = []
    ;[a.olcumler, b.olcumler].forEach((liste, i) => {
      const ad = dugumler[i]
      if (!ad) return
      liste.forEach((o) => satir.push({ t: zaman(o), [ad]: o.isinma ? null : o.gaz_mv }))
    })
    return satir.sort((x, y) => (x.t as number) - (y.t as number))
  }, [a.olcumler, b.olcumler, dugumler])
  return (
    <Suspense fallback={<div style={{ height: 220 }} />}>
    <Grafik
      veri={veri}
      seriler={dugumler.slice(0, 2).map((d, i) => ({ anahtar: d, ad: d, renk: DUGUM_RENK[i] }))}
      birim="mV"
      yukseklik={220}
      bosluklariBirlestir
    />
    </Suspense>
  )
}

export default function GenelBakis({ git }: { git: (y: string) => void }) {
  const { durum, sonOlaylar, saatFarki } = useCanli()
  const simdi = useSimdi()
  const [kalite, setKalite] = useState<Kalite | null>(null)
  useEffect(() => {
    const f = () => getir<Kalite>("/api/kalite?saat=24").then(setKalite).catch(() => {})
    f()
    const z = setInterval(f, 30_000)
    return () => clearInterval(z)
  }, [])

  if (!durum) return <Bos>Sunucuya bağlanılıyor…</Bos>

  const dugumler = durum.dugumler
  const oz = sistemOzeti(durum, saatFarki, simdi)
  const k = kalite ? Object.values(kalite.dugumler) : []
  const toplam = k.reduce((s, x) => s + x.mesaj, 0)
  const kayip = k.reduce((s, x) => s + x.kayip, 0)
  const sonAlarm = Math.max(0, ...dugumler.map((d) => d.son_alarm ?? 0))
  const enKotu = dugumler.reduce<string>(
    (en, d) => (["NORMAL", "DUSUK", "ORTA", "YUKSEK"].indexOf(d.duzey) > ["NORMAL", "DUSUK", "ORTA", "YUKSEK"].indexOf(en) ? d.duzey : en),
    "NORMAL",
  )

  return (
    <>
      <SahaBolumu
        dugumler={dugumler}
        cevrimici={(d) => yasHesapla(d, saatFarki, simdi).cevrimici}
        sec={(ad) => git("dugum/" + ad)}
        ozet={{
          durum: oz.alarm ? "Alarm" : enKotu === "DUSUK" ? "Şüphe" : "Normal",
          alt: oz.alarm
            ? `${oz.alarm} düğüm orta ya da yüksek düzeyde. Komşu onayı bekleniyor ya da alındı.`
            : enKotu === "DUSUK"
              ? "Bir düğüm şüphe bildirdi, komşusuna soruyor."
              : `${oz.cevrimici} düğüm ölçüm gönderiyor, eşik aşan ölçüt yok.`,
          vurgu: oz.alarm ? "text-duzey-orta" : enKotu === "DUSUK" ? "text-duzey-dusuk" : "text-duzey-normal",
        }}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Ozet baslik="Ölçüm (24 sa)" deger={sayi(toplam)} alt={`${dugumler.length} düğümden, 10 sn aralıkla`} />
        <Ozet
          baslik="Çevrimiçi düğüm"
          deger={`${oz.cevrimici} / ${dugumler.length}`}
          alt="Son 30 sn içinde ölçüm gönderen"
        />
        <Ozet
          baslik="Veri kaybı (24 sa)"
          deger={toplam ? yuzde(kayip / (toplam + kayip), 2) : "—"}
          alt={`${sayi(toplam)} mesaj, ${sayi(kayip)} kayıp`}
        />
        <Ozet
          baslik="Son alarm"
          deger={sonAlarm ? once(simdi + saatFarki - sonAlarm) : "Yok"}
          alt={sonAlarm ? new Date(sonAlarm).toLocaleString("tr-TR") : "Kayıtlı alarm yok"}
        />
      </div>

      {dugumler.length === 0 ? (
        <Bos>
          Henüz ölçüm gelmedi. Kök düğümü USB'ye takıp sunucuyu <code className="font-mono">--seri COMx</code> ile başlatın.
        </Bos>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {dugumler.map((d) => (
            <DugumKarti key={d.dugum} d={d} git={git} yas={yasHesapla(d, saatFarki, simdi)} />
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Gaz sensörü, son 60 dakika</CardTitle>
            <CardDescription>Ham ADC değeri (mV). Isınma süresindeki ölçümler gösterilmez.</CardDescription>
            <CardAction>
              <ul className="flex gap-3 text-xs text-muted-foreground" aria-label="Çizgiler">
                {dugumler.slice(0, 2).map((d, i) => (
                  <li key={d.dugum} className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3 rounded-full" style={{ background: DUGUM_RENK[i] }} />
                    {d.dugum}
                  </li>
                ))}
              </ul>
            </CardAction>
          </CardHeader>
          <CardContent>
            {dugumler.length ? <GazGrafigi dugumler={dugumler.map((d) => d.dugum)} /> : <Bos>Veri yok</Bos>}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Son olaylar</CardTitle>
            <CardAction>
              <button
                onClick={() => git("olaylar")}
                className="inline-flex min-h-7 items-center rounded-md px-2.5 text-xs text-foreground/80 ring-1 ring-foreground/10 transition-colors hover:bg-foreground/10 hover:text-foreground hover:ring-foreground/20"
              >
                Tümünü gör
              </button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <OlayListesi olaylar={sonOlaylar.slice(0, 7)} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
