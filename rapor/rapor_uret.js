// BMU1319 donem projesi raporu (.docx) ureticisi
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType,
  HeadingLevel, BorderStyle, ShadingType, PageNumber, Footer, TableOfContents, PageBreak, LevelFormat,
  PageOrientation, VerticalAlign, SectionType, TabStopType, TabStopPosition,
} = require("docx");

const KOK = "C:/Users/emre1/Desktop/Projeler/tübitak/orman-yangini-kutu";
const SEK = KOK + "/rapor/sekiller/";
const CIKTI = process.argv[2] || KOK + "/rapor/BMU1319_Proje_Raporu.docx";

// ---------------- kaynaklar (metindeki ilk gecis sirasina gore numaralanir) ----------------
const KAYNAK = {
  chan: "Chan, C. C., Alvi, S. A., Zhou, X., Durrani, S., Wilson, N., Yebra, M. (2024). A survey on IoT ground sensing systems for early wildfire detection: Technologies, challenges, and opportunities. IEEE Access, 12, 172785-172819. https://doi.org/10.1109/ACCESS.2024.3501336",
  aslan: "Aslan, Y. E. (2010). A framework for the use of wireless sensor networks in forest fire detection and monitoring (Yüksek lisans tezi). Bilkent Üniversitesi, Ankara. YÖK Tez No. 275092.",
  brito: "Brito, T., Azevedo, B. F., Mendes, J., Zorawski, M., Fernandes, F. P., Pereira, A. I., Rufino, J., Lima, J., Costa, P. (2023). Data acquisition filtering focused on optimizing transmission in a LoRaWAN network applied to the WSN forest monitoring system. Sensors, 23(3), 1282. https://doi.org/10.3390/s23031282",
  sulaiman: "Sulaiman, N. H., Adelianthi, N., Albarico, P. J. B., Fulton, C. (2025). Innovative forest fire detection using LoRa wireless network for long-range and real-time monitoring. Journal of Educational Technology and Learning Creativity, 3(1), 12-26. https://doi.org/10.37251/jetlc.v3i1.1627",
  krish: "Krishnamachari, B., Iyengar, S. (2004). Distributed Bayesian algorithms for fault-tolerant event region detection in wireless sensor networks. IEEE Transactions on Computers, 53(3), 241-250. https://doi.org/10.1109/TC.2004.1261832",
  ramadan: "Ramadan, M. N. A., Basmaji, T., Gad, A., Hamdan, H., Akgün, B. T., Ali, M. A. H., Alkhedher, M., Ghazal, M. (2024). Towards early forest fire detection and prevention using AI-powered drones and the IoT. Internet of Things, 27, 101248. https://doi.org/10.1016/j.iot.2024.101248",
  khan: "Khan, T., Singh, K., Bhati, B. S., Ahmad, K., Al-Rasheed, A., Getahun, M., Ben Othman, S. (2025). Trust-driven approach to enhance early forest fire detection using machine learning. Scientific Reports, 15, 14480. https://doi.org/10.1038/s41598-025-99032-6",
  madhu: "Madhu, R., Joshi, A. (2025). Forest fire monitoring using TinyML-enabled wireless sensor networks. International Conference on Artificial Intelligence and Machine Vision (AIMV), IEEE, 1-6. https://doi.org/10.1109/AIMV66517.2025.11203588",
  kizil: "Kizilkaya, B., Ever, E., Yatbaz, H. Y., Yazici, A. (2022). An effective forest fire detection framework using heterogeneous wireless multimedia sensor networks. ACM Transactions on Multimedia Computing, Communications, and Applications, 18(2), 1-21. https://doi.org/10.1145/3473037",
  abuali: "Abu Ali, H., Ever, E., Kizilkaya, B., Raza Khan, M. T., Rehman, M. U., Ansari, S., Imran, M. A., Yazici, A. (2026). An edge-intelligent three-tier framework for real-time forest fire detection, integrating WSNs, WMSNs, and UAVs. Internet of Things, 36, 101861. https://doi.org/10.1016/j.iot.2025.101861",
  abilasha: "Abilasha, V., Karthikeyan, A. (2025). IEEE 802.11af-enabled scalable cognitive radio sensor networks with adaptive priority management for early forest fire forewarning. Scientific Reports, 15, 37085. https://doi.org/10.1038/s41598-025-21050-1",
  salaria: "Salaria, A., Singh, A. (2025). A forest adaptive sensor topology enhanced artificial bee colony algorithm (FAST-ABC) for early detection of wildfire. Engineering Research Express, 7(4), 045327. https://doi.org/10.1088/2631-8695/adfdab",
  rajendran: "Rajendran, S., Chenniappan, N. (2024). A comprehensive survey on several fire management approaches in wireless sensor networks. Bulletin of Electrical Engineering and Informatics, 13(2), 947-954. https://doi.org/10.11591/eei.v13i2.5833",
  shelby: "Shelby, Z., Hartke, K., Bormann, C. (2014). The Constrained Application Protocol (CoAP) (RFC 7252). Internet Engineering Task Force. https://doi.org/10.17487/RFC7252",
  akpakwu: "Akpakwu, G. A., Mathonsi, T. E., Tshilongamulenzhe, T. M., Maswikaneng, S. P., Muchenje, T. (2025). Congestion control in Constrained Application Protocol for the Internet of Things: State-of-the-art, challenges, and future directions. IEEE Access, 13, 33733-33767. https://doi.org/10.1109/ACCESS.2025.3543415",
  sarkar: "Sarkar, C., Das, A., Jain, R. K. (2025). Development of CoAP protocol for communication in mobile robotic systems using IoT technique. Scientific Reports, 15, 9269. https://doi.org/10.1038/s41598-024-76713-2",
  esp32ds: "Espressif Systems. ESP32 Series datasheet. Erişim adresi: https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf (Erişim tarihi: 27 Aralık 2026).",
  espadc: "Espressif Systems. Analog to Digital Converter (ADC) Oneshot Mode Driver. ESP-IDF Programming Guide. Erişim adresi: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc_oneshot.html (Erişim tarihi: 27 Aralık 2026).",
  dht22: "Aosong Electronics. Digital-output relative humidity & temperature sensor/module AM2302 (DHT22) veri sayfası. Erişim adresi: https://cdn-shop.adafruit.com/datasheets/Digital+humidity+and+temperature+sensor+AM2302.pdf (Erişim tarihi: 27 Aralık 2026).",
  mq2: "Hanwei Electronics. Technical data MQ-2 gas sensor veri sayfası. Erişim adresi: https://www.pololu.com/file/0J309/MQ2.pdf (Erişim tarihi: 27 Aralık 2026).",
  hartke: "Hartke, K. (2015). Observing resources in the Constrained Application Protocol (CoAP) (RFC 7641). Internet Engineering Task Force. https://doi.org/10.17487/RFC7641",
  espmesh: "Espressif Systems. ESP-WIFI-MESH. ESP-IDF Programming Guide. Erişim adresi: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/esp-wifi-mesh.html (Erişim tarihi: 27 Aralık 2026).",
  aiocoap: "Amsüss, C. aiocoap: The Python CoAP library. Erişim adresi: https://aiocoap.readthedocs.io/ (Erişim tarihi: 27 Aralık 2026).",
  fastapi: "Ramírez, S. FastAPI documentation. Erişim adresi: https://fastapi.tiangolo.com/ (Erişim tarihi: 27 Aralık 2026).",
};
const sira = [];
function no(k) {
  if (!KAYNAK[k]) throw new Error("kaynak yok: " + k);
  let i = sira.indexOf(k);
  if (i < 0) { sira.push(k); i = sira.length - 1; }
  return i + 1;
}

// ---------------- metin isaretleme ----------------
// **kalin**  __italik__  [[yer tutucu (sari)]]  {c:a,b} atif  {s:ad} sekil no  {t:ad} tablo no
const SEKIL = {}, TABLO = {};
let sekilSay = 0, tabloSay = 0;
// sekil/tablo numaralari metindeki ilk anilma sirasina gore degil, belgede gorunme sirasina gore;
// once tanim listesi verilir
function sekilNo(ad) { if (!SEKIL[ad]) SEKIL[ad] = ++sekilSay; return SEKIL[ad]; }
function tabloNo(ad) { if (!TABLO[ad]) TABLO[ad] = ++tabloSay; return TABLO[ad]; }

