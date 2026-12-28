import { useCallback, useEffect, useRef, useState } from "react"
import type { DugumDurum } from "./veri"

/**
 * Dugumler arasi mesafe, Wi-Fi sinyal gucunden (RSSI) hesaplanir. GPS yoktur.
 * Log-mesafe yol kaybi modeli: d = 10 ^ ((A - RSSI) / (10 * n))
 *   A: 1 metredeki RSSI (dBm), kalibrasyonla bulunur
 *   n: ortamin sonumleme katsayisi (acik alan 2, agaclik/ic mekan ~2.7-3.5)
 */
export const VARSAYILAN_A = -45
export const ORTAM_N = 2.7
const PENCERE = 10 // ortanca alinan son olcum sayisi (2 sn aralikla ~20 sn)
const SAPMA_DB = 4 // tipik RSSI dalgalanmasi; tahmin araligini verir
const ANAHTAR = "mesafe-kalibrasyon"

export interface Mesafe {
  rssi: number
  metre: number
  enAz: number
  enCok: number
  kalibre: boolean
}
export type Mesafeler = Record<string, Mesafe>

export const rssiMetre = (rssi: number, a: number) => 10 ** ((a - rssi) / (10 * ORTAM_N))

function ortanca(l: number[]) {
  const s = [...l].sort((x, y) => x - y)
  const o = s.length >> 1
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2
}

function kayitOku(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(ANAHTAR) ?? "{}") ?? {}
  } catch {
    return {}
  }
}

/** N1 (kok) ile diger dugumler arasindaki tahmini mesafe; olcum geldikce guncellenir. */
export function useMesafeler(dugumler: DugumDurum[]) {
  const ornekler = useRef<Record<string, { son: string; liste: number[] }>>({})
  const [rssiler, setRssiler] = useState<Record<string, number>>({})
  const [kalibrasyon, setKalibrasyon] = useState(kayitOku)

  useEffect(() => {
    let degisti = false
    for (const d of dugumler) {
      const o = (ornekler.current[d.dugum] ??= { son: "", liste: [] })
      const kimlik = `${d.boot}/${d.seq}`
      if (o.son === kimlik) continue
      o.son = kimlik
      if (d.rssi >= 0) continue // 0: komsu bagli degil
      o.liste = [...o.liste, d.rssi].slice(-PENCERE)
      degisti = true
    }
    if (!degisti) return
    const komsular = dugumler.filter((d) => d.dugum !== "N1")
    const kok = ornekler.current.N1?.liste ?? []
    const yeni: Record<string, number> = {}
    for (const d of komsular) {
      const kendi = ornekler.current[d.dugum].liste
      const degerler = kendi.length ? [ortanca(kendi)] : []
      // N1 yalnizca ilk istemcinin gucunu okur; tek komsu varsa ayni hattin oteki yonudur
      if (komsular.length === 1 && kok.length) degerler.push(ortanca(kok))
      if (degerler.length) yeni[d.dugum] = degerler.reduce((a, b) => a + b, 0) / degerler.length
    }
    setRssiler(yeni)
  }, [dugumler])

  const mesafeler: Mesafeler = {}
  for (const [ad, rssi] of Object.entries(rssiler)) {
    const a = kalibrasyon[ad] ?? VARSAYILAN_A
    mesafeler[ad] = {
      rssi,
      metre: rssiMetre(rssi, a),
      enAz: rssiMetre(rssi + SAPMA_DB, a),
      enCok: rssiMetre(rssi - SAPMA_DB, a),
      kalibre: ad in kalibrasyon,
    }
  }

  /** Dugum bilinen bir mesafedeyken A sabitini bulur; metre null ise varsayilana doner. */
  const kalibreEt = useCallback(
    (ad: string, metre: number | null) => {
      const k = { ...kalibrasyon }
      if (metre === null) delete k[ad]
      else if (rssiler[ad] !== undefined && metre > 0) k[ad] = rssiler[ad] + 10 * ORTAM_N * Math.log10(metre)
      localStorage.setItem(ANAHTAR, JSON.stringify(k))
      setKalibrasyon(k)
    },
    [kalibrasyon, rssiler],
  )

  return { mesafeler, kalibreEt }
}

export const metreYaz = (m: number) =>
  m.toLocaleString("tr-TR", { maximumFractionDigits: m < 10 ? 1 : 0, minimumFractionDigits: m < 10 ? 1 : 0 }) + " m"

/* --- haritadaki yer --- */
export const KOK_KONUM: [number, number] = [-6.5, 0.5]
/** Sinyal gucu yon vermez; dugumun yonu temsilidir. */
const YON: Record<string, [number, number]> = { N2: [13, -1.5], N3: [5.5, 6.5], N4: [9.5, -9.5] }
export const haritadaVar = (ad: string) => ad === "N1" || ad in YON

/** Metreyi harita birimine cevirir: logaritmik, 1 m ile 60 m ayni ekrana sigar. */
export const metreBirim = (m: number) => 4 + (13.5 * Math.log(1 + Math.min(m, 60))) / Math.log(61)
export const BILINMEYEN_BIRIM = 13
export const EN_COK_BIRIM = 17.5

export function konumBul(ad: string, birim: number): [number, number] {
  if (ad === "N1") return KOK_KONUM
  const [x, z] = YON[ad] ?? [1, 0]
  const u = Math.hypot(x, z)
  return [KOK_KONUM[0] + (x / u) * birim, KOK_KONUM[1] + (z / u) * birim]
}

/** Hedef birimlere yumusak gecis; hareket azaltma aciksa aninda. */
export function useKonumlar(adlar: string[], mesafeler: Mesafeler) {
  const hedef: Record<string, number> = {}
  for (const ad of adlar) if (ad !== "N1") hedef[ad] = mesafeler[ad] ? metreBirim(mesafeler[ad].metre) : BILINMEYEN_BIRIM
  const imza = JSON.stringify(hedef)
  const [birim, setBirim] = useState(hedef)
  const anlik = useRef(hedef)
  useEffect(() => {
    const son: Record<string, number> = JSON.parse(imza)
    const bas = { ...anlik.current }
    const ilk = performance.now()
    const sure = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900
    let kare = 0
    const adim = (t: number) => {
      const o = sure ? Math.min(1, Math.max(0, (t - ilk) / sure)) : 1
      const y = 1 - (1 - o) ** 3
      const yeni: Record<string, number> = {}
      for (const ad in son) yeni[ad] = (bas[ad] ?? son[ad]) + (son[ad] - (bas[ad] ?? son[ad])) * y
      anlik.current = yeni
      setBirim(yeni)
      if (o < 1) kare = requestAnimationFrame(adim)
    }
    kare = requestAnimationFrame(adim)
    return () => cancelAnimationFrame(kare)
  }, [imza])
  const konumlar: Record<string, [number, number]> = {}
  for (const ad of adlar) if (haritadaVar(ad)) konumlar[ad] = konumBul(ad, birim[ad] ?? BILINMEYEN_BIRIM)
  return konumlar
}
