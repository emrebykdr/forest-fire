import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Flame, Minimize2 } from "lucide-react"
import type { DugumDurum } from "@/lib/veri"
import { useKamera, type Bildirim } from "@/lib/kamera"
import { KameraSkor } from "@/components/KameraSkor"
import { cn } from "@/lib/utils"
import { DUZEY_AD, once, sayi } from "@/lib/bicim"

const SES_SN = 5 // siren ve yanip sonme
const GORUNTU_SN = 4 // ses bittikten sonra ekranda kalma
const ARA_MS = 10_000 // bu sureden kisa kesintiler yeni alarm sayilmaz

export type AlarmFazi = "yok" | "sesli" | "sessiz" | "ikon"

/** Yeni alarmda: sesli buyuk uyari -> sessiz buyuk uyari -> kucuk ikon. kalici: kullanici kapatana kadar buyuk kalir. */
export function useAlarmFazi(adlar: string[], kalici: boolean, cal: (sn: number) => void, durdur: () => void) {
  const [faz, setFaz] = useState<AlarmFazi>("yok")
  const [deneme, setDeneme] = useState(false)
  const gorulen = useRef<Record<string, number>>({})
  const sayac = useRef<ReturnType<typeof setTimeout>[]>([])
  const imza = adlar.join(",")
  const kaliciRef = useRef(kalici)

  const temizle = useCallback(() => {
    sayac.current.forEach(clearTimeout)
    sayac.current = []
  }, [])
  const baslat = useCallback(() => {
    temizle()
    setFaz("sesli")
    cal(SES_SN)
    sayac.current = [
      setTimeout(() => setFaz("sessiz"), SES_SN * 1000),
      setTimeout(() => {
        if (!kaliciRef.current) setFaz("ikon")
        setDeneme(false)
      }, (SES_SN + GORUNTU_SN) * 1000),
    ]
  }, [cal, temizle])

  useEffect(() => {
    kaliciRef.current = kalici
    if (!kalici) setFaz((f) => (f === "sessiz" ? "ikon" : f))
  }, [kalici])
  useEffect(() => {
    const simdi = Date.now()
    const liste = imza ? imza.split(",") : []
    if (liste.some((ad) => simdi - (gorulen.current[ad] ?? 0) > ARA_MS)) baslat()
    const isaretle = () => liste.forEach((ad) => (gorulen.current[ad] = Date.now()))
    isaretle()
    if (!liste.length) return
    const z = setInterval(isaretle, 1000)
    return () => clearInterval(z)
  }, [imza, baslat])
  useEffect(() => temizle, [temizle])

  const kucult = useCallback(() => {
    temizle()
    durdur()
    setFaz("ikon")
    setDeneme(false)
  }, [temizle, durdur])
  const buyut = useCallback(() => {
    temizle()
    setFaz("sessiz")
  }, [temizle])
  const dene = useCallback(() => {
    setDeneme(true)
    baslat()
  }, [baslat])
  return { faz: imza || deneme ? faz : ("yok" as AlarmFazi), deneme, kucult, buyut, dene }
}

function CanliGoruntu() {
  const k = useKamera()
  return (
    <div className="mt-5 text-left">
      <div className="relative flex aspect-[4/3] max-h-[42svh] w-full items-center justify-center overflow-hidden rounded-lg bg-black/60">
        {k.foto && <img src={k.foto} alt="ESP32-CAM canlı görüntü" className={cn("h-full w-full object-contain", !k.canli && "opacity-40")} />}
        {!k.canli && !k.yukleniyor && <span className="absolute px-4 text-center text-lg font-semibold">Kameradan görüntü gelmiyor</span>}
      </div>
      {k.canli && k.son && (
        <div className="mt-3 space-y-3">
          <p className="font-medium">{k.son.durum !== 0 ? `Kamera hatası ${k.son.durum}` : k.son.dogrulandi ? "Kamera yangın tespit etti" : "Kamera şu an yangın görmüyor"}</p>
          <KameraSkor k={k.son} />
        </div>
      )}
    </div>
  )
}

