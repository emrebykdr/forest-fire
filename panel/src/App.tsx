import { lazy, Suspense, useEffect, useState } from "react"
import { MotionConfig, motion } from "motion/react"
import { BellRing, LayoutDashboard, Map as HaritaIkonu, Moon, Radio, ShieldCheck, Siren, Sun, Trees, Video, Volume2, VolumeX } from "lucide-react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { algilayanlar, CanliBaglam, sistemOzeti, useCanli, useCanliKaynak, useSimdi } from "@/lib/veri"
import { cn } from "@/lib/utils"
import { saat } from "@/lib/bicim"
import { AlarmEkrani, AlarmIkonu, useAlarmFazi } from "@/components/AlarmEkrani"
import { useSiren } from "@/lib/siren"
import { useYeniIhbarlar } from "@/lib/kamera"
import GenelBakis from "@/sayfalar/GenelBakis"

// genel bakis ilk acilista lazim; digerleri tiklaninca yuklenir
const DugumSayfasi = lazy(() => import("@/sayfalar/DugumSayfasi"))
const Olaylar = lazy(() => import("@/sayfalar/Olaylar"))
const VeriKalitesi = lazy(() => import("@/sayfalar/VeriKalitesi"))
const Kamera = lazy(() => import("@/sayfalar/Kamera"))
const Itfaiye = lazy(() => import("@/sayfalar/Itfaiye"))
const Harita = lazy(() => import("@/sayfalar/Harita"))

