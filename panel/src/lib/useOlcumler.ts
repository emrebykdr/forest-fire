import { useEffect, useState } from "react"
import { getir, useCanli, type Olcum } from "./veri"
import type { Bolge } from "@/components/Grafik"

/** Bir dugumun son `dakika` dakikalik olcumleri: once API'den, sonra canli eklenerek. */
export function useOlcumler(dugum: string | null, dakika: number) {
  const { dinle } = useCanli()
  const [olcumler, setOlcumler] = useState<Olcum[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)

  useEffect(() => {
    if (!dugum) return
    let iptal = false
    setYukleniyor(true)
    getir<Olcum[]>(`/api/olcum?dugum=${dugum}&dakika=${dakika}`)
      .then((o) => !iptal && setOlcumler(o))
      .finally(() => !iptal && setYukleniyor(false))
    const birak = dinle((m) => {
      if (m.tip !== "olcum" || m.dugum !== dugum) return
      setOlcumler((o) => {
        const alt = Date.now() - dakika * 60_000
        return [...o.filter((x) => x.alis > alt), m]
      })
    })
    return () => {
      iptal = true
      birak()
    }
  }, [dugum, dakika, dinle])

  return { olcumler, yukleniyor }
}

export const zaman = (o: Olcum) => o.ts_duz ?? o.alis

/** Duzeyin NORMAL olmadigi araliklar (grafikte golgelenir). */
export function duzeyBolgeleri(olcumler: Olcum[]): Bolge[] {
  const out: Bolge[] = []
  let bas: number | null = null
  let renk = ""
  for (const o of olcumler) {
    const t = zaman(o)
    const r = o.duzey === "NORMAL" ? "" : `var(--duzey-${o.duzey.toLowerCase()})`
    if (r !== renk) {
      if (bas !== null && renk) out.push({ bas, bit: t, renk })
      bas = t
      renk = r
    }
  }
  if (bas !== null && renk && olcumler.length) out.push({ bas, bit: zaman(olcumler[olcumler.length - 1]), renk })
  return out
}
