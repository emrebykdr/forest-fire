import { KameraSkor } from "@/components/KameraSkor"
import { useKamera } from "@/lib/kamera"
import { useEffect, useState, type ReactNode } from "react"
import { Crosshair, ExternalLink, Flame, LocateFixed, Navigation, Phone, Route, Share2, Trash2, Wind } from "lucide-react"
import { Bos, DuzeyRozeti, Hap } from "@/components/ortak"
import type { DugumDurum, Olay } from "@/lib/veri"
import { DUZEY_AD, once, saatDk, sayi, tarih, turkce } from "@/lib/bicim"
import { cn } from "@/lib/utils"
import type { Birim } from "./birimler"
import { havaAl, sapmaHesapla, yonAdi, type Hava, type Rota, type RotaSonucu, type Ulasim, type Zamanli } from "./servis"
import { arazi, profil, type Profil } from "./yukselti"

export type Nokta = [number, number]
export interface Konum { lat: number; lon: number; kaynak: "elle" | "gps"; dogruluk_m: number | null; zaman: number }
export interface Kayit { konumlar: Record<string, Konum>; asamalar: Record<string, { asama: string; zaman: number }[]> }
export interface Yangin { id: number; dugum: string; zaman: number; ayrinti: Olay["ayrinti"]; asama: string; konum: Nokta | null }
export interface AktifRota { sonuc: RotaSonucu; secili: number; nereden: string; hedefAd: string; hedef: Nokta; bas: Nokta; zaman: number; eski: boolean }

export const ASAMA: [string, string][] = [
  ["yeni", "Yeni ihbar"], ["inceleniyor", "İnceleniyor"], ["dogrulandi", "Doğrulandı"], ["yonlendirildi", "Ekip yönlendirildi"],
  ["mudahale", "Müdahale ediliyor"], ["kontrol", "Kontrol altında"], ["kapatildi", "Kapatıldı"], ["yanlis_alarm", "Yanlış alarm"],
]
export const asamaAd = (a: string) => ASAMA.find(([k]) => k === a)?.[1] ?? a
export const dogrulanmis = (a: string) => ["dogrulandi", "yonlendirildi", "mudahale"].includes(a)
export const kapali = (a: string) => a === "kapatildi" || a === "yanlis_alarm"

