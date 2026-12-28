import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { Feature } from "geojson"
import { createRoot } from "react-dom/client"
import { AttributionControl, Map as MapLibre, Marker, ScaleControl, setWorkerUrl, type GeoJSONSource } from "maplibre-gl"
import isciUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
import "maplibre-gl/dist/maplibre-gl.css"
import "@/harita/harita.css"
import { Box, Building2, ChevronDown, ChevronUp, Compass, Droplet, Flame, Layers, LocateFixed, Minus, Plus, Radio, Trees, Truck, X } from "lucide-react"
import { getir, useCanli, useSimdi, yasHesapla, type Olay } from "@/lib/veri"
import { useKoyu } from "@/lib/tema"
import { cn } from "@/lib/utils"
import { Secici } from "@/components/ortak"
import { BIRIMLER, type Birim } from "@/harita/birimler"
import { haritaStili } from "@/harita/stil"
import { EGIM_SINIF, egimProtokolu } from "@/harita/yukselti"
import { ruzgarBaslat } from "@/harita/ruzgarCizim"
import { BITLIS_KUTU, havaAl, osmBirimleri, rotaAl, ruzgarAlani, sapmaHesapla, ulasimSirala, type RuzgarNoktasi, type Ulasim, type Zamanli } from "@/harita/servis"
import { BirimListe, BirimPaneli, DGM, HavaCipi, KutuListe, KutuPaneli, NoktaPaneli, OlayListe, OlayPaneli, RotaBolumu, dogrulanmis, kapali, km, sure, type AktifRota, type Kayit, type Nokta, type Yangin } from "@/harita/Paneller"

setWorkerUrl(isciUrl)
egimProtokolu()

const BASLANGIC = { center: [42.108, 38.401] as Nokta, zoom: 10.5 }
const KATMANLAR = [
  ["olay", "Yangın olayları"], ["kutu", "ESP32 sensör kutuları"], ["itfaiye", "İtfaiye istasyonları"], ["ogm", "Orman idaresi ofisleri"], ["su", "Su kaynağı ve hidrant"],
  ["arac", "Müdahale araçları"], ["rota", "Navigasyon rotası"], ["ruzgar", "Rüzgâr akışı"], ["kabartma", "Kabartmalı arazi"], ["egim", "Eğimli bölgeler"],
] as const
type Katman = (typeof KATMANLAR)[number][0]
const VARSAYILAN: Record<Katman, boolean> = { olay: true, kutu: true, itfaiye: true, ogm: true, su: true, arac: true, rota: true, ruzgar: true, kabartma: true, egim: false }
type Tema = "site" | "acik" | "koyu" | "sistem"
type Secim = { tip: "olay"; id: number } | { tip: "kutu"; ad: string } | { tip: "birim"; id: string } | { tip: "nokta"; n: Nokta } | null
type Liste = "olaylar" | "birimler" | "kutular" | "katmanlar" | null
const BOS = { type: "FeatureCollection" as const, features: [] }

const oku = <T,>(k: string, v: T): T => { try { return { ...v, ...JSON.parse(localStorage.getItem(k) ?? "{}") } } catch { return v } }
const uzak = (a: Nokta, b: Nokta) => Math.hypot((a[0] - b[0]) * Math.cos((b[1] * Math.PI) / 180), a[1] - b[1]) * 111_320
/** Merkezden verilen yone ve metreye giden nokta. */
const git = ([x, y]: Nokta, yon: number, m: number): Nokta => {
  const a = (yon * Math.PI) / 180
  return [x + (m * Math.sin(a)) / (111_320 * Math.cos((y * Math.PI) / 180)), y + (m * Math.cos(a)) / 111_320]
}

const ISARET = {
  itfaiye: { zemin: "bg-[#8f1d1d]", ikon: <Building2 aria-hidden />, sekil: "rounded-lg" },
  ogm: { zemin: "bg-[#2f6b3c]", ikon: <Trees aria-hidden />, sekil: "rounded-lg" },
  su: { zemin: "bg-[#1a6fa8]", ikon: <Droplet aria-hidden />, sekil: "rounded-full" },
}
function Simge({ tur, kucuk }: { tur: keyof typeof ISARET | "kutu"; kucuk?: boolean }) {
  if (tur === "kutu") return <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-[3px] border-primary bg-card text-primary [&_svg]:size-4"><Radio aria-hidden /></span>
  const i = ISARET[tur]
  return <span className={cn("flex shrink-0 items-center justify-center text-white", kucuk ? "size-7 [&_svg]:size-4" : "size-9 [&_svg]:size-5", i.zemin, i.sekil)}>{i.ikon}</span>
}

