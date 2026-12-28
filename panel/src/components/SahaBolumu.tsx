import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from "react"
import { Maximize, Minimize, Minus, Plus } from "lucide-react"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD, sayi } from "@/lib/bicim"
import { agaclariDik } from "@/lib/arazi"
import { metreYaz, useKonumlar, useMesafeler, type Mesafe, type Mesafeler } from "@/lib/mesafe"
import { useKoyu } from "@/lib/tema"
import { Hap, Secici } from "@/components/ortak"
import { cn } from "@/lib/utils"

const Saha3D = lazy(() => import("./Saha3D"))
const Harita = lazy(() => import("@/sayfalar/Harita"))

type Gorunum = "temsili" | "gercek"
const GORUNUM = "saha-gorunum"
function gorunumOku(): Gorunum {
  try { return localStorage.getItem(GORUNUM) === "gercek" ? "gercek" : "temsili" } catch { return "temsili" }
}

const RENK: Record<Duzey, string> = {
  NORMAL: "var(--duzey-normal)",
  DUSUK: "var(--duzey-dusuk)",
  ORTA: "var(--duzey-orta)",
  YUKSEK: "var(--duzey-yuksek)",
}
/** 3D haritadaki yeri ustten gorunume tasir. */
const duz = ([x, z]: [number, number]): [number, number] => [46 + x * 2.6, 50 + z * 1.6]

function webglVar() {
  try {
    const c = document.createElement("canvas")
    const g = c.getContext("webgl2") ?? c.getContext("webgl")
    g?.getExtension("WEBGL_lose_context")?.loseContext()
    return !!g
  } catch {
    return false
  }
}

/** Ustten gorunumde ayni agaclar, tac olarak. */
const Taclar = memo(function Taclar({ adlar }: { adlar: string }) {
  const yollar = useMemo(() => {
    const y: Record<string, string> = {}
    for (const a of agaclariDik(adlar.split(","))) {
      const [cx, cy] = duz([a.x, a.z])
      if (cx < -30 || cx > 130 || cy < -5 || cy > 105) continue
      const r = a.s * 1.8
      y[a.renk] = (y[a.renk] ?? "") + `M${(cx - r).toFixed(2)} ${cy.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`
    }
    return y
  }, [adlar])
  return Object.entries(yollar).map(([renk, d]) => <path key={renk} d={d} fill={renk} fillOpacity={0.7} />)
})

/** Ustten bakis: ayni bilgi, es yukselti egrileriyle. */
function Saha2D({ dugumler, cevrimici, sec, mesafeler }: { dugumler: DugumDurum[]; cevrimici: (d: DugumDurum) => boolean; sec: (a: string) => void; mesafeler: Mesafeler }) {
  const konumlar = useKonumlar(dugumler.map((d) => d.dugum), mesafeler)
  const yer = (ad: string) => duz(konumlar[ad])
  const egriler = Array.from({ length: 12 }, (_, i) => {
    const y = 6 + i * 8
    return `M -5 ${y} C 25 ${y - 6 + (i % 3) * 3}, 60 ${y + 7 - (i % 4) * 2}, 105 ${y - 2}`
  })
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Saha haritası, üstten görünüm">
      <Taclar adlar={dugumler.map((d) => d.dugum).join(",")} />
      {egriler.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="var(--cizgi)" strokeOpacity={0.35} strokeWidth={0.25} vectorEffect="non-scaling-stroke" />
      ))}
      {dugumler
        .filter((d) => d.dugum !== "N1" && konumlar.N1 && konumlar[d.dugum])
        .map((d) => (
          <g key={d.dugum}>
          <line
            x1={yer("N1")[0]}
            y1={yer("N1")[1]}
            x2={yer(d.dugum)[0]}
            y2={yer(d.dugum)[1]}
            stroke="var(--foreground)"
            strokeWidth={2.5}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
          {mesafeler[d.dugum] && (
            <text
              x={(yer("N1")[0] + yer(d.dugum)[0]) / 2}
              y={(yer("N1")[1] + yer(d.dugum)[1]) / 2 - 1.5}
              fontSize="2.4"
              textAnchor="middle"
              fill="var(--foreground)"
              stroke="var(--card)"
              strokeWidth={0.7}
              paintOrder="stroke"
              className="font-mono font-semibold"
            >
              ≈ {metreYaz(mesafeler[d.dugum].metre)}
            </text>
          )}
          </g>
        ))}
      {dugumler
        .filter((d) => konumlar[d.dugum])
        .map((d) => {
          const [x, y] = yer(d.dugum)
          const r = cevrimici(d) ? RENK[d.duzey] : "var(--cizgi)"
          return (
            <g key={d.dugum} onClick={() => sec(d.dugum)} className="cursor-pointer">
              <circle cx={x} cy={y} r="5" fill={r} opacity="0.14" />
              <circle cx={x} cy={y} r="1.6" fill="var(--card)" stroke={r} strokeWidth="0.8" />
              <text x={x + 3} y={y - 2.5} fontSize="3" fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.7} paintOrder="stroke" className="font-mono">
                {d.dugum}
              </text>
            </g>
          )
        })}
    </svg>
  )
}