export const km = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${sayi(m / 1000, 1)} km`)
export const sure = (s: number) => { const d = Math.max(1, Math.round(s / 60)); return d < 60 ? `${d} dk` : `${Math.floor(d / 60)} sa ${d % 60} dk` }
const enBoy = ([x, y]: Nokta) => `${y.toFixed(5)}, ${x.toFixed(5)}`

export const DGM = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium transition-colors duration-[120ms] hover:bg-muted disabled:opacity-50"
export const ANA = "border-primary bg-primary text-primary-foreground hover:bg-primary/90"

function Satir({ ad, children }: { ad: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{ad}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  )
}
function Bolum({ baslik, not, children }: { baslik: string; not?: string; children: ReactNode }) {
  return (
    <section className="border-t pt-4">
      <h3 className="baslik text-base">{baslik}</h3>
      <div className="mt-2">{children}</div>
      {not && <p className="mt-2 text-[13px] text-muted-foreground">{not}</p>}
    </section>
  )
}

interface Yuk<T> { k: string; veri?: T; hata?: boolean }
function useYukle<T>(al: (() => Promise<T>) | null, anahtar: string, aralik = 0): Yuk<T> {
  const [d, setD] = useState<Yuk<T>>({ k: "" })
  useEffect(() => {
    if (!al) return
    let iptal = false
    const f = () => al().then((veri) => !iptal && setD({ k: anahtar, veri }), () => !iptal && setD((o) => ({ k: anahtar, veri: o.k === anahtar ? o.veri : undefined, hata: true })))
    f()
    const z = aralik ? setInterval(f, aralik) : 0
    return () => { iptal = true; clearInterval(z) }
    // al her cizimde yenidir; anahtar degisince yuklenir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar, aralik])
  return d.k === anahtar ? d : { k: anahtar }
}

/* --- hava ve arazi --- */
function RuzgarOku({ yon, boy = 20 }: { yon: number; boy?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={boy} height={boy} aria-hidden style={{ transform: `rotate(${yon + 180}deg)` }}>
      <path d="M12 2 18 20 12 16 6 20Z" fill="currentColor" />
    </svg>
  )
}
export function sapmaMetni(h: Hava) {
  const s = sapmaHesapla(h)
  if (!s.saatler.length) return "3 saatlik tahmin yok"
  const en = Math.abs(s.sol) > s.sag ? s.sol : s.sag
  return Math.abs(en) < 10 ? "3 saat içinde belirgin sapma beklenmiyor" : `3 saat içinde en çok ${Math.abs(en)}° ${en > 0 ? "sağa" : "sola"} sapma bekleniyor`
}
export function HavaBolumu({ n }: { n: Nokta }) {
  const d = useYukle<Zamanli<Hava>>(() => havaAl(n[0], n[1]), `${n[0].toFixed(2)}/${n[1].toFixed(2)}`, 10 * 60_000)
  const h = d.veri?.veri
  return (
    <Bolum baslik="Hava (model verisi)" not="Open-Meteo hava modelinin değeridir, kutunun ölçümü değildir.">
      {!h ? (
        <p className="text-sm text-muted-foreground">{d.hata ? "Hava servisine ulaşılamadı" : "Yükleniyor…"}</p>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
            <span className="text-primary"><RuzgarOku yon={h.yon} boy={28} /></span>
            <div className="min-w-0">
              <div className="text-sm font-medium">{yonAdi(h.yon)} yönünden esiyor, {yonAdi(h.yon + 180)} yönüne taşıyor</div>
              <div className="mt-0.5 text-[13px] text-muted-foreground">{sapmaMetni(h)}</div>
            </div>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-6">
            <Satir ad="Rüzgâr">{sayi(h.hiz, 1)} m/sn</Satir>
            <Satir ad="Hamle">{sayi(h.hamle, 1)} m/sn</Satir>
            <Satir ad="Yön">{Math.round(h.yon)}°</Satir>
            <Satir ad="Yağış">{sayi(h.yagis, 1)} mm</Satir>
            <Satir ad="Sıcaklık">{sayi(h.sicaklik, 1)} °C</Satir>
            <Satir ad="Nem">%{sayi(h.nem)}</Satir>
          </dl>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-[13px] text-muted-foreground"><th className="font-normal">Tahmin</th><th className="font-normal">Yön</th><th className="font-normal">Sapma</th><th className="text-right font-normal">Hız</th></tr></thead>
            <tbody className="sayi">
              {sapmaHesapla(h).saatler.map((s) => (
                <tr key={s.saat}><td className="py-1">+{s.saat} saat</td><td>{Math.round(s.yon)}°</td><td>{s.fark > 0 ? "+" : ""}{s.fark}°</td><td className="text-right">{sayi(s.hiz, 1)} m/sn</td></tr>
              ))}
            </tbody>
          </table>
          <p className={cn("mt-2 text-[13px]", d.veri!.eski ? "text-metin-orta" : "text-muted-foreground")}>
            {d.veri!.eski && "Bağlantı yok, son alınan veri. "}Model saati {saatDk(h.modelZamani)}, alındı {tarih(d.veri!.zaman)}
          </p>
        </>
      )}
    </Bolum>
  )
}
export function AraziBolumu({ n }: { n: Nokta }) {
  const d = useYukle(() => arazi(n[0], n[1]), n.map((v) => v.toFixed(4)).join("/"))
  return (
    <Bolum baslik="Arazi" not="SRTM tabanlı yükseltiden hesaplanır, yaklaşık değerdir.">
      <dl className="grid grid-cols-2 gap-x-6">
        <Satir ad="Rakım">{d.veri ? `${sayi(d.veri.rakim)} m` : d.hata ? "alınamadı" : "…"}</Satir>
        <Satir ad="Eğim">{d.veri ? `${sayi(d.veri.egim)}° (%${sayi(d.veri.yuzde)})` : d.hata ? "alınamadı" : "…"}</Satir>
      </dl>
    </Bolum>
  )
}

/* --- rota --- */
function ProfilCizimi({ rota }: { rota: Rota }) {
  const d = useYukle<Profil>(() => profil(rota.cizgi, rota.metre), `${rota.metre}/${rota.cizgi[0]}/${rota.cizgi.length}`)
  const p = d.veri
  if (!p) return <p className="text-sm text-muted-foreground">{d.hata ? "Yükselti alınamadı" : "Yükselti profili hesaplanıyor…"}</p>
  const W = 320, H = 84, ar = Math.max(60, p.enCok - p.enAz)
  const yol = p.yukseklik.map((y, i) => `${((i / (p.yukseklik.length - 1)) * W).toFixed(1)} ${(H - 6 - ((y - p.enAz) / ar) * (H - 14)).toFixed(1)}`)
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full text-primary" preserveAspectRatio="none" role="img" aria-label={`Yükselti profili: en az ${Math.round(p.enAz)}, en çok ${Math.round(p.enCok)} metre`}>
        <path d={`M0 ${H} L${yol.join(" L")} L${W} ${H}Z`} fill="currentColor" opacity={0.16} />
        <path d={`M${yol.join(" L")}`} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="sayi mt-1 flex flex-wrap justify-between gap-x-3 text-[13px] text-muted-foreground">
        <span>{sayi(p.enAz)}–{sayi(p.enCok)} m rakım</span><span>{sayi(p.cikis)} m çıkış, {sayi(p.inis)} m iniş</span>
      </figcaption>
    </figure>
  )
}
export const navigasyonUrl = (r: AktifRota) => `https://www.google.com/maps/dir/?api=1&origin=${r.bas[1]},${r.bas[0]}&destination=${r.hedef[1]},${r.hedef[0]}&travelmode=driving`
export function RotaBolumu({ r, sec, kapat }: { r: AktifRota; sec: (i: number) => void; kapat: () => void }) {
  const [bilgi, setBilgi] = useState("")
  const s = r.sonuc.rotalar[r.secili]
  const paylas = async () => {
    const text = `Müdahale rotası: ${r.nereden} → ${r.hedefAd}. ${km(s.metre)}, tahmini ${sure(s.saniye)}. Hedef: ${enBoy(r.hedef)}. ${navigasyonUrl(r)}`
    try {
      if (navigator.share) await navigator.share({ title: "Müdahale rotası", text })
      else { await navigator.clipboard.writeText(text); setBilgi("Rota metni kopyalandı") }
    } catch (e) { if ((e as Error).name !== "AbortError") setBilgi("Paylaşılamadı") }
  }
  return (
    <Bolum baslik="Yol tarifi" not="Yol ağından hesaplanan otomobil süresidir; trafik, yol kapanması ve itfaiye aracına uygunluk bilgisi içermez.">
      <p className="text-sm">{r.nereden} → {r.hedefAd}</p>
      <div className="mt-2 grid gap-2" role="radiogroup" aria-label="Güzergâhlar">
        {r.sonuc.rotalar.map((x, i) => (
          <button key={i} role="radio" aria-checked={i === r.secili} onClick={() => sec(i)} className={cn("flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 text-sm", i === r.secili ? "border-primary bg-birincil-zemin" : "hover:bg-muted")}>
            <span>{i === 0 ? "En hızlı" : `Seçenek ${i + 1}`}{r.sonuc.rotalar.length > 1 && x.metre === Math.min(...r.sonuc.rotalar.map((q) => q.metre)) && <span className="text-muted-foreground"> · en kısa</span>}</span>
            <span className="olcu">{sure(x.saniye)} · {km(x.metre)}</span>
          </button>
        ))}
      </div>
      {r.sonuc.yolDisi > 60 && <p className="mt-2 text-sm text-metin-orta">Haritadaki yol hedefe {km(r.sonuc.yolDisi)} kala bitiyor. Kalan kısım kuş uçuşu.</p>}
      <div className="mt-3"><ProfilCizimi rota={s} /></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className={cn(DGM, ANA)} onClick={paylas}><Share2 className="size-4" aria-hidden />Rotayı gönder</button>
        <a className={DGM} href={navigasyonUrl(r)} target="_blank" rel="noreferrer"><Navigation className="size-4" aria-hidden />Navigasyon</a>
      </div>
      <p aria-live="polite" className="mt-1 text-[13px] text-muted-foreground">{bilgi}</p>
      <div className="flex items-center justify-between text-[13px] text-muted-foreground">
        <span>{r.eski ? "Bağlantı yok, son rota. " : ""}Hesaplandı {saatDk(r.zaman)}</span>
        <button onClick={kapat} className="min-h-9 px-1 underline underline-offset-2">Rotayı kaldır</button>
      </div>
    </Bolum>
  )
}
function RotaDugmeleri({ rotaIste, birimdenIste, telefonVar }: { rotaIste: () => void; birimdenIste: () => void; telefonVar: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button className={cn(DGM, ANA)} onClick={birimdenIste}><Route className="size-4" aria-hidden />İtfaiyeden rota</button>
      <button className={DGM} onClick={rotaIste}><LocateFixed className="size-4" aria-hidden />{telefonVar ? "Konumumdan rota" : "GPS'ten rota"}</button>
    </div>
  )
}
export function UlasimBolumu({ liste, sec }: { liste: Zamanli<Ulasim[]> | null | "hata"; sec: (b: Birim) => void }) {
  return (
    <Bolum baslik="Yakındaki itfaiyeler" not="Ulaşım süresine göre sıralı. Araç ve personel müsaitliği bilinmiyor.">
      {liste === "hata" ? <p className="text-sm text-muted-foreground">Yol servisine ulaşılamadı</p> : !liste ? <p className="text-sm text-muted-foreground">Sıralanıyor…</p> : !liste.veri.length ? (
        <p className="text-sm text-muted-foreground">150 km içinde konumu bilinen itfaiye kaydı yok</p>
      ) : (
        <ol className="divide-y">
          {liste.veri.slice(0, 5).map((u) => (
            <li key={u.birim.id}>
              <button onClick={() => sec(u.birim)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm hover:underline">
                <span className="min-w-0">{u.birim.ad}</span><span className="olcu shrink-0">{sure(u.saniye)} · {km(u.metre)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </Bolum>
  )
}

/* --- secili kayitlar --- */
function Olcumler({ d, cevrimici, yas }: { d?: DugumDurum; cevrimici: boolean; yas: number }) {
  if (!d) return <p className="text-sm text-muted-foreground">Veri bekleniyor</p>
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-6">
        <Satir ad="Sıcaklık">{sayi(d.T, 1)} °C</Satir>
        <Satir ad="Nem">%{sayi(d.H, 1)}</Satir>
        <Satir ad="Gaz">{d.isinma ? "ısınıyor" : `${sayi(d.gaz_mv)} mV`}</Satir>
        <Satir ad="Alev">{sayi(d.alev_mv)} mV</Satir>
      </dl>
      <p className="mt-1 text-[13px] text-muted-foreground">Ham sensör değeri, ppm olarak kalibre edilmedi. {cevrimici ? "Son ölçüm" : "Kutu sessiz, son ölçüm"} {once(yas)}.</p>
    </>
  )
}
function ModelVeKamera({ kamera }: { kamera: string }) {
  const k = useKamera()
  const [hata, setHata] = useState(false)
  const [url] = useState(() => (kamera ? `${kamera.replace(/\/$/, "")}/foto?t=${Date.now()}` : ""))
  if (k.son)
    return (
      <Bolum baslik="Kamera ve yapay zekâ">
        {k.foto && <img src={k.foto} alt="ESP32-CAM son görüntü" className="aspect-[4/3] w-full rounded-lg bg-muted object-cover" />}
        <p className="my-2 text-[13px] text-muted-foreground">{k.canli ? "Canlı görüntü" : `Kamera sessiz, son görüntü ${once(k.yas)}`}. Kameranın hangi kutuya ait olduğu kayıtlı değil.</p>
        <KameraSkor k={k.son} />
      </Bolum>
    )
  return (
    <Bolum baslik="Kamera ve yapay zekâ">
      {url && !hata ? <img src={url} alt="ESP32-CAM son görüntü" onError={() => setHata(true)} className="aspect-[4/3] w-full rounded-lg bg-muted object-cover" /> : <p className="text-sm text-muted-foreground">{hata ? "Kameraya ulaşılamadı" : "Kamera görüntüsü bekleniyor"}</p>}
      <dl className="mt-1"><Satir ad="Tiny CNN alev / duman skoru"><span className="text-muted-foreground">veri bekleniyor</span></Satir></dl>
    </Bolum>
  )
}

export function OlayPaneli({ y, d, cevrimici, yas, kamera, asamaYaz, gecmis, liste, birimSec, rotaIste, birimdenIste, telefonVar, yerlestir, rota }: {
  y: Yangin; d?: DugumDurum; cevrimici: boolean; yas: number; kamera: string; asamaYaz: (a: string) => void; gecmis: { asama: string; zaman: number }[]
  liste: Zamanli<Ulasim[]> | null | "hata"; birimSec: (b: Birim) => void; rotaIste: () => void; birimdenIste: () => void; telefonVar: boolean; yerlestir: () => void; rota: ReactNode
}) {
  const al = y.ayrinti.alarm as { neden?: string; duzey?: DugumDurum["duzey"]; olcut?: number } | undefined
  return (
    <div className="space-y-4">
      <div>
        <Hap className={dogrulanmis(y.asama) ? "bg-zemin-yuksek text-metin-yuksek" : kapali(y.asama) || y.asama === "kontrol" ? "bg-muted text-muted-foreground" : "bg-zemin-orta text-metin-orta"}>{dogrulanmis(y.asama) ? "Doğrulanmış yangın" : kapali(y.asama) ? asamaAd(y.asama) : y.asama === "kontrol" ? "Kontrol altında" : "Şüpheli yangın"}</Hap>
        <dl className="mt-3">
          <Satir ad="Algılama">{tarih(y.zaman)}</Satir>
          <Satir ad="Algılayan kutu">{y.dugum}</Satir>
          {al?.neden && <Satir ad="Neden">{turkce(al.neden)}{al.olcut ? ` (${al.olcut} ölçüt)` : ""}</Satir>}
          {al?.duzey && DUZEY_AD[al.duzey] && <Satir ad="Alarm düzeyi">{DUZEY_AD[al.duzey]}</Satir>}
          <Satir ad="Kutunun konumu">{y.konum ? enBoy(y.konum) : "girilmemiş"}</Satir>
        </dl>
        <p className="mt-1 text-[13px] text-muted-foreground">İşaret kutunun yerini gösterir. Yangının kesin yeri değildir, çevresinde aranmalıdır.</p>
      </div>
      {y.konum ? <RotaDugmeleri {...{ rotaIste, birimdenIste, telefonVar }} /> : <button className={cn(DGM, ANA, "w-full")} onClick={yerlestir}><Crosshair className="size-4" aria-hidden />{y.dugum} kutusunun konumunu gir</button>}
      {rota}
      <Bolum baslik="Müdahale durumu">
        <label className="sr-only" htmlFor="asama">Müdahale durumu</label>
        <select id="asama" value={y.asama} onChange={(e) => asamaYaz(e.target.value)} className="min-h-11 w-full rounded-lg border bg-card px-3 text-sm">
          {ASAMA.map(([k, a]) => <option key={k} value={k}>{a}</option>)}
        </select>
        {gecmis.length > 0 && <ul className="mt-2 space-y-1 text-[13px] text-muted-foreground">{gecmis.slice(-4).map((g, i) => <li key={i}>{tarih(g.zaman)} · {asamaAd(g.asama)}</li>)}</ul>}
      </Bolum>
      <Bolum baslik={`${y.dugum} ölçümü (sensör)`}><Olcumler {...{ d, cevrimici, yas }} /></Bolum>
      <ModelVeKamera kamera={kamera} />
      {y.konum && <><HavaBolumu n={y.konum} /><AraziBolumu n={y.konum} /><UlasimBolumu liste={liste} sec={birimSec} /></>}
    </div>
  )
}

export function KutuPaneli({ d, konum, cevrimici, yas, kamera, yerlestir, gpsYaz, sil }: { d: DugumDurum; konum?: Konum; cevrimici: boolean; yas: number; kamera: string; yerlestir: () => void; gpsYaz: () => void; sil: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {cevrimici ? <DuzeyRozeti duzey={d.duzey} nokta /> : <Hap className="bg-muted text-muted-foreground">Sessiz</Hap>}
        <Hap className="bg-muted text-muted-foreground">{cevrimici ? "Bağlı" : `Son veri ${once(yas)}`}</Hap>
      </div>
      <Olcumler {...{ d, cevrimici, yas }} />
      <dl className="border-t pt-3">
        <Satir ad="Son veri">{tarih(d.alis)}</Satir>
        <Satir ad="Pil"><span className="text-muted-foreground">bu kutu pil bilgisi göndermiyor</span></Satir>
      </dl>
      <Bolum baslik="Kayıtlı konum">
        {konum ? (
          <dl><Satir ad="Koordinat">{enBoy([konum.lon, konum.lat])}</Satir><Satir ad="Kaynak">{konum.kaynak === "gps" ? `Telefon GPS'i (±${sayi(konum.dogruluk_m)} m)` : "Haritadan elle"}, {tarih(konum.zaman)}</Satir></dl>
        ) : <p className="text-sm text-muted-foreground">Konum girilmemiş. Kutu haritada görünmez.</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className={cn(DGM, !konum && ANA)} onClick={yerlestir}><Crosshair className="size-4" aria-hidden />Haritadan seç</button>
          <button className={DGM} onClick={gpsYaz}><LocateFixed className="size-4" aria-hidden />Telefon GPS</button>
        </div>
        {konum && <button className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-[13px] text-muted-foreground underline underline-offset-2" onClick={sil}><Trash2 className="size-3.5" aria-hidden />Konumu sil</button>}
      </Bolum>
      <ModelVeKamera kamera={kamera} />
      {konum && <><HavaBolumu n={[konum.lon, konum.lat]} /><AraziBolumu n={[konum.lon, konum.lat]} /></>}
    </div>
  )
}

export function BirimPaneli({ b, uzaklik, yolTarifi, rota }: { b: Birim; uzaklik: string | null; yolTarifi: (() => void) | null; rota: ReactNode }) {
  return (
    <div className="space-y-4">
      <dl>
        {b.adres && <Satir ad="Adres">{b.adres}</Satir>}
        {b.telefon && <Satir ad="Telefon"><a className="underline underline-offset-2" href={`tel:${b.telefon.replace(/\s/g, "")}`}>{b.telefon}</a></Satir>}
        {b.eposta && <Satir ad="E-posta"><a className="underline underline-offset-2" href={`mailto:${b.eposta}`}>{b.eposta}</a></Satir>}
        {b.konum && <Satir ad="Koordinat">{enBoy(b.konum)}</Satir>}
        {uzaklik && <Satir ad="Mesafe">{uzaklik}</Satir>}
        <Satir ad="Kaynak">{b.kaynakUrl ? <a className="inline-flex items-center gap-1 underline underline-offset-2" href={b.kaynakUrl} target="_blank" rel="noreferrer">{b.kaynak}<ExternalLink className="size-3" aria-hidden /></a> : b.kaynak}</Satir>
        <Satir ad="Doğrulama">{b.dogrulama}</Satir>
      </dl>
      {b.not && <p className="text-[13px] text-muted-foreground">{b.not}</p>}
      <div className="grid grid-cols-2 gap-2">
        {yolTarifi && <button className={cn(DGM, ANA)} onClick={yolTarifi}><Route className="size-4" aria-hidden />Yol tarifi</button>}
        {b.telefon && <a className={DGM} href={`tel:${b.telefon.replace(/\s/g, "")}`}><Phone className="size-4" aria-hidden />Ara</a>}
      </div>
      {rota}
    </div>
  )
}
export function NoktaPaneli({ n, liste, birimSec, rotaIste, birimdenIste, telefonVar, rota }: { n: Nokta; liste: Zamanli<Ulasim[]> | null | "hata"; birimSec: (b: Birim) => void; rotaIste: () => void; birimdenIste: () => void; telefonVar: boolean; rota: ReactNode }) {
  return (
    <div className="space-y-4">
      <p className="olcu text-sm">{enBoy(n)}</p>
      <RotaDugmeleri {...{ rotaIste, birimdenIste, telefonVar }} />
      {rota}<HavaBolumu n={n} /><AraziBolumu n={n} /><UlasimBolumu liste={liste} sec={birimSec} />
    </div>
  )
}

/* --- listeler --- */
function Sira({ ikon, ad, alt, sag, tikla }: { ikon: ReactNode; ad: string; alt?: string; sag?: ReactNode; tikla: () => void }) {
  return (
    <li><button onClick={tikla} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-muted">
      {ikon}<span className="min-w-0 flex-1"><span className="block text-sm font-medium">{ad}</span>{alt && <span className="block truncate text-[13px] text-muted-foreground">{alt}</span>}</span>{sag}
    </button></li>
  )
}
export function OlayListe({ yanginlar, sec }: { yanginlar: Yangin[]; sec: (y: Yangin) => void }) {
  if (!yanginlar.length) return <Bos>Son 24 saatte alarm yok</Bos>
  return <ul>{yanginlar.map((y) => <Sira key={y.id} ikon={<span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-white", dogrulanmis(y.asama) ? "bg-[#c92a2a]" : kapali(y.asama) ? "bg-cizgi" : "bg-[#c2570c]")}><Flame className="size-5" aria-hidden /></span>} ad={`${y.dugum} alarmı`} alt={`${tarih(y.zaman)} · ${asamaAd(y.asama)}${y.konum ? "" : " · konum yok"}`} tikla={() => sec(y)} />)}</ul>
}
export function KutuListe({ dugumler, kayit, sec, ikon }: { dugumler: DugumDurum[]; kayit: Kayit; sec: (d: string) => void; ikon: ReactNode }) {
  if (!dugumler.length) return <Bos>Veri bekleniyor. Henüz bir kutudan ölçüm gelmedi.</Bos>
  return <ul>{dugumler.map((d) => <Sira key={d.dugum} ikon={ikon} ad={`${d.dugum} sensör kutusu`} alt={kayit.konumlar[d.dugum] ? "Konumu kayıtlı" : "Konum girilmemiş"} tikla={() => sec(d.dugum)} />)}</ul>
}
export function BirimListe({ birimler, sec, ikon }: { birimler: Birim[]; sec: (b: Birim) => void; ikon: (b: Birim) => ReactNode }) {
  const grup = (ad: string, l: Birim[]) => l.length > 0 && <section key={ad}><h3 className="baslik px-2 pt-2 text-base">{ad}</h3><ul>{l.map((b) => <Sira key={b.id} ikon={ikon(b)} ad={b.ad} alt={b.konum ? b.adres ?? b.kaynak : b.dogrulama} tikla={() => sec(b)} />)}</ul></section>
  return <div className="space-y-3">{grup("İtfaiye", birimler.filter((b) => b.tur === "itfaiye"))}{grup("Orman idaresi (ofis)", birimler.filter((b) => b.tur === "ogm"))}</div>
}

export function HavaCipi({ n }: { n: Nokta }) {
  const d = useYukle<Zamanli<Hava>>(() => havaAl(n[0], n[1]), `${n[0].toFixed(1)}/${n[1].toFixed(1)}`, 10 * 60_000)
  const h = d.veri?.veri
  return (
    <div className="flex items-center gap-2 text-[13px] whitespace-nowrap" title={h ? sapmaMetni(h) : undefined}>
      {h ? <><span className="text-primary"><RuzgarOku yon={h.yon} boy={18} /></span><span className="olcu">{sayi(h.hiz, 1)} m/sn</span><span className="text-muted-foreground">{yonAdi(h.yon)}</span><span className="olcu">{sayi(Math.round(h.sicaklik) || 0)}°C</span>{d.veri!.eski && <span className="text-metin-orta">{once(Date.now() - d.veri!.zaman)}</span>}</>
        : <><Wind className="size-4 text-muted-foreground" aria-hidden /><span className="text-muted-foreground">{d.hata ? "Hava verisi yok" : "Hava yükleniyor…"}</span></>}
    </div>
  )
}