/** React icerikli harita isareti. */
function useIsaretler(m: MapLibre | null, liste: { id: string; n: Nokta; ad: string; ic: ReactNode; ust?: number; tikla: () => void }[]) {
  const acik = useRef(new Map<string, { mk: Marker; kok: ReturnType<typeof createRoot>; el: HTMLButtonElement; tikla: () => void }>())
  useEffect(() => {
    if (!m) return
    const var_ = acik.current
    const gerek = new Set(liste.map((l) => l.id))
    for (const [k, v] of var_) if (!gerek.has(k)) { v.mk.remove(); queueMicrotask(() => v.kok.unmount()); var_.delete(k) }
    for (const l of liste) {
      let v = var_.get(l.id)
      if (!v) {
        const el = document.createElement("button")
        el.type = "button"
        el.className = "harita-isaret"
        const kok = createRoot(el)
        v = { el, kok, tikla: l.tikla, mk: new Marker({ element: el }).setLngLat(l.n).addTo(m) }
        const bu = v
        el.addEventListener("click", (e) => { e.stopPropagation(); bu.tikla() })
        var_.set(l.id, v)
      }
      v.tikla = l.tikla
      v.el.setAttribute("aria-label", l.ad)
      v.el.title = l.ad
      v.el.style.zIndex = String(l.ust ?? 1)
      v.mk.setLngLat(l.n)
      v.kok.render(l.ic)
    }
  }, [m, liste])
  useEffect(() => {
    const var_ = acik.current
    return () => { for (const v of var_.values()) { v.mk.remove(); queueMicrotask(() => v.kok.unmount()) } var_.clear() }
  }, [m])
}

/** Haritadaki bir hata sitenin geri kalanini kapatmasin. */
class Koruma extends Component<{ children: ReactNode }, { hata: boolean }> {
  state = { hata: false }
  static getDerivedStateFromError() { return { hata: true } }
  render() {
    if (!this.state.hata) return this.props.children
    return (
      <div className="flex flex-col items-center gap-4 p-10 text-center text-sm">
        <p>Harita beklenmedik bir hatayla durdu. Diğer sayfalar çalışmaya devam ediyor.</p>
        <button className={DGM} onClick={() => this.setState({ hata: false })}>Haritayı yeniden aç</button>
      </div>
    )
  }
}
/** gomulu: genel bakistaki kutunun icinde. Orada sayfa kaydirilirken harita araya girmesin diye Ctrl / iki parmak ister. */
export default function Harita({ gomulu = false }: { gomulu?: boolean }) {
  return <Koruma><HaritaSayfasi gomulu={gomulu} /></Koruma>
}

