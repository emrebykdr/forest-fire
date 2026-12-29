import { useEffect, useState } from "react"
import { getir, useCanli, useSimdi, type Duzey } from "./veri"

export interface KameraKare {
  durum: number
  ates: number
  duman: number
  skor: number
  dogrulandi: boolean
  zaman: number
  foto_zaman: number
}

export interface IhbarDugumu {
  dugum: string
  neden: string
  duzey: Duzey | null
  zaman: number
  T?: number | null
  H?: number | null
  gaz_mv?: number | null
  alev_mv?: number | null
}

export interface Bildirim {
  id: number
  zaman: number
  deneme: number
  dugum: string // ilk algilayan
  sensor: { dugumler: IhbarDugumu[] }
  kamera: KameraKare
  konum: { lat: number; lon: number } | null
  kime: string[]
  foto: number
  teslim: number | null
}

const SESSIZ_MS = 15_000

/** Sunucudaki son kamera karesi. yukleniyor: ilk cevap daha gelmedi. */
export function useKamera() {
  const { dinle, saatFarki, bagli } = useCanli()
  const simdi = useSimdi()
  const [son, setSon] = useState<KameraKare | null>(null)
  const [yukleniyor, setYukleniyor] = useState(true)
  useEffect(() => {
    let iptal = false
    const birak = dinle((m) => m.tip === "kamera" && setSon(m))
    getir<{ son: KameraKare | null }>("/api/kamera/durum")
      .then((c) => !iptal && setSon((s) => (s && c.son && s.zaman > c.son.zaman ? s : c.son)))
      .catch(() => {})
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
      birak()
    }
  }, [dinle, bagli])
  const yas = son ? Math.max(0, simdi + saatFarki - son.zaman) : 0
  return { son, yukleniyor, yas, canli: !!son && yas < SESSIZ_MS, foto: son?.foto_zaman ? `/api/kamera/foto?z=${son.foto_zaman}` : "" }
}

export function useBildirimler() {
  const { dinle, bagli } = useCanli()
  const [liste, setListe] = useState<Bildirim[] | null>(null)
  useEffect(() => {
    let iptal = false
    const al = () => getir<Bildirim[]>("/api/bildirimler").then((l) => !iptal && setListe(l)).catch(() => {})
    al()
    const birak = dinle((m) => m.tip === "bildirim" && al())
    return () => {
      iptal = true
      birak()
    }
  }, [dinle, bagli])
  return liste
}

const YENI_MS = 120_000

/** Son 2 dakikada acilan, teslim alinmamis gercek ihbarlar: panelde alarm calar. */
export function useYeniIhbarlar(simdi: number) {
  return (useBildirimler() ?? []).filter((b) => !b.deneme && !b.teslim && simdi - b.zaman < YENI_MS)
}
