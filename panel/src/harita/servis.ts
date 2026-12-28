import type { Birim } from "./birimler"

/** Dis servisler: Open-Meteo (hava), OSRM (yol agi), Overpass (OpenStreetMap kayitlari).
 *  Son basarili yanit zamaniyla saklanir; internet yoksa o gosterilir. */
export interface Zamanli<T> { veri: T; zaman: number; eski: boolean }

async function json<T>(url: string, ek?: RequestInit): Promise<T> {
  const c = await fetch(url, { ...ek, signal: AbortSignal.timeout(25_000) })
  if (!c.ok) throw new Error(String(c.status))
  return c.json()
}
const ONEK = "harita:"
function sakli<T>(k: string): { zaman: number; veri: T } | null {
  try { return JSON.parse(localStorage.getItem(ONEK + k) ?? "null") } catch { return null }
}
function sakla(k: string, veri: unknown) {
  const yaz = () => localStorage.setItem(ONEK + k, JSON.stringify({ zaman: Date.now(), veri }))
  try { yaz() } catch {
    // yer dolduysa yalnizca haritanin kendi kayitlari silinir
    for (const a of Object.keys(localStorage)) if (a.startsWith(ONEK)) localStorage.removeItem(a)
    try { yaz() } catch { /* saklanamadi, sorun degil */ }
  }
}
/** Hata alan adrese ard arda istek gitmez (ucretsiz servislerin kullanim siniri var). */
const bekle = new Map<string, number>()
async function onbellekli<T>(k: string, omur: number, al: () => Promise<T>, servis: string, ceza = 60_000): Promise<Zamanli<T>> {
  const s = sakli<T>(k)
  if (s && Date.now() - s.zaman < omur) return { ...s, eski: false }
  if ((bekle.get(servis) ?? 0) > Date.now()) {
    if (s) return { ...s, eski: true }
    throw new Error("servis dinleniyor")
  }
  try {
    const veri = await al()
    sakla(k, veri)
    return { veri, zaman: Date.now(), eski: false }
  } catch (e) {
    bekle.set(servis, Date.now() + ceza)
    if (s) return { ...s, eski: true }
    throw e
  }
}

/* --- hava --- */
export interface Hava {
  sicaklik: number; nem: number; yagis: number; hiz: number; yon: number; hamle: number
  modelZamani: number
  saatlik: { t: number; hiz: number; yon: number }[]
}
interface OM {
  current: { time: number; temperature_2m: number; relative_humidity_2m: number; precipitation: number; wind_speed_10m: number; wind_direction_10m: number; wind_gusts_10m: number }
  hourly: { time: number[]; wind_speed_10m: number[]; wind_direction_10m: number[] }
}
const OM_URL = "https://api.open-meteo.com/v1/forecast"
export const havaAl = (lon: number, lat: number) => {
  const la = lat.toFixed(2), lo = lon.toFixed(2)
  return onbellekli<Hava>(`hava/${la}/${lo}`, 10 * 60_000, async () => {
    const d = await json<OM>(`${OM_URL}?latitude=${la}&longitude=${lo}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=wind_speed_10m,wind_direction_10m&forecast_hours=7&wind_speed_unit=ms&timeformat=unixtime`)
    const c = d.current
    return {
      sicaklik: c.temperature_2m, nem: c.relative_humidity_2m, yagis: c.precipitation, hiz: c.wind_speed_10m, yon: c.wind_direction_10m, hamle: c.wind_gusts_10m,
      modelZamani: c.time * 1000,
      saatlik: d.hourly.time.map((t, i) => ({ t: t * 1000, hiz: d.hourly.wind_speed_10m[i], yon: d.hourly.wind_direction_10m[i] })),
    }
  }, "hava")
}