function HaritaSayfasi({ gomulu }: { gomulu: boolean }) {
  const { durum, saatFarki, dinle } = useCanli()
  const simdi = useSimdi(5000)
  const kutu = useRef<HTMLDivElement>(null)
  const tuval = useRef<HTMLCanvasElement>(null)
  const [m, setM] = useState<MapLibre | null>(null)
  const [stilNo, setStilNo] = useState(0)
  const [haritaHata, setHaritaHata] = useState(false)
  const [katman, setKatman] = useState(() => oku("harita-katman", VARSAYILAN))
  const [ayar, setAyar] = useState(() => oku("harita-ayar", { tema: "site" as Tema }))
  const [ucBoyut, setUcBoyut] = useState(false)
  const [yon, setYon] = useState(0)
  const [merkez, setMerkez] = useState<{ n: Nokta; z: number }>({ n: BASLANGIC.center, z: BASLANGIC.zoom })
  const [secim, setSecim] = useState<Secim>(null)
  const [liste, setListe] = useState<Liste>(null)
  const [genis, setGenis] = useState(false)
  const [yerlestir, setYerlestir] = useState<string | null>(null)
  const [kayit, setKayit] = useState<Kayit>({ konumlar: {}, asamalar: {} })
  const [alarmlar, setAlarmlar] = useState<Olay[]>([])
  const [osm, setOsm] = useState<Birim[]>([])
  const [osmDurum, setOsmDurum] = useState("")
  const [gps, setGps] = useState<{ n: Nokta; dogruluk: number } | null>(null)
  const [bildirim, setBildirim] = useState("")
  const [ulasim, setUlasim] = useState<{ k: string; v: Zamanli<Ulasim[]> | "hata" } | null>(null)
  const [rota, setRota] = useState<AktifRota | null>(null)

  /* tema */
  const siteKoyu = useKoyu()
  const [sistemKoyu, setSistemKoyu] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches)
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)"), f = () => setSistemKoyu(q.matches)
    q.addEventListener("change", f)
    return () => q.removeEventListener("change", f)
  }, [])
  const koyu = ayar.tema === "site" ? siteKoyu : ayar.tema === "sistem" ? sistemKoyu : ayar.tema === "koyu"
  useEffect(() => localStorage.setItem("harita-katman", JSON.stringify(katman)), [katman])
  useEffect(() => localStorage.setItem("harita-ayar", JSON.stringify(ayar)), [ayar])
  useEffect(() => {
    if (!bildirim) return
    const z = setTimeout(() => setBildirim(""), 5000)
    return () => clearTimeout(z)
  }, [bildirim])

  /* harita kurulumu */
  const ilkKoyu = useRef(koyu)
  useEffect(() => {
    let h: MapLibre
    try {
      h = new MapLibre({ container: kutu.current!, style: haritaStili(ilkKoyu.current), ...BASLANGIC, maxPitch: 75, attributionControl: false, locale: { "Map.Title": "Harita", "AttributionControl.ToggleAttribution": "Kaynakları göster", "CooperativeGesturesHandler.WindowsHelpText": "Yakınlaştırmak için Ctrl tuşuna basılı tutup kaydırın", "CooperativeGesturesHandler.MacHelpText": "Yakınlaştırmak için ⌘ tuşuna basılı tutup kaydırın", "CooperativeGesturesHandler.MobileHelpText": "Haritayı iki parmakla kaydırın" } })
    } catch { setHaritaHata(true); return }
    h.addControl(new AttributionControl({ compact: true }), "bottom-right")
    h.addControl(new ScaleControl({ unit: "metric" }), "bottom-right")
    // dar ekranda kaynak satiri kapali baslar, (i) dugmesiyle acilir
    if (innerWidth < 768) h.once("load", () => h.getContainer().querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"))
    let no = 0
    h.on("style.load", () => setStilNo(++no)) // her yuklemede yeni sayi: cizimler yeniden eklenir
    h.on("rotate", () => setYon(h.getBearing()))
    h.on("moveend", () => { const c = h.getCenter(); setMerkez({ n: [c.lng, c.lat], z: h.getZoom() }) })
    h.on("error", (e) => { if (import.meta.env.DEV) console.warn(e.error) })
    setM(h)
    return () => { setM(null); h.remove() }
  }, [])
  useEffect(() => {
    if (!m || !gomulu) return
    const f = () => (document.fullscreenElement ? m.cooperativeGestures.disable() : m.cooperativeGestures.enable())
    f()
    document.addEventListener("fullscreenchange", f)
    return () => document.removeEventListener("fullscreenchange", f)
  }, [m, gomulu])
  const sonKoyu = useRef(ilkKoyu.current)
  useEffect(() => {
    if (!m || sonKoyu.current === koyu) return
    sonKoyu.current = koyu
    setStilNo(0) // yeni stil yuklenene kadar katmanlara dokunulmaz
    m.setStyle(haritaStili(koyu), { diff: false })
  }, [m, koyu])

  /* kendi cizim katmanlarimiz: stil her yuklendiginde yeniden eklenir */
  useEffect(() => {
    if (!m || !stilNo || m.getSource("rota")) return
    const koyu = sonKoyu.current
    for (const k of ["rota", "yelpaze", "cember", "gps"]) m.addSource(k, { type: "geojson", data: BOS })
    const once = "yol-adi"
    m.addLayer({ id: "cember", type: "fill", source: "cember", paint: { "fill-color": ["get", "renk"], "fill-opacity": 0.16, "fill-outline-color": ["get", "renk"] } }, once)
    m.addLayer({ id: "yelpaze", type: "fill", source: "yelpaze", paint: { "fill-color": koyu ? "#8fd0ff" : "#1d6fae", "fill-opacity": 0.24 } }, once)
    m.addLayer({ id: "yelpaze-kenar", type: "line", source: "yelpaze", paint: { "line-color": koyu ? "#8fd0ff" : "#1d6fae", "line-width": 1.5, "line-dasharray": [3, 2] } }, once)
    m.addLayer({ id: "rota-diger", type: "line", source: "rota", filter: ["==", ["get", "tur"], "diger"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": koyu ? "#7d8fa8" : "#7f93b2", "line-width": 5 } }, once)
    m.addLayer({ id: "rota-kenar", type: "line", source: "rota", filter: ["==", ["get", "tur"], "ana"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": koyu ? "#0b1a33" : "#ffffff", "line-width": 10 } }, once)
    m.addLayer({ id: "rota-ana", type: "line", source: "rota", filter: ["==", ["get", "tur"], "ana"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": koyu ? "#5b9bff" : "#1f5fe0", "line-width": 6 } }, once)
    m.addLayer({ id: "rota-dis", type: "line", source: "rota", filter: ["==", ["get", "tur"], "dis"], paint: { "line-color": koyu ? "#5b9bff" : "#1f5fe0", "line-width": 3, "line-dasharray": [1.5, 1.5] } }, once)
    m.addLayer({ id: "gps", type: "fill", source: "gps", paint: { "fill-color": "#1f5fe0", "fill-opacity": 0.14 } }, once)
  }, [m, stilNo])
  const veriYaz = useCallback((ad: string, features: Feature[]) => (m?.getSource(ad) as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features }), [m])

  useEffect(() => {
    if (!m || !stilNo) return
    m.setLayoutProperty("kabartma", "visibility", katman.kabartma ? "visible" : "none")
    m.setLayoutProperty("egim", "visibility", katman.egim ? "visible" : "none")
    m.setTerrain(ucBoyut ? { source: "demArazi", exaggeration: 1 } : null)
  }, [m, stilNo, katman.kabartma, katman.egim, ucBoyut])
  const boyutDegis = () => { setUcBoyut(!ucBoyut); m?.easeTo({ pitch: ucBoyut ? 0 : 60, duration: 700 }) }

  /* sunucu kayitlari ve alarmlar */
  useEffect(() => {
    const kayitAl = () => getir<Kayit>("/api/harita").then(setKayit).catch(() => {})
    const alarmAl = () => getir<Olay[]>("/api/olaylar?tur=alarm&limit=100").then(setAlarmlar).catch(() => {})
    kayitAl(); alarmAl()
    const z = setInterval(() => { kayitAl(); alarmAl() }, 30_000)
    const birak = dinle((x) => {
      const t = x as { tip: string; tur?: string }
      if (t.tip === "harita") kayitAl()
      if (t.tip === "olay" && t.tur === "alarm") alarmAl()
    })
    return () => { clearInterval(z); birak() }
  }, [dinle])
  const yaz = async (yol: string, method: string, govde?: object) => {
    try {
      const c = await fetch(yol, { method, headers: { "Content-Type": "application/json" }, body: govde && JSON.stringify(govde) })
      if (!c.ok) throw new Error()
      setKayit(await c.json())
      return true
    } catch { setBildirim("Kaydedilemedi, sunucuya ulaşılamıyor"); return false }
  }

  const dakika = Math.floor(simdi / 60_000)
  const yanginlar = useMemo<Yangin[]>(() => {
    const out: Yangin[] = []
    const sirali = alarmlar.filter((o) => o.id != null && o.alis > dakika * 60_000 + saatFarki - 86_400_000).sort((a, b) => a.alis - b.alis)
    const son: Record<string, { zaman: number }> = {}
    for (const o of sirali) {
      const al = o.ayrinti.alarm as { id?: string } | undefined
      const dugum = al?.id ?? o.dugum
      if (!dugum) continue
      // ayni kutunun 10 dakika icindeki tekrar alarmlari tek olaydir
      if (son[dugum] && o.alis - son[dugum].zaman < 600_000) { son[dugum].zaman = o.alis; continue }
      son[dugum] = { zaman: o.alis }
      const k = kayit.konumlar[dugum]
      out.push({ id: o.id!, dugum, zaman: o.alis, ayrinti: o.ayrinti, asama: kayit.asamalar[o.id!]?.at(-1)?.asama ?? "yeni", konum: k ? [k.lon, k.lat] : null })
    }
    return out.reverse()
  }, [alarmlar, kayit, dakika, saatFarki])
  const acikYangin = yanginlar.filter((y) => !kapali(y.asama) && y.asama !== "kontrol")

  /* OpenStreetMap kayitlari: Bitlis kendiliginden, baska bolge istenince */
  const osmAra = useCallback((b: [number, number, number, number], sessiz = false) => {
    if (!sessiz) setOsmDurum("Aranıyor…")
    osmBirimleri(b).then((s) => {
      setOsm((o) => [...new Map([...o, ...s.veri].map((x) => [x.id, x])).values()])
      setOsmDurum(`${s.veri.length} OpenStreetMap kaydı, ${new Date(s.zaman).toLocaleDateString("tr-TR")}`)
    }, () => setOsmDurum("OpenStreetMap servisi şu an yanıt vermiyor, bir saat sonra yeniden denenir"))
  }, [])
  useEffect(() => osmAra(BITLIS_KUTU, true), [osmAra])
  const birimler = useMemo(() => [...BIRIMLER, ...osm.filter((o) => !BIRIMLER.some((b) => b.konum && b.tur === o.tur && uzak(b.konum, o.konum!) < 250))], [osm])
  const alandaAra = () => {
    if (!m) return
    const b = m.getBounds()
    if (b.getEast() - b.getWest() > 6) { setBildirim("Arama için biraz daha yakınlaşın"); return }
    osmAra([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()])
  }

  /* GPS */
  const izle = useRef<number | null>(null)
  const gpsBekleyen = useRef<((n: Nokta, d: number) => void)[]>([])
  const gpsAc = useCallback((sonra?: (n: Nokta, d: number) => void) => {
    if (!navigator.geolocation || !isSecureContext) { setBildirim("Konum için site https ya da localhost üzerinden açılmalı"); return }
    if (sonra) gpsBekleyen.current.push(sonra)
    if (izle.current !== null) navigator.geolocation.clearWatch(izle.current)
    izle.current = navigator.geolocation.watchPosition((p) => {
      const n: Nokta = [p.coords.longitude, p.coords.latitude]
      setGps({ n, dogruluk: p.coords.accuracy })
      gpsBekleyen.current.splice(0).forEach((f) => f(n, p.coords.accuracy))
    }, (e) => {
      gpsBekleyen.current = []
      setBildirim(e.code === 1 ? "Konum izni verilmedi" : "Konum alınamadı")
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 })
  }, [])
  useEffect(() => () => { if (izle.current !== null) navigator.geolocation.clearWatch(izle.current) }, [])

  /* rota */
  const rotaKur = useCallback(async (bas: Nokta, nereden: string, hedef: Nokta, hedefAd: string, sigdir = true) => {
    try {
      const s = await rotaAl(bas, hedef)
      setRota({ sonuc: s.veri, secili: 0, nereden, hedefAd, hedef, bas, zaman: s.zaman, eski: s.eski })
      if (sigdir && m) {
        const c = s.veri.rotalar[0].cizgi, x = c.map((p) => p[0]), y = c.map((p) => p[1]), gen = innerWidth >= 768
        m.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: gen ? { left: 420, right: 90, top: 90, bottom: 80 } : { left: 40, right: 70, top: 90, bottom: Math.round(m.getContainer().clientHeight * 0.48) }, maxZoom: 15, duration: 800 })
      }
    } catch { setBildirim("Rota alınamadı, yol servisine ulaşılamıyor") }
  }, [m])
  const seciliYangin = secim?.tip === "olay" ? yanginlar.find((y) => y.id === secim.id) : undefined
  const hedef: Nokta | null = seciliYangin?.konum ?? (secim?.tip === "nokta" ? secim.n : null)
  const hedefAd = seciliYangin ? `${seciliYangin.dugum} çevresi` : "Seçilen nokta"

  // acik yangin varsa ve elle secim yoksa hedef odur: en hizli itfaiye kendiliginden bulunur
  const oncelik = acikYangin.find((y) => y.konum)
  const siraHedefi = hedef ?? oncelik?.konum ?? null
  const siraK = siraHedefi ? siraHedefi.join("/") + "#" + birimler.filter((b) => b.tur === "itfaiye" && b.konum).length : ""
  useEffect(() => {
    if (!siraHedefi) return
    let iptal = false
    ulasimSirala(birimler, siraHedefi).then((v) => !iptal && setUlasim({ k: siraK, v }), () => !iptal && setUlasim({ k: siraK, v: "hata" }))
    return () => { iptal = true }
    // siraK hedefi ve istasyon sayisini temsil eder
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siraK])
  const sira = ulasim?.k === siraK ? ulasim.v : null
  const enYakin = sira && sira !== "hata" ? sira.veri[0] : undefined
  const otoRota = useRef<number | null>(null)
  useEffect(() => {
    if (!m || !oncelik?.konum || !enYakin || hedef && hedef.join() !== oncelik.konum.join() || otoRota.current === oncelik.id) return
    otoRota.current = oncelik.id
    rotaKur(enYakin.birim.konum!, enYakin.birim.ad, oncelik.konum, `${oncelik.dugum} çevresi`)
  }, [m, oncelik, enYakin, hedef, rotaKur])

  const birimdenIste = () => {
    if (!hedef) return
    if (enYakin) rotaKur(enYakin.birim.konum!, enYakin.birim.ad, hedef, hedefAd)
    else setBildirim(sira === "hata" ? "Yol servisine ulaşılamıyor" : "Yakında konumu bilinen itfaiye yok")
  }
  const gpstenIste = (h = hedef, ad = hedefAd) => { if (h) (gps ? rotaKur(gps.n, "Konumunuz", h, ad) : gpsAc((n) => rotaKur(n, "Konumunuz", h, ad))) }
  // telefon hareket ettikce rota yenilenir (150 m ve 15 sn'den sik degil)
  const sonYenileme = useRef(0)
  useEffect(() => {
    if (!gps || rota?.nereden !== "Konumunuz" || uzak(gps.n, rota.bas) < 150 || Date.now() - sonYenileme.current < 15_000) return
    sonYenileme.current = Date.now()
    rotaKur(gps.n, "Konumunuz", rota.hedef, rota.hedefAd, false)
  }, [gps, rota, rotaKur])

  useEffect(() => {
    if (!stilNo) return
    if (!rota || !katman.rota) { veriYaz("rota", []); return }
    const c = (tur: string, coordinates: Nokta[]): Feature => ({ type: "Feature", properties: { tur }, geometry: { type: "LineString", coordinates } })
    const s = rota.sonuc.rotalar[rota.secili]
    veriYaz("rota", [...rota.sonuc.rotalar.flatMap((r, i) => (i === rota.secili ? [] : [c("diger", r.cizgi)])), c("ana", s.cizgi), ...(rota.sonuc.yolDisi > 60 ? [c("dis", [s.cizgi.at(-1)!, rota.hedef])] : [])])
  }, [rota, katman.rota, veriYaz, stilNo])

  /* algilama cevresi ve ruzgar alti yonu */
  const cizK = acikYangin.filter((y) => y.konum).map((y) => `${y.id}:${y.konum}:${dogrulanmis(y.asama)}`).join("|")
  useEffect(() => {
    if (!stilNo) return
    const l = katman.olay ? acikYangin.filter((y) => y.konum) : []
    veriYaz("cember", l.map((y) => ({ type: "Feature", properties: { renk: dogrulanmis(y.asama) ? "#d33030" : "#e07a1f" }, geometry: { type: "Polygon", coordinates: [Array.from({ length: 49 }, (_, i) => git(y.konum!, i * 7.5, 50))] } })))
    let iptal = false
    if (!l.length || !katman.ruzgar) veriYaz("yelpaze", [])
    else Promise.all(l.map((y) => havaAl(...y.konum!).then((h): Feature => {
      const s = sapmaHesapla(h.veri), a = h.veri.yon + 180 + s.sol - 10, b = h.veri.yon + 180 + s.sag + 10
      return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[y.konum!, ...Array.from({ length: 25 }, (_, i) => git(y.konum!, a + ((b - a) * i) / 24, 1500)), y.konum!]] } }
    }, () => null))).then((f) => { if (!iptal) veriYaz("yelpaze", f.filter((x) => x !== null)) })
    return () => { iptal = true }
    // cizK acik yanginlari temsil eder
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cizK, katman.olay, katman.ruzgar, veriYaz, stilNo, Math.floor(dakika / 10)])
  useEffect(() => {
    if (stilNo) veriYaz("gps", gps ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [Array.from({ length: 49 }, (_, i) => git(gps.n, i * 7.5, gps.dogruluk))] } }] : [])
  }, [gps, veriYaz, stilNo])

  /* ruzgar parcaciklari */
  const [ruzgar, setRuzgar] = useState<Zamanli<RuzgarNoktasi[]> | null>(null)
  useEffect(() => {
    if (!m || !katman.ruzgar) return
    let iptal = false
    const z = setTimeout(() => {
      const b = m.getBounds()
      ruzgarAlani([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]).then((r) => !iptal && setRuzgar(r), () => !iptal && setRuzgar(null))
    }, 900)
    return () => { iptal = true; clearTimeout(z) }
  }, [m, merkez, katman.ruzgar])
  useEffect(() => (m && katman.ruzgar && ruzgar && tuval.current ? ruzgarBaslat(m, tuval.current, ruzgar.veri, koyu) : undefined), [m, katman.ruzgar, ruzgar, koyu])

  /* isaretler */
  const ac = useCallback((s: Secim) => { setSecim(s); setListe(null); setGenis(false) }, [])
  const odakla = (n: Nokta, z = 13) => m?.easeTo({ center: n, zoom: Math.max(m.getZoom(), z), duration: 700, padding: innerWidth >= 768 ? { left: 380, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: Math.round(m.getContainer().clientHeight * 0.42) } })
  const dugumler = useMemo(() => durum?.dugumler ?? [], [durum])
  const isaretler = useMemo(() => {
    const l: Parameters<typeof useIsaretler>[1] = []
    for (const b of birimler) {
      if (!b.konum || !katman[b.tur]) continue
      if (b.tur === "su" && merkez.z < 9) continue
      l.push({ id: b.id, n: b.konum, ad: b.ad, ic: <Simge tur={b.tur} kucuk={b.tur === "su"} />, tikla: () => ac({ tip: "birim", id: b.id }) })
    }
    if (katman.kutu) for (const d of dugumler) {
      const k = kayit.konumlar[d.dugum]
      if (!k) continue
      const canli = yasHesapla(d, saatFarki, simdi).cevrimici
      l.push({ id: "kutu-" + d.dugum, n: [k.lon, k.lat], ad: `${d.dugum} sensör kutusu`, ust: 2, tikla: () => ac({ tip: "kutu", ad: d.dugum }), ic: (
        <span className={cn("flex h-7 items-center gap-1 rounded-full border-2 bg-card px-2 font-mono text-[12px] font-semibold", canli ? "border-duzey-normal" : "border-cizgi text-muted-foreground")}><span className={cn("size-2 rounded-full", canli ? "bg-duzey-normal" : "bg-cizgi")} />{d.dugum}</span>
      ) })
    }
    if (katman.olay) for (const y of [...yanginlar].reverse()) {
      if (!y.konum || kapali(y.asama)) continue
      l.push({ id: "olay-" + y.id, n: y.konum, ad: `${y.dugum} yangın olayı`, ust: 5, tikla: () => ac({ tip: "olay", id: y.id }), ic: (
        <span className="harita-alev"><span className={cn("flex size-11 items-center justify-center rounded-full border-[3px] border-white text-white", dogrulanmis(y.asama) ? "bg-[#c92a2a]" : y.asama === "kontrol" ? "bg-[#5a665f]" : "bg-[#d2640f]")}><Flame className="size-6" aria-hidden /></span></span>
      ) })
    }
    if (secim?.tip === "nokta") l.push({ id: "nokta", n: secim.n, ad: "Seçilen nokta", ust: 4, tikla: () => {}, ic: <span className="block size-4 rounded-full border-[3px] border-white bg-[#1f5fe0] ring-1 ring-black/40" /> })
    if (gps) l.push({ id: "gps", n: gps.n, ad: "Konumunuz", ust: 3, tikla: () => {}, ic: <span className="block size-5 rounded-full border-[3px] border-white bg-[#1f5fe0] ring-2 ring-[#1f5fe0]/40" /> })
    return l
  }, [birimler, katman, dugumler, kayit, yanginlar, secim, gps, saatFarki, simdi, merkez.z, ac])
  useIsaretler(m, isaretler)

  const tik = useRef<(n: Nokta) => void>(() => {})
  useEffect(() => {
    tik.current = async (n) => {
      if (!yerlestir) { ac({ tip: "nokta", n }); return }
      const ad = yerlestir
      setYerlestir(null)
      if (await yaz(`/api/harita/konum/${ad}`, "PUT", { lon: n[0], lat: n[1], kaynak: "elle" })) { setBildirim(`${ad} konumu kaydedildi`); ac({ tip: "kutu", ad }) }
    }
  })
  useEffect(() => {
    if (!m) return
    const f = (e: { lngLat: { lng: number; lat: number } }) => tik.current([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)])
    m.on("click", f)
    return () => { m.off("click", f) }
  }, [m])
  useEffect(() => { if (m) m.getCanvas().style.cursor = yerlestir ? "crosshair" : "" }, [m, yerlestir])
  const yerlestirBasla = (ad: string) => { setYerlestir(ad); setSecim(null); setListe(null) }
  const gpsYaz = (ad: string) => gpsAc(async (n, d) => { if (await yaz(`/api/harita/konum/${ad}`, "PUT", { lon: n[0], lat: n[1], kaynak: "gps", dogruluk_m: Math.round(d) })) { setBildirim(`${ad} konumu kaydedildi`); odakla(n) } })

  /* panel */
  const rotaBol = rota && <RotaBolumu r={rota} sec={(i) => setRota({ ...rota, secili: i })} kapat={() => setRota(null)} />
  const kapat = () => { setSecim(null); setListe(null); m?.easeTo({ padding: { left: 0, right: 0, top: 0, bottom: 0 }, duration: 300 }) }
  let baslik = "", icerik: ReactNode = null
  const seciliKutu = secim?.tip === "kutu" ? dugumler.find((d) => d.dugum === secim.ad) : undefined
  const seciliBirim = secim?.tip === "birim" ? birimler.find((b) => b.id === secim.id) : undefined
  const yasBul = (ad: string) => { const d = dugumler.find((x) => x.dugum === ad); return d ? yasHesapla(d, saatFarki, simdi) : { yas: 0, cevrimici: false } }
  const rotaHedefte = hedef && rota?.hedef.join() === hedef.join() ? rotaBol : null
  if (liste === "olaylar") { baslik = "Yangın olayları"; icerik = <OlayListe yanginlar={yanginlar} sec={(y) => { ac({ tip: "olay", id: y.id }); if (y.konum) odakla(y.konum) }} /> }
  else if (liste === "kutular") { baslik = "Sensör kutuları"; icerik = <KutuListe dugumler={dugumler} kayit={kayit} ikon={<Simge tur="kutu" />} sec={(ad) => { ac({ tip: "kutu", ad }); const k = kayit.konumlar[ad]; if (k) odakla([k.lon, k.lat]) }} /> }
  else if (liste === "birimler") {
    baslik = "İstasyonlar"
    icerik = <>
      <button className={cn(DGM, "w-full")} onClick={alandaAra}>Görünen alanda istasyon ara</button>
      {osmDurum && <p className="my-2 text-[13px] text-muted-foreground" aria-live="polite">{osmDurum}</p>}
      <BirimListe birimler={birimler} ikon={(b) => <Simge tur={b.tur} />} sec={(b) => { ac({ tip: "birim", id: b.id }); if (b.konum) odakla(b.konum) }} />
    </>
  } else if (liste === "katmanlar") {
    baslik = "Katmanlar"
    icerik = <div className="space-y-4">
      <ul className="divide-y">
        {KATMANLAR.map(([k, ad]) => (
          <li key={k}><label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
            <span>{ad}{k === "arac" && <span className="block text-[13px] text-muted-foreground">Canlı araç konumu gelmiyor</span>}{k === "ruzgar" && <span className="block text-[13px] text-muted-foreground">Open-Meteo modeli{ruzgar?.eski ? ", eski veri" : ""}</span>}</span>
            <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={katman[k]} onChange={() => setKatman({ ...katman, [k]: !katman[k] })} />
          </label></li>
        ))}
      </ul>
      {katman.egim && <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]" aria-label="Eğim renkleri">{EGIM_SINIF.map(([, r, a]) => <li key={r} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: r }} />{a}</li>)}</ul>}
      <div><h3 className="baslik mb-2 text-base">Harita teması</h3>
        <Secici<Tema> deger={ayar.tema} mono={false} etiket="Harita teması" degis={(tema) => setAyar({ ...ayar, tema })} secenekler={[["site", "Site"], ["acik", "Açık"], ["koyu", "Koyu"], ["sistem", "Sistem"]]} /></div>
      <p className="text-[13px] text-muted-foreground">Mavi yelpaze, rüzgârın önümüzdeki 3 saatte taşıyacağı yönü gösterir. Yangının yayılacağı alan tahmini değildir.</p>
    </div>
  } else if (seciliYangin) {
    baslik = `${seciliYangin.dugum} yangın olayı`
    icerik = <OlayPaneli y={seciliYangin} d={dugumler.find((d) => d.dugum === seciliYangin.dugum)} {...yasBul(seciliYangin.dugum)} kamera={durum?.kamera ?? ""} gecmis={kayit.asamalar[seciliYangin.id] ?? []} asamaYaz={(asama) => yaz(`/api/harita/olay/${seciliYangin.id}`, "PUT", { asama })}
      liste={sira} birimSec={(b) => rotaKur(b.konum!, b.ad, seciliYangin.konum!, hedefAd)} rotaIste={() => gpstenIste()} birimdenIste={birimdenIste} telefonVar={!!gps} yerlestir={() => yerlestirBasla(seciliYangin.dugum)} rota={rotaHedefte} />
  } else if (seciliKutu) {
    const k = kayit.konumlar[seciliKutu.dugum]
    baslik = `${seciliKutu.dugum} sensör kutusu`
    icerik = <KutuPaneli d={seciliKutu} konum={k} {...yasBul(seciliKutu.dugum)} kamera={durum?.kamera ?? ""} yerlestir={() => yerlestirBasla(seciliKutu.dugum)} gpsYaz={() => gpsYaz(seciliKutu.dugum)} sil={() => yaz(`/api/harita/konum/${seciliKutu.dugum}`, "DELETE")} />
  } else if (seciliBirim) {
    const b = seciliBirim
    baslik = b.ad
    icerik = <BirimPaneli b={b} uzaklik={b.konum && gps ? `${km(uzak(b.konum, gps.n))} (konumunuza kuş uçuşu)` : null} yolTarifi={b.konum && (() => gpstenIste(b.konum, b.ad))} rota={b.konum && rota?.hedef.join() === b.konum.join() ? rotaBol : null} />
  } else if (secim?.tip === "nokta") {
    baslik = "Seçilen nokta"
    icerik = <NoktaPaneli n={secim.n} liste={sira} birimSec={(b) => rotaKur(b.konum!, b.ad, secim.n, hedefAd)} rotaIste={() => gpstenIste()} birimdenIste={birimdenIste} telefonVar={!!gps} rota={rotaHedefte} />
  }
  const acik = !!icerik
  const DUG = "flex size-11 items-center justify-center bg-card hover:bg-muted [&_svg]:size-5"
  const secimAc = (l: Liste) => { setListe(liste === l ? null : l); setSecim(null); setGenis(false) }
  const ustRota = rota && oncelik?.konum && rota.hedef.join() === oncelik.konum.join() ? rota.sonuc.rotalar[rota.secili] : null

  return (
    <div className={cn("harita-kap absolute inset-0 overflow-hidden bg-muted", acik && "panel-acik")}>
      <div ref={kutu} className="isolate h-full w-full" />
      <canvas ref={tuval} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      {haritaHata && <p className="absolute inset-0 flex items-center justify-center p-8 text-center">Bu tarayıcıda WebGL kapalı olduğu için harita açılamıyor.</p>}

      {/* ust: durum */}
      <div className={cn("pointer-events-none absolute top-3 right-16 left-3 flex flex-col items-start gap-2", acik && "md:left-[24.25rem]")}>
        {oncelik && !yerlestir && (
          <button onClick={() => { ac({ tip: "olay", id: oncelik.id }); odakla(oncelik.konum!, 12) }} className={cn("pointer-events-auto flex min-h-12 max-w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-white shadow-md", dogrulanmis(oncelik.asama) ? "border-[#8c1d1d] bg-[#b42525]" : "border-[#8a4b08] bg-[#a8500c]")}>
            <Flame className="size-5 shrink-0" aria-hidden />
            <span className="min-w-0 text-sm leading-snug"><b className="font-semibold">{dogrulanmis(oncelik.asama) ? "Yangın" : "Şüpheli yangın"} · {oncelik.dugum}</b>{ustRota && <span className="block">{rota!.nereden}: <span className="whitespace-nowrap">{sure(ustRota.saniye)}, {km(ustRota.metre)}</span></span>}</span>
          </button>
        )}
        {yerlestir && <div className="pointer-events-auto flex items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm shadow-md"><span>{yerlestir} kutusunun yerine dokunun</span><button className="min-h-9 underline underline-offset-2" onClick={() => setYerlestir(null)}>Vazgeç</button></div>}
        <div className="pointer-events-auto rounded-xl border bg-card px-3 py-2 shadow-md"><HavaCipi n={merkez.n} /></div>
        {bildirim && <div role="status" className="pointer-events-auto rounded-xl border bg-card px-3 py-2 text-sm shadow-md">{bildirim}</div>}
      </div>

      {/* sag: harita denetimi */}
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <div className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-md">
          <button className={DUG} aria-label="Yakınlaştır" onClick={() => m?.zoomIn()}><Plus aria-hidden /></button>
          <button className={DUG} aria-label="Uzaklaştır" onClick={() => m?.zoomOut()}><Minus aria-hidden /></button>
          <button className={DUG} aria-label="Kuzeye çevir" onClick={() => m?.easeTo({ bearing: 0, duration: 400 })}><Compass aria-hidden style={{ transform: `rotate(${-yon - 45}deg)` }} /></button>
        </div>
        <button className={cn(DUG, "rounded-xl border shadow-md", gps && "text-primary")} aria-label="Konumuma git" onClick={() => (gps ? odakla(gps.n, 14) : gpsAc((n) => odakla(n, 14)))}><LocateFixed aria-hidden /></button>
        <button className={cn(DUG, "rounded-xl border text-sm font-semibold shadow-md", ucBoyut && "bg-birincil-zemin text-birincil-zemin-metin")} aria-pressed={ucBoyut} aria-label="Üç boyutlu arazi" onClick={boyutDegis}><Box aria-hidden /></button>
        <button className={cn(DUG, "rounded-xl border shadow-md", liste === "katmanlar" && "bg-birincil-zemin text-birincil-zemin-metin")} aria-label="Katmanlar" onClick={() => secimAc("katmanlar")}><Layers aria-hidden /></button>
      </div>

      {/* alt: listeler */}
      {!acik && (
        <div className="absolute bottom-9 left-1/2 flex -translate-x-1/2 divide-x overflow-hidden rounded-xl border bg-card shadow-md md:bottom-4 md:left-3 md:translate-x-0">
          {([["olaylar", "Olaylar", Flame, acikYangin.length], ["birimler", "İstasyonlar", Truck, 0], ["kutular", "Kutular", Radio, 0]] as const).map(([k, ad, Ikon, n]) => (
            <button key={k} onClick={() => secimAc(k)} className="flex min-h-12 items-center gap-2 px-3 text-sm font-medium hover:bg-muted"><Ikon className="size-4" aria-hidden />{ad}{n > 0 && <span className="rounded-full bg-[#a8500c] px-1.5 text-[12px] text-white">{n}</span>}</button>
          ))}
        </div>
      )}

      {acik && (
        <section aria-label={baslik} className={cn("absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border bg-card shadow-xl transition-[height] duration-200 md:inset-x-auto md:top-3 md:bottom-3 md:left-3 md:h-auto! md:w-[22.5rem] md:rounded-2xl", genis ? "h-[88%]" : "h-[46%]")}>
          <header className="flex shrink-0 items-center gap-2 border-b py-1 pr-1 pl-4">
            <h2 className="baslik min-w-0 flex-1 truncate text-lg">{baslik}</h2>
            <button className="flex size-11 items-center justify-center rounded-lg hover:bg-muted md:hidden" aria-label={genis ? "Paneli küçült" : "Paneli büyüt"} onClick={() => setGenis(!genis)}>{genis ? <ChevronDown className="size-5" /> : <ChevronUp className="size-5" />}</button>
            <button className="flex size-11 items-center justify-center rounded-lg hover:bg-muted" aria-label="Kapat" onClick={kapat}><X className="size-5" /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{icerik}</div>
        </section>
      )}
    </div>
  )
}
