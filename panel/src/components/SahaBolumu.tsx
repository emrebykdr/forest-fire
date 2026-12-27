import { lazy, Suspense, useState } from "react"
import { Box, Map as Harita } from "lucide-react"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const Saha3D = lazy(() => import("./Saha3D"))

const RENK: Record<Duzey, string> = {
  NORMAL: "var(--duzey-normal)",
  DUSUK: "var(--duzey-dusuk)",
  ORTA: "var(--duzey-orta)",
  YUKSEK: "var(--duzey-yuksek)",
}
const KONUM2D: Record<string, [number, number]> = { N1: [28, 60], N2: [72, 40], N3: [45, 85], N4: [55, 18] }

function webglVar() {
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
}

/** 3D yoksa ya da kapatildiysa: ustten bakis, ayni bilgi. */
function Saha2D({ dugumler, cevrimici, sec }: { dugumler: DugumDurum[]; cevrimici: (d: DugumDurum) => boolean; sec: (a: string) => void }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Saha haritası, üstten görünüm">
      <defs>
        <pattern id="agac" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="0.9" fill="oklch(0.42 0.06 150 / 0.45)" />
        </pattern>
      </defs>
      <rect width="100" height="100" fill="url(#agac)" />
      {dugumler
        .filter((d) => d.dugum !== "N1" && KONUM2D[d.dugum])
        .map((d) => (
          <line key={d.dugum} x1={KONUM2D.N1[0]} y1={KONUM2D.N1[1]} x2={KONUM2D[d.dugum][0]} y2={KONUM2D[d.dugum][1]} stroke="oklch(0.78 0.11 205 / 0.5)" strokeWidth="0.3" strokeDasharray="1.2 0.8" />
        ))}
      {dugumler
        .filter((d) => KONUM2D[d.dugum])
        .map((d) => {
          const [x, y] = KONUM2D[d.dugum]
          const r = cevrimici(d) ? RENK[d.duzey] : "oklch(0.5 0.01 250)"
          return (
            <g key={d.dugum} onClick={() => sec(d.dugum)} className="cursor-pointer">
              <circle cx={x} cy={y} r="4" fill={r} opacity="0.15" />
              <circle cx={x} cy={y} r="1.6" fill={r} />
              <text x={x + 3} y={y - 2.5} fontSize="3" fill="currentColor" className="font-mono">
                {d.dugum}
              </text>
            </g>
          )
        })}
    </svg>
  )
}

export function SahaBolumu({
  dugumler,
  cevrimici,
  sec,
  ozet,
}: {
  dugumler: DugumDurum[]
  cevrimici: (d: DugumDurum) => boolean
  sec: (a: string) => void
  ozet: { durum: string; alt: string; vurgu: string }
}) {
  const [uc, setUc] = useState(() => localStorage.getItem("saha3d") !== "0" && webglVar())
  const degis = (v: boolean) => {
    localStorage.setItem("saha3d", v ? "1" : "0")
    setUc(v)
  }
  return (
    <section
      aria-labelledby="durum-baslik"
      className="relative h-[440px] overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_70%,oklch(0.3_0.05_145),oklch(0.2_0.03_150)_55%,oklch(0.17_0.012_250))] ring-1 ring-foreground/10"
    >
      <div className="absolute inset-0">
        {uc ? (
          <Suspense fallback={null}>
            <Saha3D dugumler={dugumler} cevrimici={cevrimici} sec={sec} />
          </Suspense>
        ) : (
          <Saha2D dugumler={dugumler} cevrimici={cevrimici} sec={sec} />
        )}
      </div>

      {/* metin DOM'da kalir; sahne okunmasa da bilgi burada */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-[oklch(0.17_0.012_250)] via-[oklch(0.17_0.012_250/0.6)] to-transparent p-6 pb-16">
        <h1 id="durum-baslik" className="baslik-serif text-4xl font-medium md:text-5xl">
          Durum: <span className={ozet.vurgu}>{ozet.durum}</span>
        </h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">{ozet.alt}</p>
      </div>

      <div className="absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-end justify-between gap-3">
        <ul className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-black/40 px-3 py-2 text-xs text-white/85 backdrop-blur-sm" aria-label="Renk açıklaması">
          {(Object.keys(RENK) as Duzey[]).map((d) => (
            <li key={d} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: RENK[d] }} />
              {DUZEY_AD[d]}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted-foreground/50" />
            Sessiz
          </li>
          <li className="text-white/60">Konumlar temsilî</li>
        </ul>
        <div className="flex rounded-lg bg-black/40 p-0.5 text-xs backdrop-blur-sm" role="radiogroup" aria-label="Harita görünümü">
          {[
            [true, "3D", Box],
            [false, "Üstten", Harita],
          ].map(([v, ad, Ikon]) => {
            const I = Ikon as typeof Box
            return (
              <button
                key={String(v)}
                role="radio"
                aria-checked={uc === v}
                disabled={v === true && !webglVar()}
                onClick={() => degis(v as boolean)}
                className={cn(
                  "flex min-h-7 items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors duration-150 disabled:opacity-40",
                  uc === v ? "bg-white/15 text-white hover:bg-white/22" : "text-white/70 hover:bg-white/15 hover:text-white",
                )}
              >
                <I className="size-3.5" />
                {ad as string}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