export function AlarmEkrani({
  faz,
  alarmlar,
  ihbarlar,
  deneme,
  demo,
  simdi,
  kucult,
}: {
  faz: AlarmFazi
  alarmlar: DugumDurum[]
  ihbarlar: Bildirim[]
  deneme: boolean
  demo: boolean
  simdi: number
  kucult: () => void
}) {
  const acik = faz === "sesli" || faz === "sessiz"
  const kameraAc = alarmlar.length >= 2
  const uyari = !kameraAc && !ihbarlar.length && !deneme
  useEffect(() => {
    if (!acik) return
    const f = (e: KeyboardEvent) => e.key === "Escape" && kucult()
    addEventListener("keydown", f)
    return () => removeEventListener("keydown", f)
  }, [acik, kucult])
  return (
    <AnimatePresence>
      {acik && (
        <motion.div
          key="alarm"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.55 } }}
          onClick={kucult}
        >
          <div aria-hidden className={"alarm-kenar absolute inset-0" + (faz === "sesli" ? " alarm-nabiz" : "")} />
          <motion.div
            role="alert"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, x: 0, y: 0 }}
            // sol ustteki ikona dogru kuculur
            exit={{ scale: 0.06, opacity: 0.2, x: "calc(-50vw + 270px)", y: "calc(-50vh + 32px)" }}
            transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "relative max-h-full w-full max-w-xl overflow-y-auto rounded-2xl border border-white/25 px-5 py-6 text-center text-white shadow-2xl backdrop-blur-md sm:px-8",
              uyari ? "bg-[#7a4306]/80" : "bg-[#8f1414]/75",
            )}
          >
            <Flame className={cn("mx-auto", kameraAc ? "size-10" : "size-20", faz === "sesli" && "alarm-nabiz")} strokeWidth={1.5} aria-hidden />
            <h2 className={cn("baslik mt-3", kameraAc ? "text-3xl md:text-4xl" : "text-4xl md:text-6xl", faz === "sesli" && "alarm-nabiz")}>
              {uyari ? "Yangın uyarısı" : "Yangın alarmı"}
            </h2>
            {uyari && <p className="mt-3 text-lg">Bir düğüm yangın algıladı. İkinci düğüm de algılarsa kamera açılır.</p>}
            {ihbarlar.length > 0 && (
              <div className="mt-5">
                <div className="text-2xl font-semibold">Yangın ihbarı oluşturuldu</div>
                {!kameraAc && !!ihbarlar[0].foto && <img src={`/api/bildirim/${ihbarlar[0].id}/foto`} alt="Yangın tespit edilen görüntü" className="mx-auto mt-3 max-h-52 rounded-lg" />}
                <a href="#/itfaiye" onClick={kucult} className="mt-2 inline-block py-1 underline underline-offset-4">İhbarı itfaiye ekranında aç (simülasyon)</a>
              </div>
            )}
            {kameraAc && <CanliGoruntu />}
            {deneme && !alarmlar.length && !ihbarlar.length ? (
              <p className="mt-4 text-xl">Bu bir denemedir, gerçek alarm yok.</p>
            ) : (
              <div className={kameraAc ? "mt-4 grid grid-cols-2 gap-3" : "mt-5 space-y-5"}>
              {alarmlar.map((d) => (
                <div key={d.dugum}>
                  <div className={cn("font-semibold", kameraAc ? "text-base" : "text-2xl")}>
                    {d.dugum} kutusu{d.duzey !== "NORMAL" && ` · ${DUZEY_AD[d.duzey]} düzey`}
                  </div>
                  <div className={"olcu mt-1 flex flex-wrap justify-center gap-x-5 " + (kameraAc ? "text-base" : "text-2xl md:text-3xl")}>
                    <span>{sayi(d.T, 1)} °C</span>
                    <span>Gaz {sayi(d.gaz_mv)} mV</span>
                  </div>
                  {faz === "sessiz" && !kameraAc && d.algilama && <div className="mt-2 text-base text-white/85">{once(Math.max(0, simdi - d.algilama))}</div>}
                </div>
              ))}
              </div>
            )}
            {demo && <div className="mt-4 text-sm text-white/80">Demo verisi</div>}
            <button
              onClick={kucult}
              className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/40 px-4 text-sm font-medium hover:bg-white/15"
            >
              <Minimize2 className="size-4" aria-hidden />
              Küçült
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Buyuk uyari kapandiktan sonra sol ustte kalan isaret; tiklayinca yeniden buyur. */
export function AlarmIkonu({ adlar, buyut }: { adlar: string[]; buyut: () => void }) {
  return (
    <motion.button
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ delay: 0.35, duration: 0.25 }}
      onClick={buyut}
      aria-label={`Etkin yangın alarmı: ${adlar.join(", ")}. Büyüt`}
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#c42626] px-2.5 text-sm font-semibold text-white hover:bg-[#a81f1f]"
    >
      <Flame className="alarm-nabiz size-5" aria-hidden />
      {adlar.join(", ")}
    </motion.button>
  )
}
