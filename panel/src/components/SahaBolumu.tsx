import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { Maximize, Minimize, Minus, Plus } from "lucide-react"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD } from "@/lib/bicim"
import { useKoyu } from "@/lib/tema"
import { Hap, Secici } from "@/components/ortak"
import { cn } from "@/lib/utils"

const Saha3D = lazy(() => import("./Saha3D"))

const RENK: Record<Duzey, string> = {
  NORMAL: "var(--duzey-normal)",
  DUSUK: "var(--duzey-dusuk)",
  ORTA: "var(--duzey-orta)",
  YUKSEK: "var(--duzey-yuksek)",
}
const KONUM2D: Record<string, [number, number]> = { N1: [30, 52], N2: [70, 60], N3: [46, 22], N4: [56, 86] }

function webglVar() {
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
}

/** Ustten bakis: ayni bilgi, es yukselti egrileriyle. */
function Saha2D({ dugumler, cevrimici, sec }: { dugumler: DugumDurum[]; cevrimici: (d: DugumDurum) => boolean; sec: (a: string) => void }) {
  const egriler = Array.from({ length: 12 }, (_, i) => {
    const y = 6 + i * 8
    return `M -5 ${y} C 25 ${y - 6 + (i % 3) * 3}, 60 ${y + 7 - (i % 4) * 2}, 105 ${y - 2}`
  })
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Saha haritası, üstten görünüm">
      {egriler.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="var(--cizgi)" strokeOpacity={0.35} strokeWidth={0.25} vectorEffect="non-scaling-stroke" />
      ))}
      {dugumler
        .filter((d) => d.dugum !== "N1" && KONUM2D[d.dugum])
        .map((d) => (
          <line
            key={d.dugum}
            x1={KONUM2D.N1[0]}
            y1={KONUM2D.N1[1]}
            x2={KONUM2D[d.dugum][0]}
            y2={KONUM2D[d.dugum][1]}
            stroke="var(--primary)"
            strokeWidth={1.5}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {dugumler
        .filter((d) => KONUM2D[d.dugum])
        .map((d) => {
          const [x, y] = KONUM2D[d.dugum]
          const r = cevrimici(d) ? RENK[d.duzey] : "var(--cizgi)"
          return (
            <g key={d.dugum} onClick={() => sec(d.dugum)} className="cursor-pointer">
              <circle cx={x} cy={y} r="5" fill={r} opacity="0.14" />
              <circle cx={x} cy={y} r="1.6" fill="var(--card)" stroke={r} strokeWidth="0.8" />
              <text x={x + 3} y={y - 2.5} fontSize="3" fill="var(--foreground)" className="font-mono">
                {d.dugum}
              </text>
            </g>
          )
        })}
    </svg>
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
  const gl = webglVar()
  const [uc, setUc] = useState(() => localStorage.getItem("saha3d") !== "0" && gl)
  const [yakinlik, setYakinlik] = useState({ yon: 0, n: 0 })
  const [tam, setTam] = useState(false)
  const kutu = useRef<HTMLElement>(null)
  const degis = (v: boolean) => {
    localStorage.setItem("saha3d", v ? "1" : "0")
    setUc(v)
  }
  useEffect(() => {
    const f = () => setTam(document.fullscreenElement === kutu.current)
    document.addEventListener("fullscreenchange", f)
    return () => document.removeEventListener("fullscreenchange", f)
  }, [])
  const tamEkran = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await kutu.current?.requestFullscreen()
  }
  const rssi = dugumler.filter((d) => d.rssi).map((d) => d.rssi)
  const kok = dugumler.find((d) => d.dugum === "N1")
  const komsular = dugumler.filter((d) => d.dugum !== "N1")
  const hatAcik = !!kok && cevrimici(kok) && komsular.some(cevrimici)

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
        <div className="flex items-center gap-2">
          <Secici
            etiket="Harita görünümü"
            mono={false}
            deger={uc ? "3d" : "ust"}
            secenekler={gl ? [["3d", "3D"], ["ust", "Üstten"]] : [["ust", "Üstten"]]}
            degis={(v) => degis(v === "3d")}
          />
          <button className={ARAC} disabled={!uc} onClick={() => setYakinlik((y) => ({ yon: 1, n: y.n + 1 }))} aria-label="Yakınlaştır">
            <Plus className="size-4" />
          </button>
          <button className={ARAC} disabled={!uc} onClick={() => setYakinlik((y) => ({ yon: -1, n: y.n + 1 }))} aria-label="Uzaklaştır">
            <Minus className="size-4" />
          </button>
          <button className={ARAC} onClick={tamEkran} aria-label={tam ? "Tam ekrandan çık" : "Tam ekran"}>
            {tam ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </button>
        </div>
      </div>

      <div className={cn("relative bg-saha-zemin", tam ? "flex-1" : "h-[400px]")}>
        <div className="absolute inset-0">
          {uc ? (
            <Suspense fallback={null}>
              <Saha3D dugumler={dugumler} cevrimici={cevrimici} sec={sec} koyu={koyu} yakinlik={yakinlik} />
            </Suspense>
          ) : (
            <Saha2D dugumler={dugumler} cevrimici={cevrimici} sec={sec} />
          )}
        </div>
        {komsular.length > 0 && (
          <div className="pointer-events-none absolute top-4 right-4 hidden rounded-lg border bg-card px-4 py-2.5 sm:block">
            <div className="etiket-mono flex gap-4 text-primary uppercase">
              <span>Wi-Fi komşu doğrulama</span>
              {rssi.length > 0 && <span className="sayi normal-case">{rssi.join(" / ")} dBm</span>}
            </div>
            <div className="mt-0.5 text-[13px] text-foreground">
              {komsular.map((d) => `N1 ↔ ${d.dugum}`).join(", ")} bağlantısı {hatAcik ? "aktif" : "kesik"}
            </div>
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
        <span className="etiket-mono text-muted-foreground">Temsilî orman topografyası ve düğüm konumları</span>
      </div>
    </section>
  )
}