/** Yon farki, -180..180 (pozitif: saat yonune, saga). */
export const yonFarki = (a: number, b: number) => ((b - a + 540) % 360) - 180
export interface Sapma { sol: number; sag: number; saatler: { saat: number; fark: number; yon: number; hiz: number }[] }
/** Ruzgarin onumuzdeki 3 saatte simdiki yone gore tahmini sapmasi. */
export function sapmaHesapla(h: Hava, simdi = Date.now()): Sapma {
  const s = h.saatlik.filter((x) => x.t > simdi && x.t <= simdi + 3 * 3_600_000).map((x, i) => ({ saat: i + 1, fark: Math.round(yonFarki(h.yon, x.yon)), yon: x.yon, hiz: x.hiz }))
  return { sol: Math.min(0, ...s.map((x) => x.fark)), sag: Math.max(0, ...s.map((x) => x.fark)), saatler: s }
}
const YONLER = ["kuzey", "kuzeydoğu", "doğu", "güneydoğu", "güney", "güneybatı", "batı", "kuzeybatı"]
export const yonAdi = (d: number) => YONLER[Math.round((((d % 360) + 360) % 360) / 45) % 8]

/** Ruzgar alani: gorunen bolgedeki model noktalari (u doguya, v kuzeye, m/sn). */
export interface RuzgarNoktasi { lon: number; lat: number; u: number; v: number }
export async function ruzgarAlani(b: [number, number, number, number]): Promise<Zamanli<RuzgarNoktasi[]>> {
  const gen = Math.max(b[2] - b[0], b[3] - b[1])
  const adim = [0.1, 0.2, 0.5, 1, 2, 5].find((a) => gen / a <= 3) ?? 10
  const nk: [number, number][] = []
  for (let y = Math.floor(b[1] / adim); y <= Math.ceil(b[3] / adim); y++)
    for (let x = Math.floor(b[0] / adim); x <= Math.ceil(b[2] / adim); x++) nk.push([+(x * adim).toFixed(2), +(y * adim).toFixed(2)])
  const eksik = nk.filter(([x, y]) => { const s = sakli(`ruz/${x}/${y}`); return !s || Date.now() - s.zaman > 20 * 60_000 })
  if (eksik.length && (bekle.get("hava") ?? 0) < Date.now()) {
    try {
      const d = await json<OM | OM[]>(`${OM_URL}?latitude=${eksik.map((n) => n[1]).join(",")}&longitude=${eksik.map((n) => n[0]).join(",")}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timeformat=unixtime`)
      ;(Array.isArray(d) ? d : [d]).forEach((o, i) => {
        const a = (o.current.wind_direction_10m * Math.PI) / 180, h = o.current.wind_speed_10m
        sakla(`ruz/${eksik[i][0]}/${eksik[i][1]}`, { u: -h * Math.sin(a), v: -h * Math.cos(a) })
      })
    } catch { bekle.set("hava", Date.now() + 60_000) }
  }
  const out: RuzgarNoktasi[] = []
  let zaman = Infinity
  for (const [lon, lat] of nk) {
    const s = sakli<{ u: number; v: number }>(`ruz/${lon}/${lat}`)
    if (s && Date.now() - s.zaman < 3 * 3_600_000) { out.push({ lon, lat, ...s.veri }); zaman = Math.min(zaman, s.zaman) }
  }
  if (!out.length) throw new Error("rüzgâr yok")
  return { veri: out, zaman, eski: Date.now() - zaman > 30 * 60_000 }
}

/* --- yol agi --- */
const OSRM = "https://router.project-osrm.org"
export interface Rota { cizgi: [number, number][]; metre: number; saniye: number }
export interface RotaSonucu { rotalar: Rota[]; yolDisi: number }
const p5 = (k: [number, number]) => k.map((v) => v.toFixed(5)).join(",")

export const rotaAl = (a: [number, number], b: [number, number]) =>
  onbellekli<RotaSonucu>(`rota/${p5(a)}/${p5(b)}`, 5 * 60_000, async () => {
    const d = await json<{ code: string; routes: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[]; waypoints: { distance: number }[] }>(
      `${OSRM}/route/v1/driving/${p5(a)};${p5(b)}?alternatives=3&overview=full&geometries=geojson&steps=false`)
    if (d.code !== "Ok") throw new Error(d.code)
    return {
      rotalar: d.routes.map((r) => ({ cizgi: r.geometry.coordinates.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as [number, number]), metre: r.distance, saniye: r.duration })).sort((x, y) => x.saniye - y.saniye),
      yolDisi: d.waypoints[1].distance,
    }
  }, "yol", 15_000)

