import type { Duzey } from "./veri"

const saatBicim = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
const kisaSaat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" })
const tarihSaat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

export const saat = (t: number) => saatBicim.format(t)
export const saatDk = (t: number) => kisaSaat.format(t)
export const tarih = (t: number) => tarihSaat.format(t)

export function once(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 5) return "şimdi"
  if (s < 60) return `${s} sn önce`
  const dk = Math.round(s / 60)
  if (dk < 60) return `${dk} dk önce`
  const sa = Math.round(dk / 60)
  if (sa < 48) return `${sa} sa önce`
  return `${Math.round(sa / 24)} gün önce`
}

export const sayi = (v: number | null | undefined, ondalik = 0) =>
  v == null ? "—" : v.toLocaleString("tr-TR", { minimumFractionDigits: ondalik, maximumFractionDigits: ondalik })

export const yuzde = (v: number, ondalik = 1) => `%${sayi(v * 100, ondalik)}`

export const DUZEY_AD: Record<Duzey, string> = {
  NORMAL: "Normal",
  DUSUK: "Düşük",
  ORTA: "Orta",
  YUKSEK: "Yüksek",
}

export const OLAY_AD: Record<string, string> = {
  acilis: "Açılış",
  saat_ayarlandi: "Saat ayarlandı",
  duzey: "Düzey",
  alarm: "Alarm",
  itfaiye_sanal: "Sanal ihbar",
  YENIDEN_BASLADI: "Yeniden başladı",
  BOZUK_MESAJ: "Bozuk mesaj",
}

export const BAYRAK_ACIKLAMA: Record<string, [string, string]> = {
  IYI: ["İyi", "Hiçbir kontrol takılmadı, alarm ve model için kullanılır"],
  GEC: ["Geç", "Ölçüm sunucuya 30 sn'den geç ulaştı"],
  TEKRAR: ["Tekrar", "Aynı açılış ve sıra numarasıyla daha önce geldi"],
  SIKISMIS: ["Sıkışmış", "Sıcaklık ve nem 10 dk boyunca hiç değişmedi"],
  EKSIK: ["Eksik", "DHT22 okunamadı (sıcaklık ya da nem boş)"],
  ARALIK_DISI: ["Aralık dışı", "Sıcaklık −40…80 °C ya da nem %0…100 dışında"],
  KABLO_SUPHESI: ["Kablo şüphesi", "ADC 1 dk boyunca 30 mV altında ya da 3100 mV üstünde"],
  SICRAMA: ["Sıçrama", "İki ölçüm arasında sıcaklık 5 °C'den fazla değişti"],
  ARALIK: ["Mesaj atlandı", "Sıra numarası atladı, araya giren mesajlar kayıp"],
  SAATSIZ: ["Saatsiz", "Düğümün saati henüz ayarlanmamıştı"],
  ISINMA: ["Isınma", "Gaz sensörü açılıştan sonraki ilk 3 dk içinde"],
}

export function kaliteListesi(k: string) {
  return k === "IYI" ? [] : k.split(",")
}

/** Kartlar ASCII gönderir ("komsu onayladi"); ekranda Türkçe göster. */
const TR: Record<string, string> = {
  olcut: "ölçüt", olcutler: "ölçütler", asildi: "aşıldı", suphe: "şüphe", bitti: "bitti",
  komsu: "komşu", komsuya: "komşuya", onayladi: "onayladı", onaylamadi: "onaylamadı",
  ulasilamadi: "ulaşılamadı", dondu: "döndü", artisi: "artışı", sicaklik: "sıcaklık",
  dususu: "düşüşü", yukseldi: "yükseldi", dustu: "düştü",
}
export const turkce = (s: string) => s.replace(/[a-z]+/g, (k) => TR[k] ?? k)