/** Bir hattin sinyal gucu, tahmini mesafesi ve kalibrasyonu. */
function HatSatiri({ ad, m, acik, kalibreEt }: { ad: string; m?: Mesafe; acik: boolean; kalibreEt: (ad: string, metre: number | null) => void }) {
  const [form, setForm] = useState(false)
  const [metin, setMetin] = useState("")
  const metre = Number(metin.replace(",", "."))
  const gecerli = metre > 0 && metre <= 200
  return (
    <div className="py-1.5">
      <div className="flex items-baseline justify-between gap-6">
        <span className="text-[13px]">
          N1 ↔ {ad} <span className={acik ? "text-primary" : "text-metin-yuksek"}>{acik ? "aktif" : "kesik"}</span>
        </span>
        <span className="olcu text-xl">{m ? `≈ ${metreYaz(m.metre)}` : "—"}</span>
      </div>
      {m ? (
        <div className="etiket-mono mt-0.5 flex items-center justify-between gap-4 text-muted-foreground">
          <span>
            {sayi(m.rssi)} dBm · {metreYaz(m.enAz)} – {metreYaz(m.enCok)}
            {!acik && " · son bilinen"}
          </span>
          <button onClick={() => setForm((f) => !f)} aria-expanded={form} className="min-h-7 rounded px-1 text-primary hover:underline">
            {m.kalibre ? "Kalibreli" : "Kalibre et"}
          </button>
        </div>
      ) : (
        <div className="etiket-mono mt-0.5 text-muted-foreground">Sinyal gücü henüz gelmedi</div>
      )}
      {form && m && (
        <form
          className="mt-2 max-w-64 border-t pt-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!gecerli || !acik) return
            kalibreEt(ad, metre)
            setForm(false)
            setMetin("")
          }}
        >
          <label className="text-[13px] text-muted-foreground" htmlFor={"kal-" + ad}>
            Kutular arası gerçek mesafe (metre). Kutuları koyduktan sonra 20 sn bekleyin.
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={"kal-" + ad}
              inputMode="decimal"
              value={metin}
              onChange={(e) => setMetin(e.target.value)}
              placeholder="5"
              className="min-h-8 w-16 rounded-md border bg-background px-2 font-mono text-sm"
            />
            <button disabled={!gecerli || !acik} className="min-h-8 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground disabled:opacity-40">
              Kaydet
            </button>
            {m.kalibre && (
              <button type="button" onClick={() => kalibreEt(ad, null)} className="min-h-8 rounded-md border px-2 text-[13px]">
                Sıfırla
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

const ARAC = "flex size-9 items-center justify-center rounded-lg border bg-card text-foreground transition-colors duration-[120ms] hover:bg-muted disabled:opacity-40"

export function SahaBolumu({
  dugumler,
  cevrimici,
  sec,
  ozet,
}: {
  dugumler: DugumDurum[]
  cevrimici: (d: DugumDurum) => boolean
  sec: (a: string) => void
  ozet: { durum: string; alt: string; vurgu: string; aktif: number; toplam: number; guncelleme: number | null }
}) {
  const koyu = useKoyu()
  // 3D acilamazsa yedek olarak ustten gorunum cizilir
  const [uc] = useState(webglVar) // bir kez: her cizimde yeni WebGL baglami acmak haritayi dusuruyordu
  const [yakinlik, setYakinlik] = useState({ yon: 0, n: 0 })
  const [tam, setTam] = useState(false)
  const [gorunum, setGorunum] = useState(gorunumOku)
  const gercek = gorunum === "gercek"
  const gorunumSec = (g: Gorunum) => {
    setGorunum(g)
    try { localStorage.setItem(GORUNUM, g) } catch { /* secim yalnizca bu oturumda kalir */ }
  }
  const kutu = useRef<HTMLElement>(null)
  useEffect(() => {
    const f = () => setTam(document.fullscreenElement === kutu.current)
    document.addEventListener("fullscreenchange", f)
    return () => document.removeEventListener("fullscreenchange", f)
  }, [])
  const tamEkran = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await kutu.current?.requestFullscreen()
  }
  const { mesafeler, kalibreEt } = useMesafeler(dugumler)
  const kok = dugumler.find((d) => d.dugum === "N1")
  const komsular = dugumler.filter((d) => d.dugum !== "N1")

  return (
    <section
      ref={kutu}
      aria-labelledby="durum-baslik"
      className={cn("overflow-hidden rounded-xl border bg-card", tam && "flex flex-col")}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="durum-baslik" className="baslik text-[22px] leading-7 tracking-[-0.02em] md:text-[28px] md:leading-[34px]">
              Genel sistem durumu: <span className={ozet.vurgu}>{ozet.durum}</span>
            </h2>
            <Hap className="bg-birincil-zemin text-birincil-zemin-metin">
              Aktif düğüm: {ozet.aktif} / {ozet.toplam}
            </Hap>
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {ozet.guncelleme ? `Son güncelleme: ${new Date(ozet.guncelleme).toLocaleString("tr-TR")} · ` : ""}
            {ozet.alt}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Secici<Gorunum> deger={gorunum} degis={gorunumSec} mono={false} etiket="Harita görünümü" secenekler={[["temsili", "Temsilî"], ["gercek", "Gerçek harita"]]} />
          {/* gercek haritanin kendi yakinlastirma dugmeleri var */}
          {!gercek && <>
          <button className={ARAC} disabled={!uc} onClick={() => setYakinlik((y) => ({ yon: 1, n: y.n + 1 }))} aria-label="Yakınlaştır">
            <Plus className="size-4" />
          </button>
          <button className={ARAC} disabled={!uc} onClick={() => setYakinlik((y) => ({ yon: -1, n: y.n + 1 }))} aria-label="Uzaklaştır">
            <Minus className="size-4" />
          </button>
          </>}
          <button className={ARAC} onClick={tamEkran} aria-label={tam ? "Tam ekrandan çık" : "Tam ekran"}>
            {tam ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </button>
        </div>
      </div>

      <div className={cn("relative bg-saha-zemin", tam ? "flex-1" : "h-[clamp(420px,62vh,720px)]")}>
        <div className="absolute inset-0">
          {gercek ? (
            <Suspense fallback={<p className="flex h-full items-center justify-center text-sm text-muted-foreground">Harita yükleniyor…</p>}>
              <Harita gomulu />
            </Suspense>
          ) : uc ? (
            <Suspense fallback={null}>
              <Saha3D dugumler={dugumler} cevrimici={cevrimici} sec={sec} koyu={koyu} yakinlik={yakinlik} mesafeler={mesafeler} />
            </Suspense>
          ) : (
            <Saha2D dugumler={dugumler} cevrimici={cevrimici} sec={sec} mesafeler={mesafeler} />
          )}
        </div>
        {!gercek && komsular.length > 0 && (
          <div className="absolute top-4 left-4 hidden rounded-lg border bg-card/95 px-4 py-2 sm:block">
            <div className="etiket-mono text-primary">Sinyale göre mesafe</div>
            {komsular.map((d) => (
              <HatSatiri key={d.dugum} ad={d.dugum} m={mesafeler[d.dugum]} acik={!!kok && cevrimici(kok) && cevrimici(d)} kalibreEt={kalibreEt} />
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/50 px-6 py-2.5">
        <ul className="etiket-mono flex flex-wrap gap-x-4 gap-y-1 text-foreground" aria-label="Renk açıklaması">
          {(Object.keys(RENK) as Duzey[]).map((d) => (
            <li key={d} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: RENK[d] }} />
              {DUZEY_AD[d]}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-cizgi" />
            Sessiz
          </li>
        </ul>
        <span className="etiket-mono text-muted-foreground">
          {gercek
            ? "Yalnızca konumu girilen kutular görünür · konum, haritadaki Kutular listesinden girilir"
            : "Mesafe Wi-Fi sinyalinden tahmindir (GPS yok) · harita ölçeği logaritmik · yön ve arazi temsilî"}
        </span>
      </div>
    </section>
  )
}
