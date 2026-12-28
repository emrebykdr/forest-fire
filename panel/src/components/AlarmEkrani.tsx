import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Flame, Minimize2 } from "lucide-react"
import type { DugumDurum } from "@/lib/veri"
import type { Bildirim } from "@/lib/kamera"
import { DUZEY_AD, once, sayi } from "@/lib/bicim"

const SES_SN = 5 // siren ve yanip sonme
const GORUNTU_SN = 4 // ses bittikten sonra ekranda kalma
const ARA_MS = 10_000 // bu sureden kisa kesintiler yeni alarm sayilmaz

export type AlarmFazi = "yok" | "sesli" | "sessiz" | "ikon"

/** Yeni alarmda: sesli buyuk uyari -> sessiz buyuk uyari -> kucuk ikon. */
export function useAlarmFazi(adlar: string[], cal: (sn: number) => void, durdur: () => void) {
  const [faz, setFaz] = useState<AlarmFazi>("yok")
  const [deneme, setDeneme] = useState(false)
  const gorulen = useRef<Record<string, number>>({})
  const sayac = useRef<ReturnType<typeof setTimeout>[]>([])
  const imza = adlar.join(",")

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
        setFaz("ikon")
        setDeneme(false)
      }, (SES_SN + GORUNTU_SN) * 1000),
    ]
  }, [cal, temizle])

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
            className="relative w-full max-w-xl rounded-2xl border border-white/25 bg-[#8f1414]/65 px-8 py-9 text-center text-white shadow-2xl backdrop-blur-md"
          >
            <Flame className={"mx-auto size-20" + (faz === "sesli" ? " alarm-nabiz" : "")} strokeWidth={1.5} aria-hidden />
            <h2 className={"baslik mt-3 text-4xl md:text-6xl" + (faz === "sesli" ? " alarm-nabiz" : "")}>Yangın alarmı</h2>
            {ihbarlar.length > 0 && (
              <div className="mt-5">
                <div className="text-2xl font-semibold">Kamera yangın tespit etti</div>
                {!!ihbarlar[0].foto && <img src={`/api/bildirim/${ihbarlar[0].id}/foto`} alt="Yangın tespit edilen görüntü" className="mx-auto mt-3 max-h-52 rounded-lg" />}
                <a href="#/itfaiye" className="mt-3 inline-block underline underline-offset-4">İtfaiye ekranında ihbar açıldı (simülasyon)</a>
              </div>
            )}
            {deneme && !alarmlar.length && !ihbarlar.length ? (
              <p className="mt-4 text-xl">Bu bir denemedir, gerçek alarm yok.</p>
            ) : (
              alarmlar.map((d) => (
                <div key={d.dugum} className="mt-5">
                  <div className="text-2xl font-semibold">
                    {d.dugum} kutusu · {DUZEY_AD[d.duzey]} düzey
                  </div>
                  <div className="olcu mt-2 flex justify-center gap-8 text-2xl md:text-3xl">
                    <span>{sayi(d.T, 1)} °C</span>
                    <span>Gaz {sayi(d.gaz_mv)} mV</span>
                  </div>
                  {faz === "sessiz" && d.son_alarm && <div className="mt-2 text-base text-white/85">{once(simdi - d.son_alarm)}</div>}
                </div>
              ))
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
