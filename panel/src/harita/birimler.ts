/** Haritadaki kurumlar. Her kaydin kaynagi ve dogrulama durumu saklanir; konumu bilinmeyene koordinat verilmez. */
export interface Birim {
  id: string
  tur: "itfaiye" | "ogm" | "su"
  ad: string
  konum: [number, number] | null // boylam, enlem
  adres?: string
  telefon?: string
  eposta?: string
  kaynak: string
  kaynakUrl?: string
  dogrulama: string
  not?: string
}

const TIBDER = "https://www.tibder.org.tr/tr/belediye-itfaiyeleri/36/bitlis-itfaiyesi.html"
const OGM = "https://www.ogm.gov.tr/elazigobm/kurulusumuz/bitlis-orman-isletme-mudurlugu"

const ilce = (ad: string): Birim => ({
  id: "itf-" + ad, tur: "itfaiye", ad: ad + " itfaiyesi", konum: null,
  kaynak: "Resmî kayıt bulunamadı", dogrulama: "Konum doğrulanamadı",
  not: "Koordinatı yayımlanmış bir kaynak bulunamadı, bu yüzden haritada gösterilmiyor. OpenStreetMap'te kaydı varsa ayrı bir işaret olarak gelir.",
})
const ogm = (id: string, ad: string, adres: string, telefon: string): Birim => ({
  id: "ogm-" + id, tur: "ogm", ad, konum: null, adres, telefon,
  kaynak: "Orman Genel Müdürlüğü", kaynakUrl: OGM, dogrulama: "Adres resmî, koordinat yayımlanmamış",
  not: "İdari ofis. Müdahale aracı ya da ekibi olup olmadığı kaynakta yazmıyor.",
})

export const BIRIMLER: Birim[] = [
  {
    id: "itf-bitlis", tur: "itfaiye", ad: "Bitlis Belediyesi İtfaiyesi", konum: [42.14851977401201, 38.44705781587665],
    adres: "Beş Minare Mah. 1313. Sok. Merkez / Bitlis", telefon: "0434 228 74 62", eposta: "itfaiye@bitlis.bel.tr",
    kaynak: "TİBDER", kaynakUrl: TIBDER, dogrulama: "Yayımlanmış kayıt, sahada doğrulanmadı",
  },
  ...["Tatvan", "Güroymak", "Ahlat", "Adilcevaz", "Hizan", "Mutki"].map(ilce),
  ogm("bitlis", "Bitlis Orman İşletme Şefliği", "Atatürk Mah. Hasan Tahsin Özdemir Sok. No:1 Bitlis", "0434 226 68 30"),
  ogm("agac", "Bitlis Ağaçlandırma ve Toprak Muhafaza Şefliği", "Atatürk Mah. Hasan Tahsin Özdemir Sok. No:1 Bitlis", "0434 226 68 30"),
  ogm("tatvan", "Tatvan Orman İşletme Şefliği", "Sahil Mah. Cumhuriyet Cad. No:279 Tatvan / Bitlis", "0434 827 62 30"),
  ogm("hizan", "Hizan Orman İşletme Şefliği", "Kültür Mah. Faruk Bekarlar Cad. No:8/2 Hizan / Bitlis", "0434 611 20 26"),
  ogm("mutki", "Mutki Orman İşletme Şefliği", "Pınarbaşı Mah. Şehit İsa Budak Cad. No:10 Mutki / Bitlis", "0434 711 20 23"),
]
