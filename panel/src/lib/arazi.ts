import { EN_COK_BIRIM, haritadaVar, konumBul } from "./mesafe"

/** Haritadaki temsilî orman: arazi yuksekligi ve agac yerlesimi (deterministik). */
export const KAMERA_KONUM: [number, number] = [4, 8]
export const GEN = 62 // yari genislik (x)
export const DER = 50 // yari derinlik (z)

const gecis = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Ortada yumusak yamaclar, arkada ve yanlarda yukselen sirtlar. */
export function yukseklik(x: number, z: number) {
  const yamac = Math.sin(x * 0.13 + 0.4) * 1.3 + Math.cos(z * 0.17 + 1.1) + Math.sin((x - z) * 0.09) * 0.7
  const arka = gecis(-13, -40, z)
  const yan = gecis(24, 52, Math.abs(x)) * gecis(20, -8, z)
  const sirt = 6.5 + 2.6 * Math.sin(x * 0.17 + 1) + 1.6 * Math.sin(x * 0.39 + z * 0.12) + 0.7 * Math.sin(x * 0.9 - z * 0.5)
  const puruz = 0.12 * Math.sin(x * 1.3 + z * 0.7) + 0.1 * Math.sin(z * 1.7 - x * 0.6)
  return yamac + puruz + Math.max(arka, yan * 0.7) * sirt
}

export function rastgele(tohum: number) {
  let s = tohum
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export interface Agac {
  x: number
  z: number
  s: number
  ton: number
  tur: Tur
  renk: string
}

export type Tur = "cam" | "ladin" | "mese" | "hus"
/** Dogal tonlar; sari, turuncu ve kirmizi bilerek yok: onlar alarm rengi. */
const RENKLER: Record<Tur, string[]> = {
  cam: ["#4f7a4a", "#5b8650", "#456f4c"],
  ladin: ["#3f6b58", "#4d7a69", "#3b6350"],
  mese: ["#6f9a45", "#7fa650", "#5d8a3f", "#8aa85a"],
  hus: ["#93b560", "#a3bf6e", "#86ab5c"],
}

/** Dugumlerin mesafeye gore gezdigi hatlar acik birakilir, agaclar gorusu kapatmaz. */
export function agaclariDik(adlar: string[]): Agac[] {
  const [kx, kz] = konumBul("N1", 0)
  const hatlar = adlar.filter((ad) => ad !== "N1" && haritadaVar(ad)).map((ad) => konumBul(ad, EN_COK_BIRIM + 1))
  const hatta = (x: number, z: number) =>
    Math.hypot(x - kx, z - kz) < 2 ||
    hatlar.some(([ux, uz]) => {
      const [dx, dz] = [ux - kx, uz - kz]
      const t = Math.min(1, Math.max(0, ((x - kx) * dx + (z - kz) * dz) / (dx * dx + dz * dz)))
      return Math.hypot(x - kx - t * dx, z - kz - t * dz) < 1.7
    })
  const r = rastgele(42)
  const out: Agac[] = []
  const ADIM = 1.6
  for (let gz = -DER + 4; gz < 30; gz += ADIM) {
    for (let gx = -GEN + 2; gx < GEN - 2; gx += ADIM) {
      const x = gx + (r() - 0.5) * ADIM * 0.95
      const z = gz + (r() - 0.5) * ADIM * 0.95
      const [a, b, c] = [r(), r(), r()]
      // dogal aciklik: dusuk frekansli yogunluk
      const yogun = 0.86 + 0.22 * Math.sin(x * 0.21 + 2) * Math.cos(z * 0.24)
      if (a > yogun || hatta(x, z) || Math.hypot(x - KAMERA_KONUM[0], z - KAMERA_KONUM[1]) < 1.9) continue
      if (yukseklik(x, z) > 8.6) continue // agac siniri
      // turler kume kume; yukarida cam agirlikli
      const kume = 0.5 + 0.3 * Math.sin(x * 0.33 + 1) * Math.cos(z * 0.29) + (r() - 0.5) * 0.75
      const tur: Tur = yukseklik(x, z) > 5 || kume < 0.33 ? "ladin" : kume < 0.5 ? "cam" : kume < 0.74 ? "mese" : "hus"
      const liste = RENKLER[tur]
      out.push({ x, z, s: 0.75 + b * 0.55, ton: c, tur, renk: liste[Math.floor(r() * liste.length)] })
    }
  }
  return out
}