const FONT = "Times New Roman";
function kosular(s, temel = {}) {
  s = s.replace(/\{c:([a-z0-9,]+)\}/g, (_, l) => "[" + l.split(",").map(no).join(", ") + "]");
  s = s.replace(/\{s:([a-z0-9_]+)\}/g, (_, a) => "Şekil " + sekilNo(a));
  s = s.replace(/\{t:([a-z0-9_]+)\}/g, (_, a) => "Tablo " + tabloNo(a));
  // sayidan sonra bulunma eki: 1'de, 3'te, 6'da ...
  s = s.replace(/(Tablo|Şekil|Kod) (\d+)'(de|da|te|ta)\b/g, (_, t, n) => {
    const son = Number(n) % 10, onlu = Number(n) % 100;
    const ek = onlu === 10 ? "da" : onlu === 20 ? "de" : ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"][son];
    return `${t} ${n}'${ek}`;
  });
  const parca = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|\[\[[^\]]+\]\])/g;
  let son = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > son) parca.push(new TextRun({ text: s.slice(son, m.index), font: FONT, ...temel }));
    const t = m[0];
    if (t.startsWith("**")) parca.push(new TextRun({ text: t.slice(2, -2), bold: true, font: FONT, ...temel }));
    else if (t.startsWith("__")) parca.push(new TextRun({ text: t.slice(2, -2), italics: true, font: FONT, ...temel }));
    else parca.push(new TextRun({ text: t.slice(2, -2), highlight: "yellow", font: FONT, ...temel }));
    son = m.index + t.length;
  }
  if (son < s.length) parca.push(new TextRun({ text: s.slice(son), font: FONT, ...temel }));
  return parca;
}
const P = (s, o = {}) => new Paragraph({ children: kosular(s, o.run || {}), alignment: o.hiza ?? AlignmentType.JUSTIFIED, ...o.par });
const H1 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: s, font: FONT })] });
const H2 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: s, font: FONT })] });
const MADDE = (s) => new Paragraph({ children: kosular(s), numbering: { reference: "madde", level: 0 }, alignment: AlignmentType.JUSTIFIED });
const SIRALI = (s, ref = "sira1") => new Paragraph({ children: kosular(s), numbering: { reference: ref, level: 0 }, alignment: AlignmentType.JUSTIFIED });
const SAYFA = () => new Paragraph({ children: [new PageBreak()] });

// ---------------- sekil ----------------
function pngBoyut(dosya) {
  const b = fs.readFileSync(dosya);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
function sekil(ad, dosya, baslik, genislikCm = 16, kirp = null) {
  const [w, h] = pngBoyut(SEK + dosya);
  const px = genislikCm / 2.54 * 96;
  const n = sekilNo(ad);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60, line: 240 },
      children: [new ImageRun({ type: "png", data: fs.readFileSync(SEK + dosya), transformation: { width: px, height: px * h / w },
        altText: { title: baslik, description: baslik, name: ad } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200, line: 276 },
      children: [new TextRun({ text: `Şekil ${n}. `, bold: true, font: FONT, size: 22 }), ...kosular(baslik, { size: 22 })] }),
  ];
}
function ikiliSekil(ad, d1, d2, alt1, alt2, baslik, genislikCm = 7.6) {
  const n = sekilNo(ad);
  const px = genislikCm / 2.54 * 96;
  const resim = (d) => { const [w, h] = pngBoyut(SEK + d); return new ImageRun({ type: "png", data: fs.readFileSync(SEK + d), transformation: { width: px, height: px * h / w }, altText: { title: baslik, description: baslik, name: d } }); };
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 0, line: 240 }, children: [resim(d1), new TextRun({ text: "  " }), resim(d2)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { after: 40, line: 240 }, tabStops: [{ type: TabStopType.CENTER, position: 2268 }, { type: TabStopType.CENTER, position: 6804 }],
      children: [new TextRun({ text: "\t" + alt1 + "\t" + alt2, font: FONT, size: 20 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200, line: 276 },
      children: [new TextRun({ text: `Şekil ${n}. `, bold: true, font: FONT, size: 22 }), ...kosular(baslik, { size: 22 })] }),
  ];
}
function yerTutucuSekil(ad, baslik, aciklama) {
  const n = sekilNo(ad);
  const kenar = { style: BorderStyle.DASHED, size: 8, color: "999999" };
  return [
    new Table({ width: { size: 9072, type: WidthType.DXA }, columnWidths: [9072], rows: [new TableRow({ height: { value: 2200, rule: "atLeast" }, children: [
      new TableCell({ width: { size: 9072, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
        borders: { top: kenar, bottom: kenar, left: kenar, right: kenar },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: aciklama, highlight: "yellow", font: FONT })] })] })] })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200, line: 276 },
      children: [new TextRun({ text: `Şekil ${n}. `, bold: true, font: FONT, size: 22 }), ...kosular(baslik, { size: 22 })] }),
  ];
}

// ---------------- tablo ----------------
const INCE = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const KENAR = { top: INCE, bottom: INCE, left: INCE, right: INCE };
function tablo(ad, baslik, basliklar, satirlar, genislikler, o = {}) {
  const top = genislikler.reduce((a, b) => a + b, 0);
  const boy = o.boy ?? 20;
  const hucre = (s, kalin, w, golge) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: KENAR, margins: { top: 50, bottom: 50, left: 80, right: 80 },
    shading: golge ? { type: ShadingType.CLEAR, fill: "E7E6E6", color: "auto" } : undefined,
    children: String(s).split("\n").map((satir) => new Paragraph({ spacing: { line: 240, after: 0 }, alignment: AlignmentType.LEFT,
      children: kosular(satir, { size: boy, bold: kalin || undefined }) })),
  });
  const n = tabloNo(ad);
  return [
    new Paragraph({ keepNext: true, spacing: { before: 160, after: 80, line: 276 }, alignment: AlignmentType.LEFT,
      children: [new TextRun({ text: `Tablo ${n}. `, bold: true, font: FONT, size: 22 }), ...kosular(baslik, { size: 22 })] }),
    new Table({ width: { size: top, type: WidthType.DXA }, columnWidths: genislikler, rows: [
      new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, true, genislikler[i], true)) }),
      ...satirlar.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => hucre(c, false, genislikler[i], false)) })),
    ] }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}
function kod(satirlar, baslik) {
  // kod parcasi: Consolas 10 pt, tek satir araligi
  return [
    new Paragraph({ keepNext: true, spacing: { before: 120, after: 60, line: 276 },
      children: [new TextRun({ text: baslik.split(". ")[0] + ". ", bold: true, font: FONT, size: 22 }), new TextRun({ text: baslik.split(". ").slice(1).join(". "), font: FONT, size: 22 })] }),
    ...satirlar.map((s, i) => new Paragraph({ spacing: { line: 240, after: 0, before: 0 }, keepNext: i < satirlar.length - 1, keepLines: true,
      shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
      children: [new TextRun({ text: s || " ", font: "Consolas", size: 20 })] })),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

// ============================================================================
// SEKIL VE TABLO SIRASI (belgedeki gorunus sirasi)
["blok", "karar", "devre", "kutu", "foto", "panel_genel", "panel_dugum", "olcum_grafik"].forEach(sekilNo);
["benzer", "bilesen", "bayrak", "kutuphane", "senaryo", "sonuc", "coap", "ek_pin", "ek_kod", "kalite_test"].forEach(tabloNo);

// ============================================================================
// KAPAK
const kapakSat = (s, boy = 24, kalin = false, after = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after, line: 360 },
  children: kosular(s, { size: boy, bold: kalin || undefined }) });
const bilgiSatiri = (etiket, deger) => new TableRow({ children: [
  new TableCell({ width: { size: 3200, type: WidthType.DXA }, borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
    children: [new Paragraph({ children: [new TextRun({ text: etiket, bold: true, font: FONT })] })] }),
  new TableCell({ width: { size: 5872, type: WidthType.DXA }, borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
    children: [new Paragraph({ children: kosular(deger) })] }),
] });
const kapak = [
  kapakSat("T.C.", 28, true), kapakSat("BİTLİS EREN ÜNİVERSİTESİ", 28, true), kapakSat("MÜHENDİSLİK-MİMARLIK FAKÜLTESİ", 26, true),
  kapakSat("BİLGİSAYAR MÜHENDİSLİĞİ BÖLÜMÜ", 26, true, 600),
  kapakSat("BMU1319 NESNELERİN İNTERNETİ", 26, true), kapakSat("2026-2027 GÜZ YARIYILI", 24, false), kapakSat("DÖNEM PROJESİ RAPORU", 26, true, 900),
  kapakSat("ESP32 Sensör Ağında CoAP ile Komşu Onaylı Kademeli Alarm:", 30, true),
  kapakSat("Düşük Maliyetli Orman Yangını Erken Tespit Sistemi", 30, true, 1200),
  new Table({ width: { size: 9072, type: WidthType.DXA }, columnWidths: [3200, 5872], rows: [
    bilgiSatiri("Öğrenci Adı Soyadı", "Abdullah Emre BÜYÜKDERE"),
    bilgiSatiri("Öğrenci No", "[[Öğrenci numarası]]"),
    bilgiSatiri("Grup Adı", "[[Grup adı (bireysel ise bu satır silinir)]]"),
    bilgiSatiri("Grup Üyeleri", "[[Varsa diğer üyelerin adı soyadı ve numarası]]"),
    bilgiSatiri("Dersin Öğretim Elemanı", "Dr. Öğr. Üyesi Özlem ŞEKER"),
    bilgiSatiri("Teslim Tarihi", "[[Teslim tarihi]]"),
  ] }),
];

