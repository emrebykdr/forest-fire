import { addProtocol } from "maplibre-gl"
import { DEM } from "./stil"

/** Terrarium karolarindan gercek yukselti: rakim, egim, profil ve egim katmani. */
interface Karo { p: Uint8ClampedArray; n: number }
const bellek = new Map<string, Promise<Karo>>()

function karo(z: number, x: number, y: number, sinyal?: AbortSignal): Promise<Karo> {
  const k = `${z}/${x}/${y}`
  const v = bellek.get(k)
  if (v) return v
  const s = (async () => {
    const c = await fetch(DEM.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)), { signal: sinyal })
    if (!c.ok) throw new Error("yükselti " + c.status)
    const im = await createImageBitmap(await c.blob(), { colorSpaceConversion: "none" })
    const cv = document.createElement("canvas")
    cv.width = cv.height = im.width
    const g = cv.getContext("2d", { willReadFrequently: true })!
    g.drawImage(im, 0, 0)
    return { p: g.getImageData(0, 0, im.width, im.width).data, n: im.width }
  })()
  bellek.set(k, s)
  s.catch(() => bellek.delete(k))
  if (bellek.size > 80) bellek.delete(bellek.keys().next().value!)
  return s
}
const oku = (k: Karo, i: number, j: number) => {
  const q = (Math.min(k.n - 1, Math.max(0, j)) * k.n + Math.min(k.n - 1, Math.max(0, i))) * 4
  return k.p[q] * 256 + k.p[q + 1] + k.p[q + 2] / 256 - 32768
}
const metrePiksel = (z: number, lat: number, n: number) => (40075016.7 * Math.cos((lat * Math.PI) / 180)) / 2 ** z / n

function yer(lon: number, lat: number, z: number): [number, number] {
  const r = (lat * Math.PI) / 180
  return [((lon + 180) / 360) * 2 ** z, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z]
}

export async function rakim(lon: number, lat: number, z = 12): Promise<number> {
  const [x, y] = yer(lon, lat, z)
  const k = await karo(z, Math.floor(x), Math.floor(y))
  const fx = (x % 1) * k.n - 0.5, fy = (y % 1) * k.n - 0.5
  const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j
  return (oku(k, i, j) * (1 - a) + oku(k, i + 1, j) * a) * (1 - b) + (oku(k, i, j + 1) * (1 - a) + oku(k, i + 1, j + 1) * a) * b
}

/** 60 m'lik aralikla merkezi fark: yaklasik arazi egimi (yuzde ve derece). */
export async function arazi(lon: number, lat: number) {
  const m = 60, dl = m / 111320, dn = m / (111320 * Math.cos((lat * Math.PI) / 180))
  const [h, d, b, k, g] = await Promise.all([rakim(lon, lat), rakim(lon + dn, lat), rakim(lon - dn, lat), rakim(lon, lat + dl), rakim(lon, lat - dl)])
  const e = Math.hypot((d - b) / (2 * m), (k - g) / (2 * m))
  return { rakim: h, egim: (Math.atan(e) * 180) / Math.PI, yuzde: e * 100 }
}

export interface Profil { mesafe: number[]; yukseklik: number[]; cikis: number; inis: number; enAz: number; enCok: number }
export async function profil(cizgi: [number, number][], toplam: number, adet = 90): Promise<Profil> {
  const l = [0]
  for (let i = 1; i < cizgi.length; i++) {
    const c = Math.cos((cizgi[i][1] * Math.PI) / 180)
    l.push(l[i - 1] + Math.hypot((cizgi[i][0] - cizgi[i - 1][0]) * c, cizgi[i][1] - cizgi[i - 1][1]))
  }
  const son = l[l.length - 1] || 1
  let k = 0
  const nokta = Array.from({ length: adet }, (_, i) => {
    const h = (son * i) / (adet - 1)
    while (k < l.length - 2 && l[k + 1] < h) k++
    const t = l[k + 1] > l[k] ? (h - l[k]) / (l[k + 1] - l[k]) : 0
    return [cizgi[k][0] + (cizgi[k + 1][0] - cizgi[k][0]) * t, cizgi[k][1] + (cizgi[k + 1][1] - cizgi[k][1]) * t]
  })
  const ham = await Promise.all(nokta.map(([x, y]) => rakim(x, y, 11)))
  const y = ham.map((_, i) => (ham[Math.max(0, i - 1)] + ham[i] + ham[Math.min(adet - 1, i + 1)]) / 3)
  let cikis = 0, inis = 0
  for (let i = 1; i < y.length; i++) y[i] > y[i - 1] ? (cikis += y[i] - y[i - 1]) : (inis += y[i - 1] - y[i])
  return { mesafe: y.map((_, i) => (toplam * i) / (adet - 1)), yukseklik: y, cikis, inis, enAz: Math.min(...y), enCok: Math.max(...y) }
}

/** Egim siniflari (derece): 10 alti saydam, 10-20 sari, 20-30 turuncu, 30 ustu mor. */
export const EGIM_SINIF: [number, string, string][] = [[10, "#f2cf4a", "10–20°"], [20, "#e98a2e", "20–30°"], [30, "#7b3fa0", "30° üstü"]]
let kuruldu = false
export function egimProtokolu() {
  if (kuruldu) return
  kuruldu = true
  const renk = EGIM_SINIF.map(([d, r]) => [Math.tan((d * Math.PI) / 180), ...[1, 3, 5].map((q) => parseInt(r.slice(q, q + 2), 16))])
  addProtocol("egim", async (istek, iptal) => {
    const [z, x, y] = istek.url.slice(7).split("/").map(Number)
    const k = await karo(z, x, y, iptal.signal)
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))) * 180) / Math.PI
    const m = metrePiksel(z, lat, k.n)
    const cv = document.createElement("canvas")
    cv.width = cv.height = k.n
    const g = cv.getContext("2d")!
    const im = g.createImageData(k.n, k.n)
    for (let j = 0; j < k.n; j++)
      for (let i = 0; i < k.n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(k.n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(k.n - 1, j + 1)
        const e = Math.hypot((oku(k, i1, j) - oku(k, i0, j)) / ((i1 - i0) * m), (oku(k, i, j1) - oku(k, i, j0)) / ((j1 - j0) * m))
        const r = e >= renk[2][0] ? renk[2] : e >= renk[1][0] ? renk[1] : e >= renk[0][0] ? renk[0] : null
        if (r) im.data.set([r[1], r[2], r[3], 255], (j * k.n + i) * 4)
      }
    g.putImageData(im, 0, 0)
    return { data: await createImageBitmap(cv) }
  })
}