const SAYFALAR = [
  { yol: "genel", ad: "Genel bakış", ikon: LayoutDashboard, alt: "Wi-Fi komşu doğrulama ağı" },
  { yol: "harita", ad: "Harita", ikon: HaritaIkonu, alt: "Konum, rota ve rüzgâr" },
  { yol: "dugum", ad: "Düğümler", ikon: Radio, alt: "Sensör ölçümleri ve geçmiş" },
  { yol: "olaylar", ad: "Olaylar ve alarmlar", ikon: BellRing, alt: "Kalıcı olay kaydı" },
  { yol: "kalite", ad: "Veri kalitesi", ikon: ShieldCheck, alt: "Ham ve işlenmiş veri ayrımı" },
  { yol: "kamera", ad: "Kamera", ikon: Video, alt: "ESP32-CAM görsel doğrulama" },
  { yol: "itfaiye", ad: "İtfaiye", ikon: Siren, alt: "Sanal ihbar ekranı" },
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

/** Koyu mod varsayilan; secim tarayicida saklanir. */
function useTema(): [boolean, () => void] {
  const [koyu, setKoyu] = useState(() => document.documentElement.classList.contains("dark"))
  useEffect(() => {
    document.documentElement.classList.toggle("dark", koyu)
    localStorage.setItem("tema-secimi", koyu ? "koyu" : "acik")
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", koyu ? "#0f1512" : "#f4f6f3")
  }, [koyu])
  return [koyu, () => setKoyu((k) => !k)]
}

function Saat({ fark }: { fark: number }) {
  const [t, setT] = useState(Date.now())
  useEffect(() => {
    const z = setInterval(() => setT(Date.now()), 1000)
    return () => clearInterval(z)
  }, [])
  return <span className="sayi">{saat(t + fark)}</span>
}

export default function App() {
  const canli = useCanliKaynak()
  return (
    <CanliBaglam.Provider value={canli}>
      <Govde />
    </CanliBaglam.Provider>
  )
}

function Govde() {
  const canli = useCanli()
  const [yol, arg, git] = useHash()
  const [koyu, temaDegis] = useTema()
  const { durum, bagli } = canli
  const simdi = useSimdi()
  const oz = durum ? sistemOzeti(durum, canli.saatFarki, simdi) : null
  const ihbarlar = useYeniIhbarlar(simdi + canli.saatFarki)
  // 1 dugum: uyari, 2 dugum: kamera ekrani, kamera da gorurse: ihbar
  const alarmlar = algilayanlar(durum, canli.saatFarki, simdi)
  const kameraAc = alarmlar.length >= 2
  const alarm = alarmlar.length > 0 || ihbarlar.length > 0
  const siren = useSiren()
  const uyari = useAlarmFazi(
    [...alarmlar.map((d) => d.dugum), ...(kameraAc ? ["kamera-ekrani"] : []), ...ihbarlar.map((b) => `ihbar-${b.id}`)],
    kameraAc,
    siren.cal,
    siren.durdur,
  )
  const sayfa = SAYFALAR.find((s) => s.yol === yol)!
  const kaynaklar = durum ? Object.entries(durum.kaynaklar) : []
  const kaynakAcik = kaynaklar.some(([, k]) => k.durum === "BAGLI" || k.durum === "DINLIYOR")

  return (
    <>
      <TooltipProvider>
        <a
          href="#icerik"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById("icerik")?.focus()
          }}
          className="sr-only z-50 rounded-md bg-card px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          İçeriğe geç
        </a>
        <div className="flex min-h-svh">
          <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
            <div className="flex items-start gap-3 px-4 pt-5 pb-7">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Trees className="size-5" aria-hidden />
              </span>
              <div className="leading-tight">
                <div className="baslik text-base">Code of Snow</div>
                <div className="mt-1 text-xs text-muted-foreground">Mobil İtfaiye Operasyon ve Karar Destek Sistemi</div>
              </div>
            </div>
            <nav className="flex flex-col gap-1 px-4" aria-label="Sayfalar">
              {SAYFALAR.map((s) => (
                <a
                  key={s.yol}
                  href={"#/" + s.yol}
                  aria-current={yol === s.yol ? "page" : undefined}
                  className={cn(
                    "flex min-h-9 items-center gap-2.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors duration-[120ms]",
                    yol === s.yol
                      ? "border-primary/15 bg-sidebar-accent text-sidebar-accent-foreground"
                      : "border-transparent text-sidebar-foreground/75 hover:bg-muted hover:text-sidebar-foreground",
                  )}
                >
                  <s.ikon className="size-4" aria-hidden />
                  {s.ad}
                </a>
              ))}
            </nav>
            <div className="mt-auto space-y-3 border-t border-sidebar-border px-4 py-4 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Sistem durumu</span>
                <span className={cn("etiket-mono inline-flex items-center gap-1.5", bagli ? "text-primary" : "text-metin-yuksek")}>
                  <span className={cn("size-1.5 rounded-full", bagli ? "bg-duzey-normal" : "bg-duzey-yuksek")} />
                  {bagli ? "Çevrimiçi" : "Bağlantı yok"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Veri kaynağı</span>
                <span
                  className="etiket-mono rounded-md border bg-muted px-2 py-0.5"
                  title={durum?.demo ? "Kart bağlı değil, sunucu yapay veri üretiyor" : kaynaklar.map(([a, k]) => `${a}: ${k.ayrinti}`).join("\n")}
                >
                  {!durum ? "—" : durum.demo ? "Demo" : kaynakAcik ? "Gerçek" : "Kaynak yok"}
                </span>
              </div>
              <button
                onClick={temaDegis}
                className="flex min-h-8 w-full items-center justify-center gap-2 rounded-lg border bg-card text-[13px] text-muted-foreground transition-colors duration-[120ms] hover:bg-muted hover:text-foreground"
              >
                {koyu ? <Sun className="size-3.5" aria-hidden /> : <Moon className="size-3.5" aria-hidden />}
                {koyu ? "Açık tema" : "Koyu tema"}
              </button>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header
              className={cn(
                "sticky top-0 z-30 flex h-16 items-center gap-4 border-b px-4 md:px-6",
                alarm ? "border-duzey-orta/40 bg-zemin-orta" : "bg-card",
              )}
            >
              {uyari.faz === "ikon" && alarm && <AlarmIkonu adlar={[...alarmlar.map((d) => d.dugum), ...(ihbarlar.length ? ["İhbar"] : [])]} buyut={uyari.buyut} />}
              <h1 className="baslik shrink-0 text-xl tracking-[-0.01em]">{sayfa.ad}</h1>
              <span className="hidden h-5 border-l md:block" aria-hidden />
              {alarm ? (
                <span className="etiket-mono hidden items-center gap-1.5 whitespace-nowrap text-metin-orta uppercase lg:inline-flex">
                  {ihbarlar.length ? "Yangın ihbarı oluşturuldu" : kameraAc ? `${alarmlar.length} düğüm algıladı, kamera kontrol ediyor` : "1 düğüm yangın algıladı"}
                </span>
              ) : (
                <span className="etiket-mono hidden text-foreground uppercase sm:inline">
                  {durum ? `${oz!.cevrimici}/${durum.dugumler.length} düğüm çevrimiçi` : "Bağlanıyor…"}
                </span>
              )}
              <span className="hidden text-[13px] text-muted-foreground lg:inline">· {sayfa.alt}</span>
              <div className="ml-auto flex items-center gap-3">
                {durum?.demo && (
                  <button
                    onClick={uyari.dene}
                    className="hidden min-h-9 rounded-lg border bg-card px-2.5 text-[13px] whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground sm:block"
                  >
                    Alarmı dene
                  </button>
                )}
                <button
                  onClick={siren.degis}
                  aria-pressed={!siren.sessiz}
                  aria-label={siren.sessiz ? "Alarm sesini aç" : "Alarm sesini kapat"}
                  title={siren.sessiz ? "Alarm sesi kapalı" : siren.hazir ? "Alarm sesi açık" : "Ses için sayfaya bir kez tıklayın"}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {siren.sessiz ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
                </button>
                {durum?.demo && (
                  <span
                    className="etiket-mono rounded-full bg-muted px-2.5 py-1 whitespace-nowrap text-muted-foreground uppercase"
                    title="Kart bağlı değil, yapay veri gösteriliyor"
                  >
                    Demo<span className="hidden sm:inline"> verisi</span>
                  </span>
                )}
                <span className="etiket-mono hidden items-center gap-1.5 text-foreground lg:inline-flex">
                  <span className={cn("size-2 rounded-full", bagli ? "bg-duzey-normal" : "bg-duzey-yuksek")} aria-hidden />
                  {bagli ? "Canlı" : "Bağlantı yok"} <Saat fark={canli.saatFarki} />
                </span>
                <button
                  onClick={temaDegis}
                  aria-label={koyu ? "Açık temaya geç" : "Koyu temaya geç"}
                  className="flex size-9 items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
                >
                  {koyu ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </button>
              </div>
            </header>
            <nav className="flex gap-1 overflow-x-auto border-b bg-card px-3 py-2 md:hidden" aria-label="Sayfalar">
              {SAYFALAR.map((s) => (
                <a
                  key={s.yol}
                  href={"#/" + s.yol}
                  aria-current={yol === s.yol ? "page" : undefined}
                  className={cn(
                    "flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium",
                    yol === s.yol ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground",
                  )}
                >
                  <s.ikon className="size-4" aria-hidden />
                  {s.ad}
                </a>
              ))}
            </nav>

            <MotionConfig reducedMotion="user">
              <motion.main
                key={yol}
                id="icerik"
                tabIndex={-1}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                className={yol === "harita" ? "relative w-full flex-1 outline-none" : "mx-auto w-full max-w-[1600px] flex-1 space-y-6 p-4 outline-none md:p-6"}
              >
                <Suspense fallback={null}>
                  {yol === "genel" && <GenelBakis git={git} />}
                  {yol === "harita" && <Harita />}
                  {yol === "dugum" && <DugumSayfasi secili={arg} git={git} />}
                  {yol === "olaylar" && <Olaylar />}
                  {yol === "kalite" && <VeriKalitesi />}
                  {yol === "kamera" && <Kamera />}
                  {yol === "itfaiye" && <Itfaiye />}
                </Suspense>
              </motion.main>
            </MotionConfig>
          </div>
        </div>
        <MotionConfig reducedMotion="user">
          <AlarmEkrani
            faz={uyari.faz}
            alarmlar={alarmlar}
            ihbarlar={ihbarlar}
            deneme={uyari.deneme}
            demo={!!durum?.demo}
            simdi={simdi + canli.saatFarki}
            kucult={uyari.kucult}
          />
        </MotionConfig>
      </TooltipProvider>
    </>
  )
}