// ============================================================================
// OZET + ICINDEKILER
const ozet = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: "ÖZET", bold: true, size: 28, font: FONT })] }),
  P("Bu projede orman yangınlarının başlangıç evresinde fark edilmesi amacıyla düşük maliyetli bir nesnelerin interneti (IoT) sistemi geliştirilmiştir. Sistem; DHT22 sıcaklık-nem sensörü, gaz sensörü ve kızılötesi alev sensörü bulunan iki ESP32 düğümünden, bir ESP32-CAM kamerasından ve bilgisayarda çalışan bir sunucu ile web panelinden oluşmaktadır. Düğümler Wi-Fi üzerinde Kısıtlı Uygulama Protokolü (CoAP) ile haberleşmekte, şüphe durumunda komşu düğümü sorgulayarak onay sayısına göre kademeli alarm üretmektedir. Sunucu ham ve işlenmiş veriyi ayrı tutmakta, bayat ve yanlış veriyi kalite bayraklarıyla işaretlemektedir. Testlerde seri bağlantı üzerinden 21 ölçüm kayıpsız ve medyan 41,5 ms gecikmeyle alınmış, CoAP ile gönderilen 1000 iletinin tamamı kaydedilmiş ve kalite denetimi 11 senaryonun tamamında doğru sonuç vermiştir. Alev sensörü kararlı çalışmış, DHT22 ve Deneyap gaz modülünde kararsız okumalar gözlenmiştir. İki düğümün birlikte çalıştığı ağ testi henüz yapılamamıştır."),
  new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.JUSTIFIED, children: [new TextRun({ text: "Anahtar Kelimeler: ", bold: true, font: FONT }),
    new TextRun({ text: "Nesnelerin interneti, orman yangını erken tespiti, ESP32, CoAP, kablosuz sensör ağı", font: FONT })] }),
  SAYFA(),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: "İÇİNDEKİLER", bold: true, size: 28, font: FONT })] }),
  new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }),
];

// ============================================================================
// 1. GIRIS
const giris = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "1. GİRİŞ", font: FONT })] }),
  H2("1.1. Nesnelerin İnterneti ve Uygulama Alanı"),
  P("Nesnelerin interneti (IoT, Internet of Things), algılayıcı ve eyleyici donanıma sahip cihazların bir ağ üzerinden veri alışverişi yaparak çevrelerindeki olayları izlemesine ve bu olaylara tepki vermesine olanak tanıyan sistemlerdir. Bu sistemler genellikle algılama, haberleşme, veri işleme ve uygulama katmanlarından oluşur. Bu proje, IoT'nin yaygın uygulama alanlarından biri olan çevre izleme kapsamında orman yangınlarının erken tespitine yöneliktir."),
  P("Orman yangınlarının tespitinde uydu görüntüleri, gözetleme kuleleri ve kameralar ile yere yerleştirilen sensör ağları birlikte kullanılmaktadır. Görüntülemeye dayalı yöntemler görüş hattına bağlı olduğundan geç tepki verebilmekte, yer sensör ağları ise sıcaklık, nem ve gaz değişimlerini yangın bölgesinde sürekli ölçebilmektedir {c:chan}."),
  H2("1.2. Problem"),
  P("Yangına müdahalenin başarısı, yangının başlangıç evresinde fark edilmesine bağlıdır. Literatürde yangın merkezinin tehditten en geç 6 dakika içinde haberdar olması gerektiği belirtilmekte {c:aslan}, Portekiz yangın otoritelerinin ise tutuşmadan ekiplerin uyarılmasına kadar en çok 15 dakikalık bir süre öngördüğü aktarılmaktadır {c:brito}. Düşük maliyetli yer sensörleri bu süreyi kısaltma potansiyeli taşımakla birlikte ürettikleri yanlış alarmlar sahada kullanımlarını sınırlamaktadır. Örneğin sabit eşiklerle karar veren LoRa tabanlı bir prototipte, rüzgâr düğümün aksi yönünde estiğinde duman değerinin eşiğe ulaşmadığı ve yangın durumunun oluşmadığı gözlenmiştir {c:sulaiman}."),
  P("Projede ele alınan problem şöyle özetlenebilir: Tek bir düğümün tek bir ölçüme dayanarak verdiği karar hem yanlış alarma hem de kaçırılan olaylara açıktır. Ayrıca düşük maliyetli sensörlerden gelen verinin zaman damgasının güvenilir olması ve bayat ya da hatalı ölçümlerin karar sürecinden ayıklanması gerekmektedir."),
  H2("1.3. Amaç ve Beklenen Fayda"),
  P("Projenin amacı, birden çok ölçüte ve komşu düğümün gözlemine dayanarak kademeli alarm üreten, ESP32 tabanlı ve CoAP ile haberleşen düşük maliyetli bir orman yangını erken tespit sisteminin ilk prototipini gerçekleştirmek ve test etmektir. Proje kapsamında ders tarafından beklenen en az kapsam şu şekilde karşılanmıştır:"),
  MADDE("Her düğümde üç sensörden (sıcaklık-nem, gaz, alev) veri okunmaktadır."),
  MADDE("Veri ESP32 üzerinde işlenmekte, ölçütler ve şüphe durumu düğümde hesaplanmaktadır."),
  MADDE("Veri Wi-Fi üzerinde CoAP ile komşu düğüme ve sunucuya, ayrıca USB seri bağlantı ile bilgisayara iletilmektedir."),
  MADDE("Veri bir web paneli üzerinde canlı olarak izlenmektedir."),
  MADDE("Eşik aşıldığında düğümdeki LED yanmakta, kök düğüme alarm iletilmekte ve panelde uyarı gösterilmektedir."),
  P("Beklenen fayda, düşük maliyetli donanımla yanlış alarmı azaltan bir karar yapısının denenebilmesi ve sonraki saha deneyleri için güvenilir, etiketli bir veri altyapısının hazırlanmasıdır. Bu ders projesi, aynı konuda hazırlanan TÜBİTAK 2209-A araştırma önerisinin ilk prototip aşaması olarak yürütülmüştür."),
];

