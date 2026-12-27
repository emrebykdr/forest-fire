import { lazy, Suspense, useEffect, useState } from "react"
import { MotionConfig, motion } from "motion/react"
import { Activity, Camera, Gauge, ListTree, Radio, ShieldCheck } from "lucide-react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { CanliBaglam, sistemOzeti, useCanliKaynak, useSimdi } from "@/lib/veri"
import { cn } from "@/lib/utils"
import { saat } from "@/lib/bicim"
import GenelBakis from "@/sayfalar/GenelBakis"

// genel bakis ilk acilista lazim; digerleri tiklaninca yuklenir
const DugumSayfasi = lazy(() => import("@/sayfalar/DugumSayfasi"))
const Olaylar = lazy(() => import("@/sayfalar/Olaylar"))
const VeriKalitesi = lazy(() => import("@/sayfalar/VeriKalitesi"))
const Kamera = lazy(() => import("@/sayfalar/Kamera"))

const SAYFALAR = [
  { yol: "genel", ad: "Genel bakış", ikon: Gauge },
  { yol: "dugum", ad: "Düğümler", ikon: Radio },
  { yol: "olaylar", ad: "Olaylar ve alarmlar", ikon: ListTree },
  { yol: "kalite", ad: "Veri kalitesi", ikon: ShieldCheck },
  { yol: "kamera", ad: "Kamera", ikon: Camera },
] as const

type Yol = (typeof SAYFALAR)[number]["yol"]

function useHash(): [Yol, string | null, (y: string) => void] {
  const oku = () => location.hash.replace(/^#\/?/, "") || "genel"
  const [h, setH] = useState(oku)
  useEffect(() => {
    const f = () => setH(oku())
    addEventListener("hashchange", f)
    return () => removeEventListener("hashchange", f)
  }, [])
  const [yol, arg] = h.split("/")
  const gecerli = SAYFALAR.some((s) => s.yol === yol) ? (yol as Yol) : "genel"
  return [gecerli, arg ?? null, (y) => (location.hash = "/" + y)]
}

function Saat({ fark }: { fark: number }) {
  const [t, setT] = useState(Date.now())
  useEffect(() => {
    const z = setInterval(() => setT(Date.now()), 1000)
    return () => clearInterval(z)
  }, [])
  return <span className="sayi hidden font-mono text-xs text-muted-foreground sm:inline">{saat(t + fark)}</span>
}

export default function App() {
  const canli = useCanliKaynak()
  const [yol, arg, git] = useHash()
  const { durum, bagli } = canli
  const simdi = useSimdi()
  const oz = durum ? sistemOzeti(durum, canli.saatFarki, simdi) : null
  const alarm = (oz?.alarm ?? 0) > 0

  return (
    <CanliBaglam.Provider value={canli}>
      <TooltipProvider>
        <a
          href="#icerik"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById("icerik")?.focus()
          }}
          className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          İçeriğe geç
        </a>
        <div className="flex min-h-svh">
          <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
            <div className="flex items-center gap-2.5 px-5 pt-5 pb-6">
              <img src="/favicon.svg" alt="" className="size-7" />
              <div className="leading-tight">
                <div className="text-sm font-semibold">Orman Yangını</div>
                <div className="text-xs text-muted-foreground">Erken tespit ağı</div>
              </div>
            </div>
            <nav className="flex flex-col gap-0.5 px-3" aria-label="Sayfalar">
              {SAYFALAR.map((s) => (
                <a
                  key={s.yol}
                  href={"#/" + s.yol}
                  aria-current={yol === s.yol ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                    yol === s.yol
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  )}
                >
                  <s.ikon className="size-4" />
                  {s.ad}
                </a>
              ))}
            </nav>
            <div className="mt-auto space-y-2 border-t border-sidebar-border px-5 py-4 text-xs text-muted-foreground">
              <div className="font-medium text-sidebar-foreground/80">Veri kaynakları</div>
              {durum && Object.keys(durum.kaynaklar).length === 0 && <div>Kaynak yok</div>}
              {durum &&
                Object.entries(durum.kaynaklar).map(([ad, k]) => (
                  <div key={ad} className="flex items-center justify-between gap-2" title={k.ayrinti}>
                    <span className="truncate font-mono">{ad}</span>
                    <span
                      className={cn(
                        k.durum === "BAGLI" || k.durum === "DINLIYOR" ? "text-duzey-normal" : "text-duzey-orta",
                      )}
                    >
                      {k.durum === "BAGLI" ? "bağlı" : k.durum === "DINLIYOR" ? "dinliyor" : k.durum.toLowerCase()}
                    </span>
                  </div>
                ))}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header
              className={cn(
                "sticky top-0 z-10 flex h-12 items-center gap-3 border-b px-4 backdrop-blur md:px-6",
                alarm ? "border-duzey-orta/40 bg-duzey-orta/10" : "bg-background/80",
              )}
            >
              <nav className="flex shrink-0 gap-0.5 md:hidden" aria-label="Sayfalar">
                {SAYFALAR.map((s) => (
                  <a
                    key={s.yol}
                    href={"#/" + s.yol}
                    aria-label={s.ad}
                    aria-current={yol === s.yol ? "page" : undefined}
                    className={cn("rounded-md p-2 transition-colors", yol === s.yol ? "bg-accent" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}
                  >
                    <s.ikon className="size-4" />
                  </a>
                ))}
              </nav>
              {alarm ? (
                <div className="flex items-center gap-2 text-sm font-medium text-duzey-orta">
                  <Activity className="nabiz size-4" />
                  {oz!.alarm} düğümde alarm
                </div>
              ) : (
                <div className="hidden text-sm text-muted-foreground sm:block">
                  {durum ? `${oz!.cevrimici}/${durum.dugumler.length} düğüm çevrimiçi` : "Bağlanıyor…"}
                </div>
              )}
              <div className="ml-auto flex items-center gap-3 sm:gap-4">
                {durum?.demo && (
                  <span className="rounded bg-duzey-dusuk/15 px-2 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap text-duzey-dusuk" title="Kart bağlı değil, yapay veri gösteriliyor">
                    DEMO<span className="hidden sm:inline"> VERİSİ</span>
                  </span>
                )}
                <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
                  <span className={cn("size-2 rounded-full", bagli ? "bg-duzey-normal" : "bg-duzey-yuksek")} />
                  {bagli ? "Canlı" : "Bağlantı yok"}
                </span>
                <Saat fark={canli.saatFarki} />
              </div>
            </header>

            <MotionConfig reducedMotion="user">
            <motion.main
              key={yol}
              id="icerik"
              tabIndex={-1}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 outline-none md:p-6"
            >
              <Suspense fallback={null}>
              {yol === "genel" && <GenelBakis git={git} />}
              {yol === "dugum" && <DugumSayfasi secili={arg} git={git} />}
              {yol === "olaylar" && <Olaylar />}
              {yol === "kalite" && <VeriKalitesi />}
              {yol === "kamera" && <Kamera />}
              </Suspense>
            </motion.main>
            </MotionConfig>
          </div>
        </div>
      </TooltipProvider>
    </CanliBaglam.Provider>
  )
}
