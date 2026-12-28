import type { Map as Harita } from "maplibre-gl"
import type { RuzgarNoktasi } from "./servis"

/** Model ruzgarini harita ustunde akan parcaciklarla cizer. Hareket azaltma aciksa sabit oklar cizilir. */
export function ruzgarBaslat(m: Harita, cv: HTMLCanvasElement, nk: RuzgarNoktasi[], koyu: boolean): () => void {
  const g = cv.getContext("2d")!
  const oran = Math.min(devicePixelRatio || 1, 2)
  const renk = koyu ? "190,225,255" : "24,74,120"
  let w = 0, h = 0, kare = 0, calis = true
  const alan = (lon: number, lat: number): [number, number] => {
    let u = 0, v = 0, t = 0
    for (const n of nk) {
      const k = 1 / ((n.lon - lon) ** 2 + (n.lat - lat) ** 2 + 1e-5)
      u += n.u * k; v += n.v * k; t += k
    }
    return [u / t, v / t]
  }
  // ekran izgarasi: her karede yuzlerce ters donusum yapmamak icin
  const AR = 90
  let iz: [number, number][] = [], sut = 1
  const kur = () => {
    const k = m.getContainer()
    w = k.clientWidth; h = k.clientHeight
    cv.width = w * oran; cv.height = h * oran
    g.setTransform(oran, 0, 0, oran, 0, 0)
    sut = Math.ceil(w / AR) + 1
    iz = []
    const aci = (m.getBearing() * Math.PI) / 180, egik = Math.cos((m.getPitch() * Math.PI) / 180)
    for (let y = 0; y <= h + AR; y += AR)
      for (let x = 0; x < sut * AR; x += AR) {
        const c = m.unproject([Math.min(x, w), Math.min(y, h)])
        const [u, v] = alan(c.lng, c.lat)
        iz.push([u * Math.cos(aci) - v * Math.sin(aci), (-u * Math.sin(aci) - v * Math.cos(aci)) * egik])
      }
  }
  const hiz = (x: number, y: number): [number, number] => {
    const i = Math.min(sut - 2, Math.max(0, Math.floor(x / AR))), j = Math.max(0, Math.floor(y / AR)), a = Math.min(1, x / AR - i), b = Math.min(1, y / AR - j)
    const o = (p: number, q: number) => iz[Math.min(iz.length - 1, (j + q) * sut + i + p)]
    const f = (e: 0 | 1) => (o(0, 0)[e] * (1 - a) + o(1, 0)[e] * a) * (1 - b) + (o(0, 1)[e] * (1 - a) + o(1, 1)[e] * a) * b
    return [f(0), f(1)]
  }
  const sabit = matchMedia("(prefers-reduced-motion: reduce)").matches
  const oklar = () => {
    g.clearRect(0, 0, w, h); g.strokeStyle = `rgba(${renk},.8)`; g.lineWidth = 2
    for (let y = AR / 2; y < h; y += AR)
      for (let x = AR / 2; x < w; x += AR) {
        const [u, v] = hiz(x, y), t = Math.atan2(v, u)
        g.save(); g.translate(x, y); g.rotate(t); g.beginPath(); g.moveTo(-11, 0); g.lineTo(11, 0); g.moveTo(5, -5); g.lineTo(11, 0); g.lineTo(5, 5); g.stroke(); g.restore()
      }
  }
  let p: { x: number; y: number; o: number; s: number; iz: [number, number][] }[] = []
  const yeni = () => ({ x: Math.random() * w, y: Math.random() * h, o: 0, s: 50 + Math.random() * 90, iz: [] as [number, number][] })
  const sifirla = () => { kur(); p = Array.from({ length: Math.min(260, Math.round((w * h) / 4200)) }, () => ({ ...yeni(), o: Math.random() * 60 })); if (sabit) oklar() }
  const adim = () => {
    if (!calis) return
    g.clearRect(0, 0, w, h); g.lineCap = "round"; g.lineWidth = 1.6
    for (let i = 0; i < p.length; i++) {
      const q = p[i], [u, v] = hiz(q.x, q.y)
      q.iz.push([q.x, q.y]); if (q.iz.length > 14) q.iz.shift()
      q.x += u * 0.3; q.y += v * 0.3; q.o++
      if (q.o > q.s || q.x < -10 || q.y < -10 || q.x > w + 10 || q.y > h + 10) { p[i] = yeni(); continue }
      const sol = Math.min(1, q.o / 15, (q.s - q.o) / 15)
      g.strokeStyle = `rgba(${renk},${0.62 * sol})`
      g.beginPath(); q.iz.forEach(([a, b], n) => (n ? g.lineTo(a, b) : g.moveTo(a, b))); g.lineTo(q.x, q.y); g.stroke()
    }
    kare = requestAnimationFrame(adim)
  }
  const gizle = () => { cancelAnimationFrame(kare); g.clearRect(0, 0, w, h) }
  const goster = () => { cancelAnimationFrame(kare); sifirla(); if (!sabit) kare = requestAnimationFrame(adim) }
  m.on("movestart", gizle); m.on("moveend", goster); m.on("resize", goster)
  goster()
  return () => { calis = false; m.off("movestart", gizle); m.off("moveend", goster); m.off("resize", goster); gizle() }
}
