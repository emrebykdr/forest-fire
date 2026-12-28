import { lazy, Suspense, useEffect, useMemo, useState } from "react"
import { ArrowUpRight } from "lucide-react"
import { Bos, DuzeyRozeti, KaliteRozeti, DUZEY_METIN } from "@/components/ortak"
// grafik kutuphanesi agir; ilk boyamayi bekletmesin
const Grafik = lazy(() => import("@/components/Grafik").then((m) => ({ default: m.Grafik })))
import { OlayListesi } from "@/sayfalar/Olaylar"
import { SahaBolumu } from "@/components/SahaBolumu"
import { getir, sistemOzeti, useCanli, useSimdi, yasHesapla, type DugumDurum, type Duzey, type Kalite } from "@/lib/veri"
import { useOlcumler, zaman } from "@/lib/useOlcumler"
import { once, sayi, yuzde } from "@/lib/bicim"
import { cn } from "@/lib/utils"

export const DUGUM_RENK = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"]
const SIRA: Duzey[] = ["NORMAL", "DUSUK", "ORTA", "YUKSEK"]

export const modulAdi = (m: string) => (m === "mq2" ? "MQ-2" : m.startsWith("deneyap") ? "Deneyap Gaz" : m)

function Ozet({ baslik, deger, alt, vurgu }: { baslik: string; deger: string; alt: string; vurgu?: string }) {
  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="text-[13px] text-muted-foreground">{baslik}</div>
      <div className={cn("olcu mt-2 text-2xl whitespace-nowrap md:text-[32px] md:leading-10 2xl:text-[40px] 2xl:leading-[46px]", vurgu)}>{deger}</div>
      <div className="mt-2 text-[13px] text-muted-foreground">{alt}</div>
    </div>
  )
}

function Deger({ ad, deger, birim, ek }: { ad: string; deger: string; birim: string; ek?: string }) {
  return (
    <div>
      <div className="text-[13px] text-muted-foreground">{ad}</div>
      <div className="olcu mt-1 text-2xl whitespace-nowrap md:text-[28px] md:leading-9">
        {birim === "%" ? (
          `%${deger}`
        ) : (
          <>
            {deger} <span className="text-sm font-medium text-muted-foreground">{birim}</span>
          </>
        )}
      </div>
      {ek && <div className="etiket-mono mt-0.5 text-muted-foreground">{ek}</div>}
    </div>
  )
}