// ============================================================================
// 2. BENZER CALISMALAR
const benzerMetin = [
  H1("2. BENZER ÇALIŞMALAR"),
  P("Bu bölümde orman yangını tespitinde sensör ağı, haberleşme ve karar yöntemlerini ele alan on bir çalışma incelenmiştir. Çalışmalar kullanılan donanım, haberleşme protokolü, yöntem, test ortamı ve sonuç açısından {t:benzer}'de karşılaştırılmıştır."),
  P("Krishnamachari ve Iyengar, sensör hatalarının düğümler arasında ilişkisiz, gerçek olayların ise uzamsal olarak ilişkili olduğu varsayımıyla komşu düğümlerin çoğunluk kararına dayanan dağıtık bir algoritma önermiştir. Kuramsal analiz ve benzetimle değerlendirilen yöntemde düğümlerin %10'u hatalıyken hataların %85-95'inin düzeltilebildiği gösterilmiştir {c:krish}. Aslan, kümeli bir kablosuz sensör ağında küme başının alt düğümlerden gelen verileri karşılaştırdığı bir çerçeve önermiş ve yalnızca benzetim ortamında sınamıştır {c:aslan}."),
  P("Brito ve arkadaşları, 10 LoRaWAN düğümünü gerçek ateş denemelerinde değerlendirmiş, düğümdeki ön filtre 0,73 doğruluk vermiş ve nihai karar bulut sunucusuna bırakılmıştır {c:brito}. Ramadan ve arkadaşları, 50 m aralıklı dokuz LoRaWAN düğümünde sabit sensör eşikleri kullanmış, aynı düğümden art arda üç uyarı alındığında bir insansız hava aracını (İHA) görevlendirerek yangını kamera görüntüsüyle doğrulamıştır {c:ramadan}."),
  P("Khan ve arkadaşları, düğümleri iletişim, veri, enerji ve komşu önerisine göre puanlayan bir güven modeli önermiş, yangın kararını baz istasyonundaki makine öğrenmesi modeline bırakmış ve sistemi Arduino Nano ile nRF24L01 tabanlı bir prototipte sınamıştır {c:khan}. Madhu ve Joshi, ESP-NOW ile haberleşen beş ESP32 düğümünde yangın riskini küme başında çalışan TinyML (mikrodenetleyicide makine öğrenmesi) modeliyle sınıflandırmış, sistemi 10 m × 10 m'lik açık alanda gerçek yangın olmadan denemiştir {c:madhu}. Sulaiman ve arkadaşları, Arduino, ESP32 ve LoRa tabanlı prototiplerinde sıcaklık, nem ve duman ölçümlerine sabit eşikler uygulamıştır {c:sulaiman}."),
  P("Kizilkaya ve arkadaşları, skaler sensörler ile kamera düğümlerini hiyerarşik olarak birleştirmiş, ağın kenarındaki cihazlarda hafif bir evrişimli sinir ağı (CNN) çalıştırmıştır. Gerçek deney ortamı ve benzetimle yapılan değerlendirmede yaklaşık %98 doğruluk ve yaklaşık %30 enerji tasarrufu bildirilmiştir {c:kizil}. Aynı grubun sensör ağı, kamera ağı ve İHA katmanlarından oluşan sonraki çalışmasında, gerçek sensör ağı deneylerinde %97 paket teslim oranı ve 144,39 ms gecikme ölçülmüştür {c:abuali}."),
  P("Abilasha ve Karthikeyan, yangın uyarılarının tıkanıklık nedeniyle gecikebildiğini belirterek IEEE 802.11af tabanlı bilişsel radyo sensör ağında öncelik yönetimi önermiş ve benzetimle değerlendirmiştir {c:abilasha}. Salaria ve Singh, orman parametrelerine göre sensör yerleşimi öneren, yapay arı kolonisi algoritmasına dayalı bir yöntem geliştirmiştir {c:salaria}. Rajendran ve Chenniappan ise yinelenen ölçüm ve iletimin düğüm enerjisini ve bant genişliğini tükettiğini belirtmektedir {c:rajendran}."),
];
const benzerTablo = tablo("benzer", "Benzer çalışmaların karşılaştırılması",
  ["Kaynak / Yıl", "Uygulama alanı", "Donanım / Sensör", "Protokol", "Yöntem", "Test ortamı", "Sonuç", "Projemizden farkı"],
  [
    ["{c:krish} 2004", "Olay bölgesi tespiti (genel)", "Genel sensör ağı modeli", "Belirtilmemiş", "Komşu çoğunluğuyla dağıtık Bayes kararı", "Kuramsal analiz, benzetim", "%10 hatalı düğümde hataların %85-95'i düzeltilmiş", "Gerçek donanım yok; projede komşu onayı ESP32 üzerinde uygulanmıştır"],
    ["{c:aslan} 2010", "Orman yangını", "Kümeli sensör ağı modeli", "Belirtilmemiş", "Küme başında veri karşılaştırma", "Benzetim", "Çerçeve önerisi, en az 6 dk bildirim hedefi", "Karar küme başında; projede düğümler arasıdır"],
    ["{c:brito} 2023", "Orman izleme", "10 düğüm, sıcaklık, nem, gaz", "LoRaWAN", "Düğümde ön filtre, bulutta karar", "Gerçek ateş denemeleri", "Ön filtre 0,73 doğruluk, 0,50 olası yanlış uyarı", "Karar bulutta; projede merkezden bağımsızdır"],
    ["{c:ramadan} 2024", "Orman yangını", "9 düğüm, İHA, kamera", "LoRaWAN", "Düğümde sabit eşik, İHA ile doğrulama", "Gerçek donanım", "Art arda 3 uyarıda İHA görüntüsüyle doğrulama", "Doğrulama İHA ile; projede komşu düğümle"],
    ["{c:khan} 2025", "Orman yangını", "Arduino Nano, nRF24L01, GSM", "nRF24L01, GSM", "Güven puanı ve makine öğrenmesi", "Prototip ve görüntü veri setleri", "Baz istasyonunda karar", "Komşu yalnızca güven puanında; alarm onayı yok"],
    ["{c:madhu} 2025", "Orman yangını", "5 ESP32 düğümü", "ESP-NOW", "Küme başında TinyML", "10 m × 10 m açık alan, yangınsız", "Risk sınıflandırması", "IP tabanlı değil; projede CoAP istek-yanıtı vardır"],
    ["{c:sulaiman} 2025", "Orman yangını", "Arduino, ESP32, DHT, duman", "LoRa", "Tek düğümde sabit eşik", "Prototip testleri", "Rüzgâr aksi yöndeyken duman eşiği aşılmamış", "Tek ölçüt, tek düğüm; projede 4 ölçüt ve komşu onayı"],
    ["{c:kizil} 2022", "Orman yangını", "Skaler sensör + kamera düğümü", "Sensör ağı", "Hiyerarşik yapı, kenarda hafif CNN", "Gerçek deney ortamı, benzetim", "%98 doğruluk, ~%30 enerji tasarrufu", "Görüntü odaklı; projede kamera ikincil doğrulamadır"],
    ["{c:abuali} 2026", "Orman yangını", "Sensör ağı, kamera, İHA, Raspberry Pi 5", "Sensör ağı", "Üç katmanlı, kenarda makine öğrenmesi", "Gerçek sensör ağı, benzetim", "%97 teslim oranı, 144,39 ms gecikme", "İHA ve büyük model gerekir; proje düşük maliyetlidir"],
    ["{c:abilasha} 2025", "Yangın uyarısı iletimi", "Bilişsel radyo sensör ağı", "IEEE 802.11af", "Uyarlanır öncelik yönetimi", "Benzetim", "Uyarıların öncelikli iletimi", "Benzetim; projede gerçek donanım ve CoAP"],
    ["{c:salaria} 2025", "Orman yangını", "Sensör yerleşim modeli", "Belirtilmemiş", "Geliştirilmiş yapay arı kolonisi", "Algoritma karşılaştırması", "Kapsamayı artıran yerleşim", "Yerleşim konusu; projede karar ve iletim"],
  ], [1150, 1350, 1800, 1250, 1950, 1700, 2300, 2500], { boy: 18 });
const benzerSon = [
  P("{t:benzer}'de görüldüğü üzere incelenen çalışmalarda alarm kararı çoğunlukla tek düğümde, küme başında, baz istasyonunda ya da bulutta verilmektedir. Düğümlerin birbirini doğrulaması fikri yalnızca kuramsal ve benzetim çalışmalarında yer almaktadır {c:krish,aslan}. Bu projenin farkı, alarm kararının merkeze bağımlı olmadan düğümler arasında, CoAP üzerinden komşunun durumunu sorgulayarak verilmesi, onay sayısına göre kademelendirilmesi ve bu yapının düşük maliyetli ESP32 donanımı üzerinde gerçekleştirilmesidir. Ayrıca sunucu tarafında ham ve işlenmiş verinin ayrı tutulması ve bayat ya da yanlış verinin bayraklarla işaretlenmesi incelenen çalışmalarda ayrıntılı olarak ele alınmamıştır."),
];