export interface Ulasim { birim: Birim; saniye: number; metre: number }
const kus = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * Math.cos((b[1] * Math.PI) / 180), a[1] - b[1]) * 111.32
/** Yakindaki istasyonlar, yol agindaki sureye gore sirali. */
export async function ulasimSirala(birimler: Birim[], hedef: [number, number]): Promise<Zamanli<Ulasim[]>> {
  const aday = birimler.filter((b) => b.tur === "itfaiye" && b.konum && kus(b.konum, hedef) < 150)
    .sort((a, b) => kus(a.konum!, hedef) - kus(b.konum!, hedef)).slice(0, 12)
  if (!aday.length) return { veri: [], zaman: Date.now(), eski: false }
  const s = await onbellekli<{ d: (number | null)[]; m: (number | null)[] }>(`tablo/${p5(hedef)}/${aday.map((a) => a.id).join("+")}`, 10 * 60_000, async () => {
    const d = await json<{ code: string; durations: (number | null)[][]; distances: (number | null)[][] }>(
      `${OSRM}/table/v1/driving/${[...aday.map((a) => a.konum!), hedef].map(p5).join(";")}?sources=${aday.map((_, i) => i).join(";")}&destinations=${aday.length}&annotations=duration,distance`)
    if (d.code !== "Ok") throw new Error(d.code)
    return { d: d.durations.map((x) => x[0]), m: d.distances.map((x) => x[0]) }
  }, "yol", 15_000)
  return { ...s, veri: aday.flatMap((birim, i) => (s.veri.d[i] == null ? [] : [{ birim, saniye: s.veri.d[i]!, metre: s.veri.m[i]! }])).sort((a, b) => a.saniye - b.saniye) }
}

/* --- OpenStreetMap kayitlari --- */
interface Oge { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
const SU: Record<string, string> = { fire_hydrant: "Yangın hidrantı", water_tank: "Yangın su deposu", fire_water_pond: "Yangın göleti", suction_point: "Su alma noktası" }
export const BITLIS_KUTU: [number, number, number, number] = [41.5, 37.8, 43.1, 39.0]
export const osmBirimleri = (b: [number, number, number, number]) => {
  const k = [Math.floor(b[0] * 2) / 2, Math.floor(b[1] * 2) / 2, Math.ceil(b[2] * 2) / 2, Math.ceil(b[3] * 2) / 2]
  const kutu = `${k[1]},${k[0]},${k[3]},${k[2]}`
  return onbellekli<Birim[]>(`osm/${kutu}`, 7 * 86_400_000, async () => {
    const q = `[out:json][timeout:25];(nwr["amenity"="fire_station"](${kutu});nwr["emergency"~"^(fire_hydrant|water_tank|fire_water_pond|suction_point)$"](${kutu});nwr["office"]["name"~"Orman (İşletme|Bölge)"](${kutu}););out center tags 600;`
    const d = await json<{ elements: Oge[]; remark?: string }>("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: q }) })
    if (d.remark?.includes("error")) throw new Error(d.remark)
    return d.elements.flatMap((o): Birim[] => {
      const lat = o.lat ?? o.center?.lat, lon = o.lon ?? o.center?.lon, t = o.tags ?? {}
      if (lat == null || lon == null) return []
      const su = SU[t.emergency]
      const tur = su ? "su" : t.amenity === "fire_station" ? "itfaiye" : "ogm"
      return [{
        id: `osm-${o.type}-${o.id}`, tur, konum: [lon, lat], ad: t.name ?? su ?? "İtfaiye istasyonu (adı girilmemiş)",
        adres: [t["addr:street"], t["addr:housenumber"], t["addr:district"], t["addr:city"]].filter(Boolean).join(" ") || undefined,
        telefon: t.phone ?? t["contact:phone"], eposta: t.email ?? t["contact:email"],
        kaynak: "OpenStreetMap", kaynakUrl: `https://www.openstreetmap.org/${o.type}/${o.id}`, dogrulama: "Gönüllü kaydı, sahada doğrulanmadı",
        not: tur === "ogm" ? "İdari ofis. Müdahale aracı ya da ekibi olduğu varsayılmaz." : undefined,
      }]
    })
  }, "osm", 60 * 60_000)
}
