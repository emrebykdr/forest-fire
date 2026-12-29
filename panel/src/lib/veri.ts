import type { KameraKare } from "./kamera"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"

export type Duzey = "NORMAL" | "DUSUK" | "ORTA" | "YUKSEK"

export interface Olcum {
  id: number
  dugum?: string
  alis: number
  ts_duz: number | null
  boot: number
  seq: number
  T: number | null
  H: number | null
  alev_mv: number | null
  gaz_mv: number | null
  isinma: number
  rssi: number
  gazY: number
  alevY: number
  olcut: number
  duzey: Duzey
  kalite: string
}

export interface DugumDurum extends Olcum {
  dugum: string
  gaz_modul: string
  ts: number
  yas_ms: number
  baglanti: "CEVRIMICI" | "KAYIP"
  saat: boolean
  gun_mesaj: number
  gun_iyi: number
  son_alarm: number | null
  algilama: number | null // son yangin suphesi, sunucu son 2 dakikaya bakar
  son_acilis: number | null
}

export interface Kaynak {
  durum: string
  ayrinti: string
  zaman: number
}

export interface Durum {
  simdi: number
  demo: boolean
  kamera: string
  kaynaklar: Record<string, Kaynak>
  dugumler: DugumDurum[]
  aktif_alarm: number
  cevrimici: number
}

export interface Olay {
  id?: number
  dugum: string | null
  tur: string
  alis: number
  ts?: number
  boot?: number
  kaynak?: string
  ayrinti: Record<string, unknown>
}

export interface KaliteDugum {
  mesaj: number
  iyi: number
  kayip: number
  kayip_oran: number
  yeniden_basladi: number
  bayraklar: Record<string, number>
  bayat: number
  yanlis: number
  gecikme_ms: { medyan: number | null; p95: number | null; en_cok: number | null }
}

export interface Kalite {
  saat: number
  dugumler: Record<string, KaliteDugum>
  gruplar: { bayat: string[]; yanlis: string[]; bilgi: string[] }
}

export async function getir<T>(yol: string): Promise<T> {
  const r = await fetch(yol)
  if (!r.ok) throw new Error(`${yol}: ${r.status}`)
  return r.json()
}

type CanliMesaj =
  | ({ tip: "olcum" } & Olcum & { dugum: string })
  | ({ tip: "olay" } & Olay)
  | ({ tip: "kaynak"; ad: string } & Kaynak)
  | ({ tip: "kamera" } & KameraKare)
  | { tip: "bildirim" }

type Dinleyici = (m: CanliMesaj) => void

export interface Canli {
  durum: Durum | null
  bagli: boolean
  sonOlaylar: Olay[]
  dinle: (f: Dinleyici) => () => void
  saatFarki: number // sunucu - tarayici (ms)
}

export const CanliBaglam = createContext<Canli | null>(null)

export function useCanli() {
  const c = useContext(CanliBaglam)
  if (!c) throw new Error("CanliBaglam yok")
  return c
}

/** Durumu 5 sn'de bir yeniler, WebSocket'ten gelen olcum/olaylari dinleyicilere dagitir. */
export function useCanliKaynak(): Canli {
  const [durum, setDurum] = useState<Durum | null>(null)
  const [bagli, setBagli] = useState(false)
  const [sonOlaylar, setSonOlaylar] = useState<Olay[]>([])
  const [saatFarki, setSaatFarki] = useState(0)
  const dinleyiciler = useRef(new Set<Dinleyici>())

  useEffect(() => {
    let iptal = false
    const yenile = () =>
      getir<Durum>("/api/durum")
        .then((d) => {
          if (iptal) return
          setDurum(d)
          setSaatFarki(d.simdi - Date.now())
        })
        .catch(() => {})
    yenile()
    getir<Olay[]>("/api/olaylar?limit=40").then((o) => !iptal && setSonOlaylar(o)).catch(() => {})
    const z = setInterval(yenile, 5000)

    let ws: WebSocket | null = null
    let yenidenDene: ReturnType<typeof setTimeout>
    const baglan = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws"
      ws = new WebSocket(`${proto}://${location.host}/ws`)
      ws.onopen = () => setBagli(true)
      ws.onclose = () => {
        setBagli(false)
        if (!iptal) yenidenDene = setTimeout(baglan, 2000)
      }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data) as CanliMesaj
        if (m.tip === "olay") setSonOlaylar((o) => [m, ...o].slice(0, 40))
        if (m.tip === "olcum" || m.tip === "olay") {
          setDurum((d) => (d ? olcumuIsle(d, m) : d))
        }
        dinleyiciler.current.forEach((f) => f(m))
      }
    }
    baglan()
    return () => {
      iptal = true
      clearInterval(z)
      clearTimeout(yenidenDene)
      ws?.close()
    }
  }, [])

  const dinle = useCallback((f: Dinleyici) => {
    dinleyiciler.current.add(f)
    return () => {
      dinleyiciler.current.delete(f)
    }
  }, [])

  return useMemo(() => ({ durum, bagli, sonOlaylar, saatFarki, dinle }), [durum, bagli, sonOlaylar, saatFarki, dinle])
}

function olcumuIsle(d: Durum, m: CanliMesaj): Durum {
  if (m.tip !== "olcum") return d
  const dugumler = d.dugumler.map((x) =>
    x.dugum === m.dugum ? { ...x, ...m, saat: !!m.ts_duz, algilama: m.duzey !== "NORMAL" ? m.alis : x.algilama } : x,
  )
  return { ...d, dugumler }
}

/** Son olcumun yasi ve baglanti durumu tarayicida, her saniye yeniden hesaplanir. */
export const KAYIP_MS = 15_000
export function yasHesapla(d: DugumDurum, saatFarki: number, simdi = Date.now()) {
  const yas = Math.max(0, simdi + saatFarki - d.alis)
  return { yas, cevrimici: yas < KAYIP_MS }
}

const ALGILAMA_MS = 120_000 // sunucudaki kamera_api.ALGILAMA_MS ile ayni

/** Son 2 dakikada yangin suphesi bildiren dugumler. Biri uyari, ikisi kamera ekrani demektir. */
export function algilayanlar(d: Durum | null, saatFarki: number, simdi: number) {
  return (d?.dugumler ?? []).filter((x) => x.algilama && simdi + saatFarki - x.algilama < ALGILAMA_MS)
}

export function useSimdi(aralik = 1000) {
  const [t, setT] = useState(Date.now())
  useEffect(() => {
    const z = setInterval(() => setT(Date.now()), aralik)
    return () => clearInterval(z)
  }, [aralik])
  return t
}

export function sistemOzeti(d: Durum, saatFarki: number, simdi = Date.now()) {
  const canli = d.dugumler.filter((x) => yasHesapla(x, saatFarki, simdi).cevrimici)
  return {
    cevrimici: canli.length,
    alarm: canli.filter((x) => x.duzey === "ORTA" || x.duzey === "YUKSEK").length,
  }
}