// ============================================================================
// 3. SISTEM TASARIMI
const tasarim = [
  H1("3. SİSTEM TASARIMI"),
  H2("3.1. Sistem Mimarisi"),
  P("Sistem, derste işlenen dört katman üzerine kurulmuştur. Sistemin blok diyagramı {s:blok}'de verilmiştir. Algılama katmanında iki sensör düğümü (N1 ve N2) ile bir ESP32-CAM kamerası bulunmaktadır. Haberleşme katmanında N1 düğümü bir Wi-Fi erişim noktası kurmakta, N2 bu ağa istemci olarak bağlanmaktadır. Düğümler kendi aralarında ve sunucuyla CoAP ile haberleşmektedir. Veri işleme katmanı bilgisayarda çalışan Python sunucusundan, uygulama katmanı ise web panelinden oluşmaktadır."),
  ...sekil("blok", "blok.png", "Sistemin blok diyagramı", 13),
  H2("3.2. Bileşenler ve Seçim Gerekçeleri"),
  P("Kullanılan bileşenler, görevleri ve seçim gerekçeleri {t:bilesen}'de özetlenmiştir. Araştırma önerisinde SHT31 sıcaklık-nem ve SGP41 gaz sensörleri öngörülmüş olmakla birlikte ilk prototipte eldeki DHT22, MQ-2 ve Deneyap gaz modülleri kullanılmıştır. Düğüm yazılımı da ESP-IDF yerine Arduino çekirdeğiyle geliştirilmiştir."),
  ...tablo("bilesen", "Uygulama bileşenleri",
    ["Bileşen", "Seçilen teknoloji", "Görevi", "Gerekçe"],
    [
      ["Sıcaklık-nem sensörü", "DHT22 (AM2302)", "Sıcaklık artış hızı ve nem düşüş hızı ölçütleri", "Tek veri hattı, -40...80 °C aralık, düşük maliyet {c:dht22}"],
      ["Gaz sensörü", "N1: MQ-2, N2: Deneyap gaz modülü", "Yanma gazları ve duman artışı", "Duman ve yanıcı gazlara duyarlı, analog çıkış {c:mq2}"],
      ["Alev sensörü", "Kızılötesi alev modülü (analog çıkış)", "Görüş hattındaki alevin algılanması", "Yakın mesafede tamamlayıcı kanıt"],
      ["Mikrodenetleyici", "ESP32 DevKit (30 pin)", "Ölçüm, ölçüt hesabı, karar, haberleşme", "Tümleşik Wi-Fi, iki çekirdek, 12 bit ADC {c:esp32ds}"],
      ["Kamera", "ESP32-CAM (OV2640)", "Görsel doğrulama için yayın ve fotoğraf", "Düşük maliyetli, Wi-Fi'li kamera kartı"],
      ["Protokol", "Wi-Fi + CoAP (UDP 5683), USB seri", "Düğüm-düğüm ve düğüm-sunucu iletimi", "Aracısız doğrudan iletişim, GET ile durum sorgusu, CON/NON ayrımı {c:shelby}"],
      ["Veri işleme", "Düğümde kural tabanlı karar, sunucuda kalite denetimi", "Şüphe, alarm düzeyi, veri bayrakları", "Açıklanabilir ve düşük işlem gücüyle çalışır"],
      ["Veri saklama", "JSONL (ham) + SQLite (işlenmiş)", "Ham kaydın korunması, sorgulanabilir veri", "Kurulum gerektirmez, tek dosya"],
      ["Arayüz", "Web paneli (React) + FastAPI", "Canlı izleme, grafik, olay ve kalite görünümü", "Tarayıcıdan erişim, WebSocket ile anlık güncelleme {c:fastapi}"],
    ], [1700, 2100, 2500, 2772]),
  P("Haberleşme protokolü olarak CoAP'ın seçilmesinin üç gerekçesi vardır. MQTT (Message Queuing Telemetry Transport) iletileri merkezî bir aracı (broker) üzerinden dağıtırken CoAP düğümler arasında doğrudan iletişime olanak tanır; bu, kararın merkeze bağımlı olmadan verilmesi hedefiyle örtüşmektedir. CoAP'ın istek-yanıt modeli sayesinde bir düğüm komşusunun /state kaynağını GET isteğiyle sorgulayabilir; ESP-NOW ise IP tabanlı değildir ve standart bir istek-yanıt modeli sunmaz {c:madhu}. Son olarak CoAP onaylı (CON) ve onaysız (NON) ileti türlerini ayırt eder {c:shelby,akpakwu}: düzenli ölçümler NON, alarmlar yeniden gönderimli CON iletilerle taşınmaktadır. CoAP'ın kısıtlı cihazlar arasında uzaktan denetimde kullanıldığı çalışmalar da bulunmaktadır {c:sarkar}."),
  P("Analog sensörler ESP32'nin ADC1 birimine bağlı GPIO34 ve GPIO35 pinlerine bağlanmıştır. ESP32'de ADC2 birimi Wi-Fi sürücüsü tarafından kullanıldığından Wi-Fi etkinken güvenilir biçimde okunamamaktadır {c:espadc}."),
  H2("3.3. Veri Akışı"),
  P("Sistemin veri akışı adım adım şu şekildedir:"),
  SIRALI("Düğüm her saniye gaz ve alev girişlerini, 10 s'de bir DHT22'yi okur. Açılışta gaz ve alev taban değerleri ölçülür, gaz sensörünün ilk 180 s'lik ölçümleri ısınma olarak işaretlenir."),
  SIRALI("Dört ölçüt hesaplanır: sıcaklık artış hızı, nem düşüş hızı, gazın tabana göre artışı ve alev geriliminin tabana göre düşüşü."),
  SIRALI("Ölçüm; düğüm kimliği, açılış numarası (boot), sıra numarası (seq), çalışma süresi (ms) ve UTC zaman damgası (ts) ile JSON (JavaScript Object Notation) iletisine dönüştürülür."),
  SIRALI("N2 ölçümünü N1'e CoAP NON POST /sens ile gönderir. N1 kendi ve komşusunun ölçümlerini seri porta \"VERI {json}\" satırı olarak yazar ve sunucuya CoAP ile iletir."),
  SIRALI("Şüphe oluşursa düğüm komşusunun /state kaynağını sorgular, aldığı yanıta göre alarm düzeyini belirler. Orta ve yüksek düzeyde kök düğüme CON /alarm iletisi gönderilir, olay \"OLAY {json}\" satırı olarak yazılır."),
  SIRALI("Sunucu gelen her satırı önce değiştirmeden günlük ham dosyaya yazar, ardından kalite denetiminden geçirip SQLite veritabanına kaydeder."),
  SIRALI("Sunucu dakikada bir kök düğüme UTC saatini gönderir (seri portta Z<utc>, CoAP'ta PUT /zaman). Saat gelmeden alınan ölçümlerin zamanı sonradan düzeltilir."),
  SIRALI("İşlenmiş ölçüm ve olaylar WebSocket ile panele anında gönderilir, panel ayrıca 5 s'de bir durum özetini yeniler."),
  H2("3.4. Karar Yöntemi"),
  P("Düğümdeki karar akışı {s:karar}'de gösterilmiştir. Son 30 s içinde dört ölçütten en az ikisi aşıldığında düğüm şüpheli duruma geçer ve komşusunun /state kaynağını sorgular. Komşu son 120 s içinde kendisi de şüphe yaşadıysa onay verir. Onay sayısı m ile gösterildiğinde m = 0 için düşük, m = 1 için orta, m ≥ 2 için yüksek düzeyde alarm üretilir. Üç ya da dört ölçüt aynı anda aşılırsa komşu onayı beklenmeden orta düzeye geçilir. Komşuya 15 s içinde ulaşılamazsa sistem güvenli tarafta kalarak orta düzeyde alarm verir. İki düğümlü prototipte bir düğümün en çok bir komşusu olduğundan yüksek düzey oluşmamaktadır."),
  ...sekil("karar", "karar.png", "Düğümdeki komşu onaylı kademeli alarm kararı", 13.5),
  H2("3.5. Veri Katmanları ve Kalite Denetimi"),
  P("Ham veri ile işlenmiş veri ayrı tutulmaktadır. Ham dosyaya her satır geliş zamanı ve kaynağıyla birlikte değiştirilmeden yazılır. Veritabanındaki her ölçüm satırı, ham dosyadaki satır numarasını ve işleme sürümünü taşıdığından gerektiğinde ham kayıttan yeniden üretilebilir. Kalite denetiminde kullanılan bayraklar {t:bayrak}'de verilmiştir. Bayraklı ölçümler silinmemekte, alarm kararı ve ileride yapılacak model eğitimi sırasında ayıklanmaktadır."),
  ...tablo("bayrak", "Sunucudaki veri kalitesi bayrakları",
    ["Bayrak", "Tür", "Koşul"],
    [
      ["GEC", "Bayat", "Geliş zamanı ile ölçüm zaman damgası arasındaki fark 30 s'den büyük"],
      ["TEKRAR", "Bayat", "Aynı açılışta aynı ya da daha küçük sıra numarası"],
      ["SIKISMIS", "Bayat", "DHT22 değerleri 10 dk boyunca hiç değişmemiş"],
      ["EKSIK", "Yanlış", "Sıcaklık ya da nem okunamamış (DHT22 hatası)"],
      ["ARALIK_DISI", "Yanlış", "Sıcaklık -40...80 °C ya da nem %0...100 dışında"],
      ["KABLO_SUPHESI", "Yanlış", "Analog giriş 60 s boyunca 30 mV altında ya da 3100 mV üstünde"],
      ["SICRAMA", "Yanlış", "15 s içindeki iki ölçüm arasında 5 °C'den büyük sıcaklık farkı"],
      ["ARALIK", "Bilgi", "Sıra numarasında atlama (kayıp ileti)"],
      ["SAATSIZ", "Bilgi", "Düğümün saati henüz ayarlanmamış; saat öğrenilince düzeltilir"],
      ["ISINMA", "Bilgi", "Gaz sensörü ısınma süresinde"],
    ], [2000, 1300, 5772]),
];