function DugumKarti({ d, git, yas }: { d: DugumDurum; git: (y: string) => void; yas: { yas: number; cevrimici: boolean } }) {
  const kayip = !yas.cevrimici
  const alarm = d.duzey === "ORTA" || d.duzey === "YUKSEK"
  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-6",
        alarm && !kayip && "border-duzey-orta ring-1 ring-duzey-orta",
        kayip && "opacity-75",
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="baslik flex items-baseline gap-2 text-lg tracking-[-0.01em]">
            {d.dugum} – {modulAdi(d.gaz_modul)}
            {d.rssi !== 0 && <span className="etiket-mono font-normal text-muted-foreground">{d.rssi} dBm</span>}
          </h3>
          <div className="etiket-mono mt-1 text-muted-foreground">
            {kayip ? `Sessiz · son ölçüm: ${once(yas.yas)}` : `Son ölçüm: ${once(yas.yas)}`}
          </div>
        </div>
        {kayip ? (
          <span className="etiket-mono rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Sessiz</span>
        ) : (
          <DuzeyRozeti duzey={d.duzey} nokta />
        )}
      </header>
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-5 sm:grid-cols-4">
        <Deger ad="Sıcaklık" deger={sayi(d.T, 1)} birim="°C" />
        <Deger ad="Nem" deger={sayi(d.H, 1)} birim="%" />
        <Deger ad="Gaz" deger={sayi(d.gaz_mv)} birim="mV" ek={d.isinma ? "ısınıyor" : `taban +%${d.gazY}`} />
        <Deger ad="Alev" deger={sayi(d.alev_mv)} birim="mV" ek={`sapma %${d.alevY}`} />
      </div>
      <footer className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
        <span className="etiket-mono min-w-0 text-muted-foreground">
          Veri kalitesi: <KaliteRozeti kalite={d.kalite} />
          {!d.saat && " · saat yok"}
        </span>
        <button
          onClick={() => git("dugum/" + d.dugum)}
          className="group inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-primary transition-colors duration-[120ms] hover:bg-birincil-zemin"
        >
          Sensör ayrıntısı
          <ArrowUpRight className="size-4 transition-transform duration-[120ms] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      </footer>
    </article>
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
    <Suspense fallback={<div style={{ height: 230 }} />}>
      <Grafik
        veri={veri}
        seriler={dugumler.slice(0, 2).map((d, i) => ({ anahtar: d, ad: d, renk: DUGUM_RENK[i] }))}
        birim="mV"
        yukseklik={230}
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
  const canli = dugumler.filter((d) => yasHesapla(d, saatFarki, simdi).cevrimici)
  const enKotu = canli.reduce<Duzey>((en, d) => (SIRA.indexOf(d.duzey) > SIRA.indexOf(en) ? d.duzey : en), "NORMAL")
  const veriYok = oz.cevrimici === 0
  const sessiz = dugumler.length - oz.cevrimici
  const guncelleme = dugumler.length ? Math.max(...dugumler.map((d) => d.alis)) : null

  return (
    <>
      <SahaBolumu
        dugumler={dugumler}
        cevrimici={(d) => yasHesapla(d, saatFarki, simdi).cevrimici}
        sec={(ad) => git("dugum/" + ad)}
        ozet={{
          durum: veriYok ? "Veri yok" : oz.alarm ? "Alarm" : enKotu === "DUSUK" ? "Şüphe" : "Normal",
          alt: veriYok
            ? "Hiçbir düğümden ölçüm gelmiyor, sahanın durumu bilinmiyor"
            : oz.alarm
            ? `${oz.alarm} düğüm orta ya da yüksek düzeyde, komşu onayı bekleniyor ya da alındı`
            : enKotu === "DUSUK"
              ? "Bir düğüm şüphe bildirdi, komşusuna soruyor"
              : `${oz.cevrimici} düğüm ölçüm gönderiyor${sessiz ? `, ${sessiz} düğüm sessiz` : ""}, eşik aşan ölçüt yok`,
          vurgu: veriYok ? "text-muted-foreground" : DUZEY_METIN[oz.alarm ? "ORTA" : enKotu],
          aktif: oz.cevrimici,
          toplam: dugumler.length,
          guncelleme,
        }}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Ozet baslik="Ölçüm (24 sa)" deger={sayi(toplam)} alt={`${dugumler.length} düğümden`} />
        <Ozet baslik="Çevrimiçi düğüm" deger={`${oz.cevrimici} / ${dugumler.length}`} alt="Son 15 saniyede veri gönderen" />
        <Ozet
          baslik="Veri kaybı (24 sa)"
          deger={toplam ? yuzde(kayip / (toplam + kayip), 2) : "—"}
          alt={`${sayi(kayip)} kayıp mesaj`}
        />
        <Ozet
          baslik="Son alarm"
          deger={sonAlarm ? once(simdi + saatFarki - sonAlarm) : "Yok"}
          alt={sonAlarm ? new Date(sonAlarm).toLocaleString("tr-TR") : "Kayıtlı alarm yok"}
          vurgu={sonAlarm && simdi + saatFarki - sonAlarm < 10 * 60_000 ? "text-metin-orta" : undefined}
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
        <section className="min-w-0 rounded-xl border bg-card p-6 lg:col-span-3">
          <h3 className="baslik text-lg tracking-[-0.01em]">Gaz sensörü, son 60 dakika</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">Ham ADC değeri (mV). Isınma süresindeki ölçümler gösterilmez.</p>
          <ul className="etiket-mono mt-3 flex gap-4 text-muted-foreground" aria-label="Çizgiler">
            {dugumler.slice(0, 2).map((d, i) => (
              <li key={d.dugum} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full" style={{ background: DUGUM_RENK[i] }} />
                {d.dugum}
              </li>
            ))}
          </ul>
          <div className="mt-4">
            {dugumler.length ? <GazGrafigi dugumler={dugumler.map((d) => d.dugum)} /> : <Bos>Veri yok</Bos>}
          </div>
        </section>
        <section className="min-w-0 rounded-xl border bg-card p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="baslik text-lg tracking-[-0.01em]">Son olaylar</h3>
            <button
              onClick={() => git("olaylar")}
              className="min-h-8 rounded-md px-2 text-[13px] font-medium text-primary transition-colors duration-[120ms] hover:bg-birincil-zemin"
            >
              Tümünü gör
            </button>
          </div>
          <div className="mt-4">
            <OlayListesi olaylar={sonOlaylar.slice(0, 6)} />
          </div>
        </section>
      </div>
    </>
  )
}