// ============================================================================
// 4. UYGULAMA
const uygulama = [
  H1("4. UYGULAMA"),
  H2("4.1. Donanım ve Devre Bağlantıları"),
  P("Düğümün devre bağlantıları {s:devre}'te verilmiştir. DHT22 veri hattı GPIO4'e, alev sensörünün analog çıkışı GPIO35'e, gaz sensörünün analog çıkışı GPIO34'e bağlanmıştır. MQ-2 sensörünün ısıtıcısı 5 V ile beslendiğinden analog çıkışı 0-5 V aralığında olabilmektedir. Bu nedenle çıkış 10 kΩ ve 20 kΩ dirençlerden oluşan bir gerilim bölücüden geçirilerek ESP32'nin 3,3 V'luk giriş sınırının altına indirilmiştir. Deneyap gaz modülü 3,3 V ile beslendiğinden doğrudan bağlanmıştır. Durum göstergesi olarak kart üzerindeki GPIO2'ye bağlı mavi LED kullanılmıştır. Tüm pin bağlantıları Ek-1'de verilmiştir."),
  ...sekil("devre", "devre.png", "Sensör düğümünün devre bağlantı şeması", 13.5),
  P("Düğümler için 3B yazıcıyla basılmak üzere havalandırma yarıklı bir kutu tasarlanmıştır ({s:kutu}). Kutuda gaz sensörünün bulunduğu bölme, ısınan bileşenlerin sıcaklık ölçümünü etkilememesi için DHT22 bölmesinden ayrılmıştır. Kutunun gövde, ön kapak ve arka plaka parçaları STL dosyaları olarak hazırlanmıştır. Prototip devrenin fotoğrafı {s:foto}'te verilmiştir."),
  ...sekil("kutu", "kutu.png", "Sensör düğümü kutusunun 3B tasarımı: montajlı, patlatılmış ve kapaksız görünüm", 13),
  ...yerTutucuSekil("foto", "Prototip sensör düğümünün devre fotoğrafı", "[Buraya kurulan devrenin fotoğrafı eklenecek: ESP32, DHT22, alev ve gaz sensörlerinin bağlı olduğu düğüm]"),
  H2("4.2. Gömülü Yazılım"),
  P("Düğüm yazılımı Arduino IDE 2 ve arduino-cli ile, Espressif ESP32 Arduino çekirdeği üzerinde geliştirilmiştir. Kullanılan kütüphaneler {t:kutuphane}'te verilmiştir. Her iki düğümde aynı kod çalışmakta, yalnızca düğüm numarası ve gaz modülü ayarı farklıdır."),
  ...tablo("kutuphane", "Yazılım geliştirme ortamı ve kullanılan kütüphaneler",
    ["Katman", "Ortam / kütüphane", "Kullanım amacı"],
    [
      ["Düğüm", "Arduino IDE 2, arduino-cli, ESP32 Arduino çekirdeği", "Derleme ve karta yükleme"],
      ["Düğüm", "DHT sensor library (Adafruit)", "DHT22 okuma"],
      ["Düğüm", "CoAP simple library (H. Niisato)", "CoAP sunucu ve istemci"],
      ["Düğüm", "WiFi, WiFiUdp, Preferences (çekirdek)", "Erişim noktası, UDP, açılış sayacı"],
      ["Sunucu", "Python 3.14, pyserial 3.5", "Seri port okuma, saat komutu"],
      ["Sunucu", "aiocoap", "CoAP sunucusu (/sens, /olay) ve PUT /zaman {c:aiocoap}"],
      ["Sunucu", "FastAPI, uvicorn, SQLite", "REST API, WebSocket, veritabanı"],
      ["Panel", "React 19, Vite, Tailwind CSS, shadcn/ui", "Arayüz bileşenleri"],
      ["Panel", "Recharts, Three.js / React Three Fiber", "Zaman grafikleri, 3B saha haritası"],
    ], [1300, 3600, 4172]),
  P("Kod 1'de komşudan gelen yanıta göre alarm düzeyinin belirlendiği işlev verilmiştir. m değeri onaylayan komşu sayısını, -1 ise komşuya ulaşılamadığını göstermektedir."),
  ...kod([
    "void onaySonucu(int m) {",
    "  sorguVar = false;",
    "  if (!suphe && !sonPenceredeSuphe()) {",
    "    ardisikSuphe = 0; duzeyGec(NORMAL, \"suphe bitti\"); return;",
    "  }",
    "  if (m >= 2) duzeyGec(YUKSEK, \"iki komsu onayladi\");",
    "  else if (m == 1) duzeyGec(ORTA, \"komsu onayladi\");",
    "  else if (!suphe) duzeyGec(NORMAL, \"suphe bitti\");",
    "  else if (m < 0) duzeyGec(ORTA, \"komsuya ulasilamadi\");",
    "  else if (olcutSayisi >= 3) duzeyGec(ORTA, \"3 olcut asildi\");",
    "  else if (ardisikSuphe >= 3) duzeyGec(ORTA, \"art arda 3 suphe\");",
    "  else duzeyGec(DUSUK, \"komsu onaylamadi\");",
    "}",
  ], "Kod 1. Komşu onayına göre alarm düzeyinin belirlenmesi (ag_test_N1_mq2.ino)"),
  P("Düğümde beş CoAP kaynağı vardır: ölçümler için /sens, son 120 s içindeki şüpheyi bildiren /state, kök düğüme onaylı iletilen /alarm, yaşam sinyali için /health ve saat ayarı için /zaman. Yanıtsız onaylı istekler 1, 2, 4 ve 8 s aralıklarla yinelenmekte, 15 s sonunda komşuya ulaşılamadığı kabul edilmektedir. Kart üzerindeki LED normal durumda sönük, şüphe ve düşük düzeyde yanıp sönen, orta ve yüksek düzeyde sürekli yanan bir uyarı göstergesidir."),
  H2("4.3. Sunucu Yazılımı"),
  P("Sunucu Python ile yazılmıştır. Seri kaynak, kök düğümün USB bağlantısını kartı yeniden başlatmadan açmakta, bağlantı koptuğunda 3 s'de bir yeniden denemektedir. CoAP alıcısı aiocoap kütüphanesiyle /sens ve /olay kaynaklarını sunmaktadır. Gelen her ileti önce ham dosyaya yazılmakta, ardından kalite denetiminden geçirilmektedir. Sıra numarası ve zaman damgasına göre bayat veri bayraklarının üretildiği kod parçası Ek-4'te (Kod 2) verilmiştir."),
  P("Sunucu panel için REST (Representational State Transfer) uç noktaları (/api/durum, /api/olcum, /api/olaylar, /api/kalite) ve bir WebSocket kanalı sunmaktadır. Kart bağlı değilken arayüzün geliştirilebilmesi için yapay veri üreten bir demo kaynağı yazılmıştır. Demo verisi ayrı bir klasöre kaydedilmekte ve panelde \"DEMO VERİSİ\" etiketiyle gösterilmektedir."),
  H2("4.4. Web Paneli"),
  P("Web paneli tarayıcıda çalışmakta ve beş sayfadan oluşmaktadır. Genel bakış sayfasında ({s:panel_genel}a) üstte genel sistem durumu ve düğümlerin temsilî konumlarını gösteren 3B saha haritası, altında ölçüm, çevrimiçi düğüm, veri kaybı ve son alarm özetleri, düğüm kartları, son 60 dakikanın gaz grafiği ve son olaylar yer almaktadır. Haritada düğüm rengi alarm düzeyini, düğüm çevresindeki halka şüpheyi, düğüm üzerindeki duman ise orta ve yüksek düzeyi göstermektedir. Harita 3B ve üstten görünüm arasında değiştirilebilmektedir. Orta ya da yüksek düzey oluştuğunda üst şerit turuncuya dönmekte, ilgili düğüm kartı çerçevelenmekte ve durum başlığı \"Alarm\" olarak değişmektedir ({s:panel_genel}b)."),
  ...ikiliSekil("panel_genel", "panel_genel.png", "panel_alarm.png", "(a) normal durum", "(b) alarm durumu", "Web paneli genel bakış sayfası (demo verisi)"),
  P("Düğüm sayfasında ({s:panel_dugum}a) üstte kayıtlı düğümlerin son ölçümlerini içeren bir tablo, altında seçilen düğümün dört ölçümü ayrı grafiklerde gösterilmekte, şüphe ve alarm süreleri grafik üzerinde renkli alanlarla işaretlenmektedir. Olaylar sayfasında açılış, saat ayarı, düzey değişimi ve alarm olayları türe, düğüme ve zaman aralığına göre süzülebilen bir tabloda listelenmektedir. Veri kalitesi sayfasında ({s:panel_dugum}b) her düğüm için gelen ileti, kayıp ileti, geçerli veri oranı, yeniden başlama sayısı, gecikme ve bayrak dağılımı verilmektedir."),
  ...ikiliSekil("panel_dugum", "panel_dugum.png", "panel_kalite.png", "(a) düğüm ayrıntısı", "(b) veri kalitesi", "Web panelinin düğüm ve veri kalitesi sayfaları (demo verisi)"),
  P("ESP32-CAM kamerası test yazılımıyla kendi erişim noktasını kurmakta, 81 numaralı bağlantı noktasından canlı yayın ve anlık fotoğraf sunmaktadır. Panelin kamera sayfası, sunucu kamera adresiyle başlatıldığında bu yayını göstermektedir."),
];

// ============================================================================
// 5. TEST SENARYOLARI
const testler = [
  H1("5. TEST SENARYOLARI"),
  P("Donanım testleri 16 Aralık 2026'da oda koşullarında, N2 düğümü bilgisayara USB ile bağlıyken yapılmış ve sunucu gelen ölçümleri ham dosyaya kaydetmiştir. Yazılım testleri aynı bilgisayarda sunucu kodu üzerinde olcum_testleri.py betiğiyle yürütülmüştür. Bu testlerde CoAP iletileri bilgisayarın kendi ağ arayüzü (127.0.0.1) üzerinden gönderildiğinden ölçülen süreler kablosuz ağ gecikmesini içermemektedir. Kamera testi 14 Aralık 2026'da yapılmıştır. Senaryolar {t:senaryo}'te verilmiştir."),
  ...tablo("senaryo", "Test senaryoları",
    ["No", "Senaryo", "Giriş koşulu", "Beklenen çıktı", "Ölçüt"],
    [
      ["T1", "Sensör veri okuma", "N2 düğümü, oda koşulu, uyaran yok, 10 s aralıkla ölçüm", "Geçerli sıcaklık-nem değerleri, kararlı alev ve gaz gerilimi", "Ölçüm doğruluğu ve kararlılık (standart sapma)"],
      ["T2", "Seri bağlantıyla sunucuya iletim", "N2 USB ile bağlı, sunucu saat komutu gönderiyor", "Tüm ölçümlerin sırayla ve zaman damgasıyla ulaşması", "Veri kaybı, gecikme (geliş − ts)"],
      ["T3", "CoAP iletimi", "500 CON ve 500 NON POST /sens iletisi", "Tüm iletilerin veritabanına kaydedilmesi", "Teslim oranı, gidiş-dönüş süresi"],
      ["T4", "Veri kalitesi denetimi", "Bilinen hatalar içeren 11 ölçüm iletisi", "Her ileti için doğru bayrağın üretilmesi", "Doğru bayrak oranı"],
      ["T5", "Uyarı mekanizması", "50 alarm olayı CoAP CON POST /olay ile; demo duman olayı", "Alarmın panele iletilmesi, panelde uyarı görünümü", "Tepki süresi"],
      ["T6", "Kamera görüntüsü", "ESP32-CAM kendi erişim noktasında, telefon bağlı", "Tarayıcıda canlı görüntü", "Görüntünün alınması"],
      ["T7", "Düğümler arası komşu onayı", "N1 ve N2 aynı Wi-Fi ağında, N2'de yapay şüphe", "N1'in /state yanıtına göre DÜŞÜK ya da ORTA düzey", "Onay süresi, paket kaybı"],
    ], [500, 1600, 2400, 2400, 2172]),
  P("T1 ve T2'de 16 Aralık 2026 kaydındaki, N2 kartının üç açılışına ait 21 ölçüm kullanılmıştır. T3'te 500 onaylı iletinin her biri için gidiş-dönüş süresi ölçülmüş, 500 onaysız ileti 2 ms aralıkla gönderilip veritabanındaki satırlar sayılmıştır. T4'te kullanılan iletiler ve sonuçları Ek-3'te ({t:kalite_test}) verilmiştir. T5'te alarm iletisinin gönderilmesinden sunucunun panel kanalına yayın yapmasına kadar geçen süre 50 kez ölçülmüş, panelde uyarının görünümü demo kaynağının ürettiği duman olayıyla gözlenmiştir."),
];

// ============================================================================
// 6. TEST SONUCLARI
const sonuclar = [
  H1("6. TEST SONUÇLARI VE DEĞERLENDİRME"),
  P("Test sonuçları {t:sonuc}'da özetlenmiştir."),
  ...tablo("sonuc", "Test sonuçları",
    ["Senaryo", "Giriş / koşul", "Beklenen sonuç", "Gerçekleşen sonuç", "Ölçüt", "Durum"],
    [
      ["T1 Sensör veri okuma", "Oda koşulu", "Geçerli veri alınması", "Alev: 2695-2711 mV (σ = 4,3 mV). DHT22: açılış 4'te 24,3-24,9 °C, açılış 5'te 8 ölçümün tamamı boş. Gaz: 142-769 mV (σ = 221,8 mV)", "Ölçüm doğruluğu", "Kısmen başarılı"],
      ["T2 Seri iletim", "USB bağlantısı etkin", "Verinin sunucuya ulaşması", "21/21 ölçüm, sıra boşluğu 0, aralık 9,97-10,04 s, gecikme 39-77 ms (medyan 41,5 ms)", "Veri kaybı, gecikme", "Başarılı"],
      ["T3 CoAP iletimi", "500 CON + 500 NON", "Tüm iletilerin kaydedilmesi", "1000/1000 kayıt; CON gidiş-dönüş medyan 1,80 ms, %95'lik 2,26 ms", "Teslim oranı, gecikme", "Başarılı"],
      ["T4 Kalite denetimi", "11 hatalı/normal ileti", "Doğru bayrak üretilmesi", "11/11 doğru", "Doğruluk", "Başarılı"],
      ["T5 Uyarı mekanizması", "Eşik aşımı (alarm olayı)", "Uyarı oluşması", "Sunucu yayını medyan 1,80 ms; panelde alarm şeridi ve düğüm vurgusu görüldü", "Tepki süresi", "Başarılı"],
      ["T6 Kamera", "Erişim noktası etkin", "Görüntünün ekranda görünmesi", "Telefonda canlı görüntü alındı", "Görüntü alınması", "Başarılı"],
      ["T7 Komşu onayı", "İki düğüm aynı ağda", "Komşu yanıtına göre düzey", "Yapılmadı", "Onay süresi", "Yapılmadı"],
    ], [1400, 1300, 1500, 2672, 1100, 1100]),
  P("Gerçek N2 kaydındaki ölçümler {s:olcum_grafik}'da verilmiştir. Alev sensörünün standart sapması 4,3 mV olmuştur. Bu değer %40'lık düşüş eşiğinin yanında çok küçük olduğundan alev ölçütü bu koşullarda yanlış şüphe üretmemektedir. DHT22 dördüncü açılışta tutarlı değerler vermiş, beşinci açılışta hiç okunamamıştır. Bağlantılar süreklilik ölçümünde sağlam çıktığından gevşek bir temas ya da arızalı bir modül olasılığı öne çıkmaktadır. Deneyap gaz modülünün çıkışı uyaran olmadan 142 ile 769 mV arasında değişmiş, bu dalgalanma multimetreyle de doğrulanmıştır. Bu modülle tabana göre %30'luk gaz eşiği anlamlı değildir."),
  ...sekil("olcum_grafik", "olcum_grafik.png", "N2 düğümünden 16 Aralık 2026'da alınan gerçek ölçümler", 16),
  P("Seri iletimde sıra numaralarında boşluk oluşmamış, ölçüm aralığı ayarlanan 10 s'ye uygun çıkmıştır. Dördüncü açılışta ilk ölçümden sonra 4,5 s'lik sabit bir zaman farkı görülmüştür. Beşinci açılışta bu fark oluşmadığından saat ayarının ilk ölçümle çakışmasından kaynaklandığı düşünülmekte, nedeni ayrıca incelenecektir. Sunucu kartın yeniden başladığını her seferinde açılış numarasından doğru olarak tanımıştır."),
  ...tablo("coap", "CoAP iletimi ve uyarı yayını ölçümleri (aynı bilgisayarda)",
    ["Ölçüm", "n", "Medyan (ms)", "%95'lik (ms)", "En çok (ms)", "Teslim"],
    [
      ["CON POST /sens gidiş-dönüş", "500", "1,80", "2,26", "5,41", "500/500"],
      ["NON POST /sens", "500", "-", "-", "-", "500/500"],
      ["Alarm olayı → panel yayını", "50", "1,80", "2,04", "4,40", "50/50"],
    ], [3172, 800, 1300, 1300, 1300, 1200]),
  P("{t:coap}'te görüldüğü üzere sunucuda bir iletinin alınması, ham dosyaya yazılması, denetlenmesi ve veritabanına kaydı 2 ms'nin altında sürmüştür. Bu süre 10 s'lik ölçüm aralığının yanında ihmal edilebilir düzeydedir. Ancak ölçümler bilgisayarın kendi ağ arayüzünde yapıldığından Wi-Fi ortamındaki gecikmeyi ve paket kaybını yansıtmamaktadır."),
  P("Kalite denetimi on bir senaryonun tamamında beklenen bayrağı üretmiştir. Gerçek kayıtta DHT22'nin boş döndüğü ölçümler EKSIK bayrağı almış ve alarm kararına girmemiştir. Böylece sensör arızası yanlış bir sıcaklık ölçütüne dönüşmemiştir."),
  P("Sonuç olarak veri iletimi, kayıt, kalite denetimi ve arayüz beklendiği gibi çalışmış, alev sensörü ve seri iletim güvenilir sonuç vermiştir. Başarısız kalan kısım sensörlerdir: DHT22 ve Deneyap gaz modülünün kararsızlığı dört ölçütten ikisini güvenilmez kılmaktadır. İki düğümün aynı ağda çalıştırıldığı T7 testi bu sorunlar giderilmeden yapılamamış, bu nedenle komşu onayının tespit süresine ve yanlış alarma etkisi henüz ölçülmemiştir."),
];

// ============================================================================
// 7. SONUC
const sonuc = [
  H1("7. SONUÇ"),
  P("Bu projede orman yangınlarının erken tespiti için algılama, haberleşme, veri işleme ve uygulama katmanlarını içeren düşük maliyetli bir IoT sistemi tasarlanmış ve ilk prototip gerçekleştirilmiştir. Düğüm yazılımı dört ölçüte dayalı şüphe, CoAP ile komşu sorgusu ve kademeli alarm yapısını içermektedir. Sunucu ham ve işlenmiş veriyi ayrı tutmakta, zaman damgalarını düzeltmekte, bayat ve yanlış veriyi işaretlemektedir. Web paneli düğümlerin durumunu, ölçümleri, olayları ve veri kalitesini canlı olarak göstermektedir."),
  P("Testlerde seri iletimde veri kaybı oluşmamış, CoAP iletilerinin tamamı kaydedilmiş, kalite denetimi bütün senaryolarda doğru sonuç vermiş ve alarmlar panele 2 ms'nin altında ulaşmıştır. Alev sensörü kararlı çalışırken DHT22 ve Deneyap gaz modülü kararsız kalmıştır. Proje, problemin veri altyapısı ve iletim kısmını karşılamakta, ancak komşu onaylı kararın yanlış alarmı azalttığını henüz göstermemektedir."),
  P("Sistemin sınırlılıkları şunlardır: Ağ iki düğümle sınırlı olduğundan yüksek alarm düzeyi oluşmamaktadır. CoAP ölçümleri kablosuz ortamda yapılmamış, iki düğümlü ağ testi ve uyaranlı deneyler henüz yürütülmemiştir. Enerji tüketimi ölçülmemiş, haritadaki düğüm konumları temsilî tutulmuştur."),
  P("İleride yapılması planlanan geliştirmeler şunlardır:"),
  MADDE("DHT22'nin SHT31 ile, Deneyap gaz modülünün I2C çıkışı ya da SGP41 ile değiştirilmesi."),
  MADDE("İki düğümlü ağ testinin yapılması ve tütsü dumanı, sıcak hava gibi uyaranlarla her senaryonun en az 20 kez tekrarlanması."),
  MADDE("Düğüm sayısının dörde çıkarılarak yüksek alarm düzeyinin sınanması, ESP-WIFI-MESH ile çok atlamalı ağa {c:espmesh} ve CoAP Observe seçeneğine {c:hartke} geçilmesi, ESP32-CAM'in ağa bağlanarak yüksek düzeyde fotoğraf alması."),
  MADDE("Bayraklarla ayıklanmış verilerle makine öğrenmesi modeli eğitilerek kural tabanlı kararla karşılaştırılması ve pille çalışma için enerji tüketiminin ölçülmesi."),
];

// ============================================================================
// EKLER
const ekler = [
  H1("EKLER"),
  H2("Ek-1. Devre Şeması ve Pin Bağlantıları"),
  P("Düğümün devre şeması {s:devre}'te verilmiştir. Pin bağlantıları {t:ek_pin}'de listelenmiştir."),
  ...tablo("ek_pin", "Düğüm ve kamera pin bağlantıları",
    ["Bileşen", "Bileşen ucu", "ESP32 ucu", "Not"],
    [
      ["DHT22", "VCC / GND / DATA", "3V3 / GND / GPIO4", "Her iki düğümde aynı"],
      ["Alev sensörü", "VCC / GND / AO", "3V3 / GND / GPIO35", "ADC1"],
      ["MQ-2 (N1)", "VCC / GND / AO", "VIN (5 V) / GND / bölücü → GPIO34", "AO → 10 kΩ → GPIO34, GPIO34 → 20 kΩ → GND"],
      ["Deneyap gaz (N2)", "VCC / GND / A0", "3V3 / GND / GPIO34", "Analog çıkış dalgalı (T1)"],
      ["Durum LED'i", "Kart üzerinde", "GPIO2", "Sönük, yanıp sönen, sürekli"],
      ["Besleme", "USB 5 V ya da 18650 + MT3608", "VIN / GND", "MT3608 çıkışı 5,0 V'a ayarlanır"],
      ["ESP32-CAM (yükleme)", "5V / GND / U0T / U0R / IO0", "DevKit VIN / GND / TX0 / RX0", "Yüklerken IO0-GND ve DevKit EN-GND kısa devre"],
    ], [1800, 2200, 2600, 2472]),
  H2("Ek-2. Kaynak Kod"),
  P("Kaynak kodun tamamı rapor ile birlikte teslim edilen zip dosyasında yer almaktadır. Kod ayrıca [[GitHub deposu: https://github.com/emrebykdr/forest-fire (depo şu an gizli; herkese açılırsa bağlantı burada kalabilir, açılmazsa bu cümle silinir)]] adresinde tutulmaktadır. Klasör yapısı aşağıdaki gibidir:"),
  ...tablo("ek_kod", "Kaynak kod dosyaları",
    ["Dosya / klasör", "İçerik"],
    [
      ["yazilim/ag_test_N1_mq2/", "Kök düğüm (N1) yazılımı: erişim noktası, CoAP kaynakları, karar"],
      ["yazilim/ag_test_N2_deneyap/", "N2 düğümü yazılımı (aynı kod, farklı ayar)"],
      ["yazilim/kamera_test/", "ESP32-CAM yayın ve fotoğraf yazılımı"],
      ["yazilim/*_test/", "Sensör başına test yazılımları (DHT22, alev, üç sensör)"],
      ["sunucu/alici.py", "Seri ve CoAP alıcıları, ham kayıt, saat dağıtımı"],
      ["sunucu/kalite.py", "Veri kalitesi denetimi"],
      ["sunucu/veritabani.py", "Ham JSONL yazıcı ve SQLite veritabanı"],
      ["sunucu/panel_sunucu.py", "FastAPI sunucusu, REST ve WebSocket"],
      ["sunucu/demo.py", "Kart bağlı değilken yapay veri kaynağı"],
      ["sunucu/olcum_testleri.py", "Bölüm 5'teki T3, T4 ve T5 testleri"],
      ["panel/src/", "Web paneli (React)"],
      ["stl/, kutu.py, kamera.py", "Düğüm ve kamera kutusu 3B modelleri"],
    ], [3300, 5772]),
  H2("Ek-3. Veri Kalitesi Test Senaryoları"),
  ...tablo("kalite_test", "Veri kalitesi denetimi senaryoları",
    ["Giriş", "Beklenen", "Üretilen"],
    [
      ["Saat ayarlanmadan gelen ölçüm", "SAATSIZ", "SAATSIZ"],
      ["Saatli normal ölçüm", "bayrak yok", "bayrak yok"],
      ["Aynı sıra numarası tekrar", "TEKRAR", "TEKRAR"],
      ["İki ileti atlanmış", "ARALIK", "ARALIK"],
      ["40 s geç ulaşan ölçüm", "GEC", "GEC"],
      ["DHT22 okunamadı", "EKSIK", "EKSIK"],
      ["120 °C sıcaklık", "ARALIK_DISI", "ARALIK_DISI"],
      ["10 s içinde 120 °C → 24 °C", "SICRAMA", "SICRAMA"],
      ["Gaz 0 mV (ilk ölçüm)", "bayrak yok", "bayrak yok"],
      ["Gaz 60 s boyunca 0 mV", "KABLO_SUPHESI", "KABLO_SUPHESI"],
      ["Kart yeniden başladı", "YENIDEN_BASLADI olayı", "YENIDEN_BASLADI olayı"],
    ], [4072, 2500, 2500]),
  H2("Ek-4. Örnek Kod ve İletiler"),
  ...kod([
    "if d.boot == m[\"boot\"] and d.seq >= 0:",
    "    if m[\"seq\"] <= d.seq: bayrak.append(\"TEKRAR\")",
    "    elif m[\"seq\"] > d.seq + 1: bayrak.append(\"ARALIK\")",
    "ts = m.get(\"ts\") or 0",
    "if ts:",
    "    if d.fark is None:                     # saat ilk kez geldi",
    "        d.fark = ts - m[\"ms\"]",
    "        geri_doldur = (m[\"id\"], m[\"boot\"], d.fark)",
    "    if alis - ts > GEC_MS: bayrak.append(\"GEC\")",
    "elif d.fark is None: bayrak.append(\"SAATSIZ\")",
  ], "Kod 2. Sunucuda sıra numarası ve zaman damgası denetimi (kalite.py)"),

  P("Ölçüm iletisi (16 Aralık 2026 kaydından, N2, beşinci açılış):"),
  ...kod(["{\"v\":1,\"id\":\"N2\",\"boot\":5,\"seq\":61,\"ms\":620000,\"ts\":1797424601363,",
    " \"T\":null,\"H\":null,\"alev_mv\":2706,\"gaz_mv\":159,\"gaz_modul\":\"deneyap_a0\",",
    " \"isinma\":0,\"rssi\":0,\"gazY\":-18,\"alevY\":-179,\"olcut\":1,\"duzey\":\"NORMAL\"}"], "Kod 3. Ölçüm iletisi"),
  P("Alarm olayı (demo kaynağının 27 Aralık 2026'da ürettiği kayıttan; düğüm yazılımı aynı biçimi kullanmaktadır):"),
  ...kod(["{\"v\":1,\"id\":\"N1\",\"boot\":5,\"ms\":4260300,\"ts\":1798384312065,\"tur\":\"alarm\",",
    " \"kaynak\":\"komsu\",\"alarm\":{\"id\":\"N2\",\"boot\":5,\"ts\":1798384311765,",
    " \"duzey\":\"ORTA\",\"neden\":\"gaz artisi\",\"olcut\":2}}"], "Kod 4. Alarm olayı"),
];

// ============================================================================
// KAYNAKLAR (metin islendikten sonra kurulur)
function kaynaklar() {
  return [
    H1("KAYNAKLAR"),
    ...sira.map((k, i) => new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 100, line: 300 }, indent: { left: 567, hanging: 567 },
      children: [new TextRun({ text: `[${i + 1}]\t`, font: FONT }), new TextRun({ text: KAYNAK[k], font: FONT })],
      tabStops: [{ type: TabStopType.LEFT, position: 567 }] })),
  ];
}

// ============================================================================
const govde = [...giris, ...benzerMetin];
const sonra = [...tasarim, ...uygulama, ...testler, ...sonuclar, ...sonuc];
const kaynakBolumu = kaynaklar();
const kullanilmayan = Object.keys(KAYNAK).filter((k) => !sira.includes(k));
if (kullanilmayan.length) console.log("atif yapilmayan kaynak:", kullanilmayan.join(", "));

const sayfa = { size: { width: 11906, height: 16838 }, margin: { top: 1417, bottom: 1417, left: 1417, right: 1417, footer: 708 } };
const altBilgi = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })] })] });

const doc = new Document({
  creator: "Abdullah Emre BÜYÜKDERE",
  title: "BMU1319 Dönem Projesi Raporu",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 24 }, paragraph: { spacing: { line: 360, after: 120 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: "000000" }, paragraph: { spacing: { before: 360, after: 160, line: 360 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 24, bold: true, color: "000000" }, paragraph: { spacing: { before: 240, after: 120, line: 360 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
    { reference: "sira1", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] },
  ] },
  sections: [
    { properties: { page: sayfa }, children: kapak },
    { properties: { page: { ...sayfa, pageNumbers: { start: 1 } }, type: SectionType.NEXT_PAGE }, footers: { default: altBilgi }, children: [...ozet, ...govde, ...benzerSon] },
    { properties: { page: { ...sayfa, size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE } }, type: SectionType.NEXT_PAGE }, footers: { default: altBilgi }, children: benzerTablo },
    { properties: { page: sayfa, type: SectionType.NEXT_PAGE }, footers: { default: altBilgi }, children: [...sonra, SAYFA(), ...kaynakBolumu, SAYFA(), ...ekler] },
  ],
});

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(CIKTI, b); console.log("yazildi", CIKTI, "kaynak", sira.length); });
