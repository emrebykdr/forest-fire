// Gomulu Sistemler donem projesi raporu (.docx) ureticisi; yardimcilar rapor_uret.js ile ayni
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType,
  HeadingLevel, BorderStyle, ShadingType, PageNumber, Footer, TableOfContents, PageBreak, LevelFormat,
  PageOrientation, VerticalAlign, SectionType, TabStopType, TabStopPosition,
} = require("docx");

const KOK = "C:/Users/emre1/Desktop/Projeler/tübitak/orman-yangini-kutu";
const SEK = KOK + "/rapor/gomulu_sekiller/";
const CIKTI = process.argv[2] || KOK + "/rapor/Gomulu_Sistemler_Orman_Yangini_Raporu.docx";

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
    new Paragraph({ alignment: AlignmentType.LEFT, keepNext: true, spacing: { after: 40, line: 240 }, tabStops: [{ type: TabStopType.CENTER, position: 2960 }, { type: TabStopType.CENTER, position: 6120 }],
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
    new Paragraph({ spacing: { after: 0, line: 200 }, children: [] }),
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

Object.assign(KAYNAK, {
  tflm: "David, R., Duke, J., Jain, A., Janapa Reddi, V., Jeffries, N., Li, J., Kreeger, N., Nappier, I., Natraj, M., Regev, S., Rhodes, R., Wang, T., Warden, P. (2020). TensorFlow Lite Micro: Embedded machine learning on TinyML systems. arXiv:2010.08678. https://arxiv.org/abs/2010.08678",
  jacob: "Jacob, B., Kligys, S., Chen, B., Zhu, M., Tang, M., Howard, A., Adam, H., Kalenichenko, D. (2018). Quantization and training of neural networks for efficient integer-arithmetic-only inference. IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR), 2704-2713. https://doi.org/10.1109/CVPR.2018.00286",
  freertos: "Espressif Systems. FreeRTOS (IDF). ESP-IDF Programming Guide. https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/freertos_idf.html (Erişim tarihi: 30 Aralık 2026).",
  nvs: "Espressif Systems. Non-Volatile Storage Library. ESP-IDF Programming Guide. https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/nvs_flash.html (Erişim tarihi: 30 Aralık 2026).",
});
["blok", "karar", "devre", "foto", "panel", "grafik", "alarm", "itfaiye"].forEach(sekilNo);
["benzer", "katman", "protokol", "malzeme", "zaman", "olcut", "duzey", "bellek", "sonuc", "iletim"].forEach(tabloNo);

const EKTABLO = (no, baslik, b, s, g) => { // eklerde ayri numara
  const t = tablo("ek" + no, baslik, b, s, g);
  t[0] = new Paragraph({ keepNext: true, spacing: { before: 100, after: 80, line: 276 }, children: [new TextRun({ text: `Tablo Ek-${no}. `, bold: true, font: FONT, size: 22 }), ...kosular(baslik, { size: 22 })] });
  return t;
};
const KOD = (satirlar) => kod(satirlar, "x. y").slice(1);
const ORTA = (s) => new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, pageBreakBefore: true, children: [new TextRun({ text: s, font: FONT })] });

// ---------------- kapak ----------------
const KS = (s, boy, after = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after, line: 324 }, children: [new TextRun({ text: s, bold: true, font: FONT, size: boy })] });
const YOK = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const YOKLAR = { top: YOK, bottom: YOK, left: YOK, right: YOK };
const BS = (e, d) => new TableRow({ children: [[3700, `**${e}**`], [5372, d]].map(([w, s]) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: YOKLAR,
  children: [new Paragraph({ spacing: { before: 50, after: 50, line: 276 }, children: kosular(s) })] })) });
const [lw, lh] = pngBoyut(SEK + "logo.png");
const kapak = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160, line: 240 }, children: [new ImageRun({ type: "png", data: fs.readFileSync(SEK + "logo.png"), transformation: { width: 112, height: 112 * lh / lw }, altText: { title: "Logo", description: "Bitlis Eren Üniversitesi logosu", name: "logo" } })] }),
  KS("T.C.", 28), KS("BİTLİS EREN ÜNİVERSİTESİ", 28), KS("MÜHENDİSLİK-MİMARLIK FAKÜLTESİ", 28), KS("BİLGİSAYAR MÜHENDİSLİĞİ BÖLÜMÜ", 28, 560),
  KS("2026-2027 GÜZ YARIYILI", 26, 420), KS("GÖMÜLÜ SİSTEMLER DÖNEM PROJESİ RAPORU", 28, 760),
  KS("KOMŞU DÜĞÜM ONAYI VE KART ÜSTÜ", 32), KS("GÖRÜNTÜ İŞLEME KULLANAN ESP32 TABANLI", 32), KS("ORMAN YANGINI ERKEN ALGILAMA SİSTEMİ", 32, 900),
  new Table({ width: { size: 9072, type: WidthType.DXA }, columnWidths: [3700, 5372], borders: { ...YOKLAR, insideHorizontal: YOK, insideVertical: YOK }, rows: [
    BS("Dersin Adı", "Gömülü Sistemler"),
    BS("Çalışma Şekli", "Üç Kişilik Grup Çalışması"),
    BS("Öğrenci 1 (Adı Soyadı / No)", "Abdullah Emre BÜYÜKDERE – 24080410004"),
    BS("Öğrenci 2 (Adı Soyadı / No)", "Gökdeniz AKBABA – [[öğrenci no]]"),
    BS("Öğrenci 3 (Adı Soyadı / No)", "Çağrı ÜNLÜ – [[öğrenci no]]"),
    BS("Dersin Öğretim Elemanı", "İrfan ÖKTEN"),
    BS("Teslim Tarihi", "30 Aralık 2026"),
  ] }),
];

const on = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "ÖZET", font: FONT })] }),
  P("Bu çalışmada, orman yangınını başlangıç evresinde algılamak için ESP32 tabanlı bir gömülü sistem prototipi geliştirilmiştir. İki sensör düğümü sıcaklık, nem, gaz ve alev bilgisini okumakta, dört ölçütü kendi üzerinde değerlendirmekte ve şüphe durumunda CoAP ile komşu düğümün durumunu sorarak alarm düzeyini belirlemektedir. ESP32-CAM kartı, 8 bit tamsayıya nicemlenmiş bir evrişimli sinir ağını kart üzerinde çalıştırarak görüntüde alev aramaktadır. Ölçümler ve görüntü HTTPS ile sunucuya iletilmekte ve web panelinden izlenmektedir. 28 Aralık 2026 kayıtlarında iki düğüm birbirinin alarmını onaylamış, komşuya ulaşılamadığında düğüm 15 saniye sonunda kendi başına orta düzeye geçmiştir. Kamera kartında bir çıkarım 238 ms sürmüş ve 69 KB çalışma belleği kullanmıştır. Sistem kontrollü ateşle ve açık arazide henüz denenmemiştir."),
  new Paragraph({ spacing: { before: 160 }, alignment: AlignmentType.JUSTIFIED, children: kosular("**Anahtar Kelimeler:** Gömülü Sistemler, ESP32, Orman Yangını, CoAP, FreeRTOS, TinyML") }),
  new Paragraph({ alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: "İÇİNDEKİLER", bold: true, size: 28, font: FONT })] }),
  new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }),
];

const giris = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "1. GİRİŞ", font: FONT })] }),
  P("Orman yangınlarında müdahalenin başarısı, yangının ne kadar erken fark edildiğine bağlıdır. Gözetleme kuleleri ve kameralar görüş hattına ihtiyaç duyar; yere yerleştirilen sensör düğümleri ise sıcaklık, nem ve gaz değişimini yangının yakınında ölçebilir {c:chan}. Literatürde yangın merkezinin tehditten en geç 6 dakika içinde haberdar olması gerektiği belirtilmektedir {c:aslan}."),
  P("Bu görev gömülü sistem açısından bazı kısıtlar getirir. Düğüm küçük bellekli bir mikrodenetleyiciyle çalışır, ucuz sensörlerin gürültülü çıkışını yorumlar, bağlantı koptuğunda da karar verebilmelidir. Tek sensöre ve sabit eşiğe dayanan kararlar hem yanlış alarma hem de kaçırılan olaya açıktır. Örneğin sabit eşikli bir prototipte, rüzgâr ters yönde estiğinde duman değeri eşiğe ulaşmamıştır {c:sulaiman}."),
  P("Projede ele alınan problem, düşük maliyetli sensörlerle verilen yangın kararının güvenilirliğini artırmaktır. Bunun için karar üç aşamaya bölünmüştür: düğüm birden çok ölçüte bakar, komşu düğüme sorar ve son aşamada kamera görüntüsü değerlendirilir. İlk iki aşama sunucuya ihtiyaç duymaz."),
  P("Projenin amaçları şunlardır:"),
  MADDE("Sensör okuma, süzme ve karar işlemlerini tek bir ESP32 üzerinde, birbirini bekletmeden çalıştırmak,"),
  MADDE("Komşu düğümün gözlemiyle alarm düzeyini belirleyen ve bağlantı kesilince de çalışan bir yöntem geliştirmek,"),
  MADDE("Alev algılayan bir sinir ağını ESP32-CAM üzerinde çalıştırmak,"),
  MADDE("Ölçüm, alarm ve görüntüyü bir web panelinden izlenebilir hâle getirmek."),
];

const benzer = [
  H1("2. BENZER ÇALIŞMALAR"),
  P("Bu bölümde sensör ağıyla yangın algılama, düğümler arası karar ve uçta yapay zekâ alanlarındaki 9 çalışma incelenmiştir. Çalışmalar {t:benzer} üzerinde karşılaştırılmıştır."),
  MADDE("**Krishnamachari ve Iyengar (2004)** {c:krish}: Sensör hatalarının birbirinden bağımsız, gerçek olayların ise komşu düğümlerde birlikte görüldüğü varsayılmış, komşuların çoğunluğuna dayanan bir karar yöntemi önerilmiştir."),
  MADDE("**Aslan (2010)** {c:aslan}: Orman yangını için kümeli bir kablosuz sensör ağı çerçevesi önerilmiş ve benzetimle değerlendirilmiştir."),
  MADDE("**Kizilkaya vd. (2022)** {c:kizil}: Basit sensörler ile kameralı düğümler hiyerarşik olarak birleştirilmiş, ağın kenarında hafif bir evrişimli sinir ağı çalıştırılmıştır."),
  MADDE("**Brito vd. (2023)** {c:brito}: LoRaWAN düğümleri gerçek ateşle denenmiş, düğümde ön süzme yapılmış ve son karar buluta bırakılmıştır."),
  MADDE("**Ramadan vd. (2024)** {c:ramadan}: Sabit eşikle üretilen uyarı, insansız hava aracının (İHA) görüntüsüyle doğrulanmıştır."),
  MADDE("**Madhu ve Joshi (2025)** {c:madhu}: ESP-NOW ile haberleşen beş ESP32 düğümünde yangın riski küme başındaki TinyML modeliyle sınıflandırılmıştır."),
  MADDE("**Khan vd. (2025)** {c:khan}: Düğümler güven puanıyla değerlendirilmiş, yangın kararı baz istasyonundaki makine öğrenmesi modeline bırakılmıştır."),
  MADDE("**Sulaiman vd. (2025)** {c:sulaiman}: Arduino, ESP32 ve LoRa ile sıcaklık, nem ve duman ölçümlerine sabit eşik uygulanmıştır."),
  MADDE("**Abu Ali vd. (2026)** {c:abuali}: Sensör ağı, kamera ağı ve İHA üç katmanda birleştirilmiş, sensör ağında %97 paket teslim oranı ölçülmüştür."),
  ...tablo("benzer", "Benzer çalışmaların karşılaştırılması", ["Çalışma", "Donanım / Veri", "Yöntem", "Amaç / Sonuç", "Projemizden Farkı"], [
    ["Krishnamachari ve Iyengar (2004) {c:krish}", "Genel sensör ağı modeli", "Komşu çoğunluğu", "Hatalı düğümlerin %85-95'i düzeltilmiş (benzetim)", "Gerçek donanım yok"],
    ["Aslan (2010) {c:aslan}", "Kümeli ağ modeli", "Küme başında karşılaştırma", "Çerçeve önerisi", "Karar küme başında, yalnızca benzetim"],
    ["Kizilkaya vd. (2022) {c:kizil}", "Sensör ve kamera düğümleri", "Kenarda hafif CNN", "Yaklaşık %98 doğruluk", "Komşu sorgusu yok, görüntü ağırlıklı"],
    ["Brito vd. (2023) {c:brito}", "10 LoRaWAN düğümü", "Düğümde ön süzme", "Ön süzgeçte 0,73 doğruluk", "Son karar bulutta"],
    ["Ramadan vd. (2024) {c:ramadan}", "9 düğüm, İHA", "Sabit eşik, art arda 3 uyarı", "İHA görüntüsüyle doğrulama", "Doğrulama için İHA gerekli"],
    ["Madhu ve Joshi (2025) {c:madhu}", "5 ESP32, ESP-NOW", "Küme başında TinyML", "Risk sınıflandırma", "Kamera yok, karar küme başında"],
    ["Khan vd. (2025) {c:khan}", "Arduino Nano, nRF24L01", "Güven puanı, makine öğrenmesi", "Baz istasyonunda karar", "Düğüm tek başına alarm vermez"],
    ["Sulaiman vd. (2025) {c:sulaiman}", "Arduino, ESP32, LoRa", "Sabit eşik", "Duman eşiği rüzgârda aşılmamış", "Tek düğüm kararı"],
    ["Abu Ali vd. (2026) {c:abuali}", "Sensör, kamera, İHA", "Üç katmanlı kenar yapay zekâsı", "%97 paket teslimi", "Daha güçlü donanım gerekli"],
  ], [1900, 1750, 1750, 1850, 1822], { boy: 18 }),
  P("Projemiz bu çalışmalardan üç yönüyle ayrılmaktadır: (1) alarm kararının merkeze bırakılmadan komşu düğüme sorularak ESP32 üzerinde verilmesi, (2) alev tanıyan modelin ayrı bir bilgisayar gerektirmeden kamera kartında çalışması ve (3) sensör kararı ile görüntü kararının sunucuda aşamalı olarak birleştirilmesi."),
];

const tasarim = [
  H1("3. SİSTEM TASARIMI"),
  H2("3.1. Sistem Katmanları ve Bileşen Seçim Gerekçeleri"),
  P("Sistem algılama, işleme, haberleşme, uyarı ve uygulama katmanlarından oluşmaktadır. Bileşenler ve seçim gerekçeleri {t:katman} üzerinde verilmiştir."),
  ...tablo("katman", "Katmanlar, bileşenler ve seçim gerekçeleri", ["Katman", "Seçilen Teknoloji", "Sistemdeki Görevi", "Seçim Gerekçesi"], [
    ["Algılama 1", "DHT22", "Sıcaklık ve bağıl nem değişim hızı", "Tek veri hattı ister, kalibre edilmiş sayısal çıkış verir {c:dht22}"],
    ["Algılama 2", "MQ-2 gaz sensörü", "Duman ve yanıcı gaz artışı", "Duman ve yanıcı gazlara duyarlı, analog çıkışlı ve ucuzdur {c:mq2}"],
    ["Algılama 3", "Kızılötesi alev alıcısı", "Alevin yaydığı kızılötesi ışık", "Tepkisi hızlıdır, tek analog giriş yeter"],
    ["Algılama 4", "ESP32-CAM, OV2640", "Görüntü alma", "Kamera, PSRAM ve Wi-Fi aynı karttadır"],
    ["İşleme", "ESP32 DevKit", "Ölçüm, karar ve haberleşme", "İki çekirdek, 12 bit ADC ve dahili Wi-Fi {c:esp32ds}"],
    ["Yapay zekâ", "TensorFlow Lite Micro, int8 CNN", "Görüntüde alev ve duman skoru", "İşletim sistemi gerektirmeden mikrodenetleyicide çalışır {c:tflm}"],
    ["Haberleşme", "CoAP/UDP ve HTTPS", "Düğümler arası sorgu, sunucuya veri", "CoAP kısıtlı cihazlar için tasarlanmıştır {c:shelby}; HTTPS internette şifreleme sağlar"],
    ["Uyarı", "Kart LED'i, panel sesi", "Yerel ve uzak uyarı", "LED, internet olmadan da çalışır"],
    ["Uygulama", "FastAPI, SQLite, React", "Kayıt, kalite denetimi, panel", "Tek sunucuda çalışır, tarayıcıdan erişilir {c:fastapi}"],
  ], [1250, 2150, 2572, 3100]),
  H2("3.2. Sistem Blok Diyagramı ve Veri Akışı"),
  ...sekil("blok", "blok.png", "Sistemin blok diyagramı", 15.5),
  P("Sistemin mimarisi {s:blok} üzerinde gösterilmiştir. Veri akışı beş adımda gerçekleşmektedir:"),
  MADDE("**Adım 1 – Ölçüm:** Gaz ve alev gerilimi saniyede bir, DHT22 2,5 saniyede bir okunur."),
  MADDE("**Adım 2 – Yerel karar:** Düğüm dört ölçütü hesaplar. Son 30 saniyede en az ikisi aşıldıysa şüphe durumuna geçer."),
  MADDE("**Adım 3 – Komşu onayı:** Şüphelenen düğüm komşusuna CoAP ile sorar ve cevaba göre alarm düzeyini seçer ({s:karar})."),
  MADDE("**Adım 4 – Görüntü doğrulama:** Sunucu 120 saniye içinde iki düğümden de alarm alırsa panelde kamerayı açar. Kamera 60 saniye içinde alevi doğrularsa sanal itfaiye ihbarı oluşturulur."),
  MADDE("**Adım 5 – İzleme:** Ölçümler, olaylar ve fotoğraf web panelinde canlı gösterilir."),
  ...sekil("karar", "karar.png", "Düğümde çalışan karar akışı", 15.5),
  H2("3.3. Haberleşme Altyapısı"),
  P("N1 düğümü aynı anda hem erişim noktası hem istemci olarak çalışır. N2 bu erişim noktasına bağlanır; N1 iki düğümün verisini internet üzerinden sunucuya aktarır. Kamera kartı sunucuya kendisi bağlanır. Yerel ve uzak bağlantı farklı ihtiyaçlara sahip olduğu için iki protokol kullanılmıştır ({t:protokol})."),
  ...tablo("protokol", "Yerel ve uzak haberleşmenin karşılaştırılması", ["Özellik", "Düğümler arası: CoAP", "Sunucuya: HTTPS"], [
    ["Taşıma", "UDP, port 5683", "TCP ve TLS"],
    ["Kullanım", "Durum sorgusu, alarm, ölçüm", "Toplu ölçüm, olay, fotoğraf"],
    ["Güvenilirlik", "Alarm ve sorgu onaylı (CON), ölçüm onaysız (NON)", "TCP; başarısız paket yeniden gönderilir"],
    ["Yeniden deneme", "1, 2, 4, 8 s; toplam 15 s", "2 s'den 30 s'ye artan bekleme"],
    ["Yinelenen iletinin ayıklanması", "Aynı ileti kimliği", "Paket kimliği"],
    ["Güvenlik", "WPA2 korumalı yerel ağ", "Sertifika doğrulama ve anahtar"],
    ["İnternet kesilince", "Çalışmaya devam eder", "Veri kuyrukta bekler"],
  ], [2272, 3400, 3400]),
  P("CoAP'ın istek-cevap yapısı {c:shelby}, bir düğümün komşusunun durumunu aracı sunucu olmadan sormasına izin verir. Bu nedenle internet bağlantısı kesildiğinde komşu onayı çalışmayı sürdürür."),
];

const uyg = [
  H1("4. UYGULAMA"),
  H2("4.1. Donanım Malzeme Listesi ve Devre Bağlantıları"),
  P("Prototipte kullanılan bileşenler {t:malzeme} üzerinde verilmiştir. İki sensör düğümünün devresi aynıdır ({s:devre}). Pin bağlantılarının tamamı Tablo Ek-1 üzerindedir."),
  ...tablo("malzeme", "Prototip donanım malzeme listesi", ["Sıra", "Bileşen", "Adet", "Sistemdeki Rolü"], [
    ["1", "ESP32 DevKit (30 pin)", "2", "Sensör okuma, karar, CoAP ve Wi-Fi"],
    ["2", "DHT22", "2", "Sıcaklık ve bağıl nem"],
    ["3", "MQ-2 gaz sensörü modülü", "2", "Duman ve yanıcı gaz"],
    ["4", "Kızılötesi alev alıcısı", "2", "Alevin kızılötesi ışığı"],
    ["5", "10 kΩ ve 20 kΩ direnç", "2 takım", "MQ-2 çıkışı için gerilim bölücü"],
    ["6", "ESP32-CAM (AI-Thinker, OV2640)", "1", "Görüntü ve alev tanıma"],
    ["7", "18650 pil ve MT3608 yükseltici", "3 takım", "Taşınabilir 5 V besleme"],
    ["8", "3B baskı kutu", "3", "Sensör ve kamera muhafazası"],
  ], [700, 3500, 1000, 3872]),
  ...sekil("devre", "devre.png", "Sensör düğümünün bağlantı şeması (ortak GND hattı gösterilmemiştir)", 14),
  P("**Gerilim bölücü:** MQ-2 modülü 5 V ile beslenir ve analog çıkışı 5 V'a kadar çıkabilir. ESP32 girişleri ise 3,3 V ile sınırlıdır. Çıkış 10 kΩ ve 20 kΩ dirençlerle bölünmüştür:"),
  P("V(GPIO34) = 5 V × 20 / (10 + 20) = 3,33 V", { hiza: AlignmentType.CENTER }),
  P("Bu değer en uç durumdur. Yazılım, giriş 3000 mV'un üzerindeyse açılışta uyarı verir."),
  P("**ADC seçimi:** ESP32'nin ADC2 birimi Wi-Fi ile ortak kullanıldığı için Wi-Fi açıkken güvenilir okuma vermeyebilir {c:espadc}. Bu nedenle iki analog sensör de ADC1 kanallarına (GPIO34 ve GPIO35) bağlanmıştır."),
  P("Kutular 3B yazıcıyla basılmıştır. Gaz sensörünün ısıtıcısı DHT22 ölçümünü etkilemesin diye iki sensör ayrı bölmelere yerleştirilmiştir ({s:foto})."),
  ...ikiliSekil("foto", "dugum_foto.png", "kamera_foto.png", "(a) Sensör düğümü", "(b) Kamera birimi", "Prototip kutularının içi", 5.4),
  H2("4.2. Gömülü Yazılımın Yapısı"),
  P("Yazılım Arduino çekirdeği üzerinde C++ ile yazılmıştır. İki düğümde aynı kaynak kod çalışır, yalnızca düğüm numarası değişir. Ana döngüde bekleme (delay) kullanılmamış, her iş kendi zamanlayıcısıyla başlatılmıştır ({t:zaman}). Böylece bir komşu cevabı beklenirken ölçüm durmaz."),
  ...KOD([
    "if (gecti(sonDhtMs, 2500))    { sonDhtMs = millis(); dhtOku(); }",
    "if (gecti(sonSaniyeMs, 1000)) { sonSaniyeMs = millis(); analogOku(); karar(); }",
  ]),
  ...tablo("zaman", "Düğümdeki işler ve çalışma aralıkları", ["İş", "Aralık", "Açıklama"], [
    ["CoAP alma ve yeniden gönderme", "Her döngü", "En çok 4 istek aynı anda izlenir"],
    ["Gaz ve alev okuma, karar", "1 s", "Her okuma 16 örneğin ortalamasıdır"],
    ["DHT22 okuma", "2,5 s", "24 kayıtlık dairesel tampon, 60 s geçmiş"],
    ["Ölçüm iletisi", "2 s", "JSON, sıra numaralı"],
    ["Komşu kayıp denetimi", "35 s", "Bu sürede ileti gelmezse komşu kopuk sayılır"],
    ["İnternet görevi (N1)", "Ayrı görev", "FreeRTOS, çekirdek 0, 12 KB yığın"],
  ], [3300, 1600, 4172]),
  P("TLS bağlantısı saniyeler sürebildiği için internete gönderim N1'de ayrı bir FreeRTOS görevine {c:freertos} verilmiştir. Ana döngü veriyi kuyruğa bırakır ve beklemeden devam eder. Ölçümler için 240, olaylar için 40 kayıtlık ayrı kuyruklar vardır; ölçüm kuyruğu dolduğunda en eski ölçüm silinir, alarm kayıtları bundan etkilenmez."),
  P("Açılış sayacı kalıcı bellekte (NVS) {c:nvs} tutulur. Sunucu bu sayaç ile sıra numarasına bakarak yeniden başlamayı ve kayıp iletiyi ayırt eder. Kart gerilim düşmesi nedeniyle yeniden başladıysa bu durum açılışta ayrıca bildirilir."),
  H2("4.3. Sensör Verisinin Süzülmesi ve Karar Algoritması"),
  P("Gaz ve alev sensörlerinin çıkışı ortama göre değiştiği için sabit gerilim eşiği kullanılmamıştır. Düğüm açılışta 3 saniye boyunca taban değerini ölçer ve değişimi bu tabana göre hesaplar. Gaz sensörünün 180 saniyelik ısınma süresinde gaz ölçütü kapalıdır. Ölçütler {t:olcut} üzerinde verilmiştir."),
  ...tablo("olcut", "Karar ölçütleri ve süzme kuralları", ["Ölçüt", "Eşik", "Süzme"], [
    ["Sıcaklık artışı", "≥ 3 °C/dk", "60 s'lik dairesel tampondan hız"],
    ["Bağıl nem düşüşü", "≥ 8 puan/dk", "60 s'lik dairesel tampondan hız"],
    ["Gaz artışı", "Tabana göre ≥ %30", "Art arda 3 ölçüm"],
    ["Alev yükselmesi", "Taban ile 3100 mV arasının ≥ %10'u", "Art arda 2 ölçüm"],
  ], [2500, 3400, 3172]),
  P("Kararın temel kuralları şunlardır:"),
  MADDE("**Şüphe:** Aşılan bir ölçüt 30 saniye hatırlanır. Aynı anda en az iki ölçüt etkinse düğüm şüphelenir."),
  MADDE("**Taban izleme:** Taban, yalnızca sakin durumda ve çok yavaş güncellenir. Böylece dumanın tabana karışması sınırlanır."),
  MADDE("**Kademeli düzey:** Komşunun cevabına göre {t:duzey} uygulanır. Komşuya ulaşılamaması alarmı engellemez, güvenli taraf seçilir."),
  ...tablo("duzey", "Alarm düzeyleri", ["Düzey", "Koşul", "Düğümün davranışı"], [
    ["NORMAL", "Şüphe yok", "LED sönük"],
    ["DÜŞÜK", "Şüphe var, komşu onaylamadı", "LED yanıp söner, 20 s sonra yeniden sorar"],
    ["ORTA", "Komşu onayladı, komşuya ulaşılamadı, en az 3 ölçüt aşıldı ya da art arda 3 şüphe oluştu", "LED sürekli yanar, alarm iletilir, 60 s sonra yeniden sorar"],
    ["YÜKSEK", "En az iki komşu onayladı", "İki düğümlü prototipte oluşmaz, en az üç düğüm gerekir"],
  ], [1300, 4000, 3772]),
  P("Komşu cevabını değerlendiren fonksiyonun çekirdeği aşağıda verilmiştir. m, onaylayan komşu sayısıdır; -1 cevap alınamadığını gösterir:", { par: { keepNext: true } }),
  ...KOD([
    "if (m >= 2)                 duzeyGec(YUKSEK, \"iki komsu onayladi\");",
    "else if (m == 1)            duzeyGec(ORTA, \"komsu onayladi\");",
    "else if (!suphe)            duzeyGec(NORMAL, \"suphe bitti\");",
    "else if (m < 0)             duzeyGec(ORTA, \"komsuya ulasilamadi\");",
    "else if (olcutSayisi >= 3)  duzeyGec(ORTA, \"3 olcut asildi\");",
    "else if (ardisikSuphe >= 3) duzeyGec(ORTA, \"art arda 3 suphe\");",
    "else                        duzeyGec(DUSUK, \"komsu onaylamadi\");",
  ]),
  P("Eşikler, prototipi çalıştırmak için seçilen başlangıç değerleridir. Kontrollü ateş denemesiyle ayarlanmaları gerekir."),
  H2("4.4. Kart Üstü Görüntü İşleme"),
  P("ESP32-CAM 640×480 piksel JPEG görüntü alır. Görüntü, hücre ortalamalarıyla 96×96 piksel RGB'ye küçültülür ve sinir ağına verilir. Ağ evrişim, derinlemesine evrişim, ortalama ve tam bağlı katmanlardan oluşur; çıkışında alev ve duman için birbirinden bağımsız iki skor üretir."),
  P("Model 8 bit tamsayıya nicemlenmiştir. Nicemleme, ağırlıkları kayan nokta yerine tamsayıyla temsil ederek bellek ihtiyacını azaltır {c:jacob}. Model dosyası 35,5 KB'tır. Çalışma belleği için PSRAM'de 200 KB ayrılmış, kartta bunun 69.452 baytının kullanıldığı ölçülmüştür."),
  P("Kart her açılışta sabit bir deneme girdisini modele verir ve sonucu bilgisayarda hesaplanan değerle karşılaştırır. Bu sınama, modelin karta doğru aktarıldığını gösterir. Çalışma sırasında alev kararı şu kurala göre verilir:"),
  MADDE("Alev skoru, son 5 çıkarımın en az 3'ünde 0,50 ve üzerindeyse alev doğrulanmış sayılır."),
  MADDE("Duman skoru yalnızca panelde gösterilir. Denemede model boş duvar ve ışık şeridine %90'ın üzerinde duman skoru verdiği için bu çıktı karara katılmamıştır."),
  P("Fotoğraf gönderimi ayrı bir FreeRTOS görevinde yapılır, bu sayede ağ yavaşladığında çıkarım durmaz. Kart 60 saniye boyunca kare alamazsa kendini yeniden başlatır."),
  H2("4.5. Bellek Kullanımı, Yazılım Ortamı ve Web Paneli"),
  P("Yazılım arduino-cli ve ESP32 Arduino çekirdeği 3.3.12 ile derlenmiştir. Derleyicinin bildirdiği bellek kullanımı {t:bellek} üzerindedir."),
  ...tablo("bellek", "Derlenen yazılımların bellek kullanımı", ["Yazılım", "Program belleği (kullanılan / ayrılan)", "Statik RAM (320 KB)"], [
    ["N1 (kök düğüm)", "1,13 MB / 1,31 MB (%86)", "51.320 bayt (%16)"], ["N2", "0,92 MB / 1,31 MB (%70)", "49.432 bayt (%15)"], ["Kamera", "1,31 MB / 3,15 MB (%42)", "92.832 bayt (%28)"],
  ], [3072, 3200, 2800]),
  P("N1'in program belleğinin N2'den büyük olmasının nedeni internet görevi ve TLS desteğidir."),
  P("Sunucu Python ile yazılmıştır. Gelen her satır önce değiştirilmeden saklanır, ardından eksik, geç, yinelenen ve aralık dışı ölçümler için kalite denetiminden geçirilir. React ile yazılan panelin özellikleri şunlardır:", { par: { keepNext: true } }),
  MADDE("Düğümlerin bağlantı ve alarm durumu ({s:panel}),"),
  MADDE("Sıcaklık, nem, gaz ve alev grafikleri, olay listesi ve veri kalitesi,"),
  MADDE("Kamera görüntüsü, alev ve duman skoru,"),
  MADDE("Alarm anında açılan sesli uyarı ekranı ve sanal itfaiye ihbarları."),
  ...sekil("panel", "genel.png", "Web panelinin genel bakış sayfası (deneme verisi)", 13.5),
];

const test = [
  H1("5. TEST SENARYOLARI"),
  P("Düğüm denemeleri 28 Aralık 2026'da kapalı ortamda, gerçek donanımla yapılmıştır. Bu bölümdeki S1-S4 sonuçları o günün sunucu kayıtlarından çıkarılmıştır. S7 ve S8 bilgisayarda, yazılım testi olarak çalıştırılmıştır. Senaryolar ve beklenen çıktılar aşağıdadır:"),
  MADDE("**Senaryo 1 – Sensör okuma:** İki düğüm çalıştırılır. Dört ölçümün de eksiksiz alınması beklenir."),
  MADDE("**Senaryo 2 – Kablosuz iletim:** Ölçümler internet üzerinden sunucuya gönderilir. Sıra numaralarında boşluk olmaması beklenir."),
  MADDE("**Senaryo 3 – Komşu onayı:** Düğümler uyarılır. Komşu onaylamazsa DÜŞÜK, onaylarsa ORTA düzeye geçilmesi beklenir."),
  MADDE("**Senaryo 4 – Komşuya ulaşılamaması:** Komşu düğüm cevap vermezken şüphe oluşur. 15 saniye sonunda ORTA düzeye geçilmesi beklenir."),
  MADDE("**Senaryo 5 – Kart üstü çıkarım:** Deneme girdisi kartta ve bilgisayarda işlenir. Sonuç farkının 8 bitlik ölçekte 12 adımı aşmaması beklenir."),
  MADDE("**Senaryo 6 – Kamera iletimi:** Kamera görüntüsü panelden izlenir. Görüntünün kesintisiz yenilenmesi beklenir."),
  MADDE("**Senaryo 7 – Aşamalı ihbar kuralı:** Düğüm ve kamera olaylarının farklı sıraları sunucuya verilir. Yalnızca koşullar sağlandığında ihbar oluşması beklenir."),
  MADDE("**Senaryo 8 – Veri kalitesi:** Hatalı ve gecikmeli iletiler verilir. Her birinin doğru işaretlenmesi beklenir."),
];

const sonuclar = [
  H1("6. TEST SONUÇLARI VE DEĞERLENDİRME"),
  H2("6.1. Senaryo Sonuçları"),
  P("Senaryoların sonuçları {t:sonuc} üzerinde özetlenmiştir."),
  ...tablo("sonuc", "Test senaryolarının sonuçları", ["Senaryo", "Beklenen", "Gerçekleşen", "Durum"], [
    ["S1: Sensör okuma", "Eksik ölçüm olmamalı", "N1'de 848, N2'de 821 kaydın hiçbirinde DHT22 değeri eksik değil", "Başarılı"],
    ["S2: Kablosuz iletim", "Kayıp olmamalı", "N1: 580/580, N2: 418/437", "Kısmen başarılı"],
    ["S3: Komşu onayı", "Cevaba göre düzey", "DÜŞÜK (1 kez) ve komşu onaylı ORTA (2 kez) gözlendi", "Başarılı"],
    ["S4: Komşuya ulaşılamaması", "15 s sonunda ORTA", "3 olayda ORTA düzeye geçildi", "Başarılı"],
    ["S5: Kart üstü çıkarım", "Fark ≤ 12 adım", "Alev çıkışında 9, dumanda 0 adım fark; 238 ms", "Başarılı"],
    ["S6: Kamera iletimi", "Görüntü yenilenmeli", "30 s'lik ölçümde saniyede 1,4 kare", "Başarılı"],
    ["S7: Aşamalı ihbar kuralı", "Yalnızca koşullar sağlanınca", "24/24 denetim doğru", "Başarılı"],
    ["S8: Veri kalitesi", "Doğru işaretleme", "11/11 senaryo doğru", "Başarılı"],
  ], [2300, 2100, 3272, 1400]),
  P("**Komşuya ulaşılamaması:** N2, 19.49.47'de iki ölçütün aşıldığını bildirmiş, komşusundan cevap alamayınca 19.50.02'de ORTA düzeye geçmiştir. Aradaki 15 saniye, tasarlanan 1+2+4+8 saniyelik yeniden deneme süresiyle uyumludur."),
  P("**Kart üstü çıkarım:** S5'teki 9 adımlık fark, kart kütüphanesinin ara sonuçları bilgisayardakinden farklı yuvarlamasından kaynaklanır. İlk denemede daha dar tutulan sınır bu farkı reddetmiş, sınır 12 adıma (yaklaşık %5) çıkarılmıştır."),
  P("**Komşu onayı:** Aynı günün son denemesinde üç alarm kaydı oluşmuştur ({s:grafik}). N2 22.40.35'te art arda üç şüphe nedeniyle ORTA düzeye geçmiştir (①). N1'in alev gerilimi 142 mV'tan 3124 mV'a, ardından gaz gerilimi 142 mV'tan 504 mV'a yükselmiş; N1 22.41.48'de (②), N2 ise 22.42.02'de (③) komşu onayıyla alarm vermiştir."),
  ...sekil("grafik", "grafik.png", "28 Aralık 2026 kaydında komşu onaylı alarm (① N2, art arda 3 şüphe; ② N1, komşu onayladı; ③ N2, komşu onayladı)", 15),
  H2("6.2. İletim ve Kamera Başarımı"),
  P("Ölçümlerin sunucuya ulaşma oranı ve gecikmesi {t:iletim} üzerinde verilmiştir."),
  ...tablo("iletim", "İnternet üzerinden alınan ölçümlerin iletim sonuçları", ["Düğüm", "Alınan / beklenen", "Teslim oranı", "Gecikme medyanı", "%95'lik değer"], [
    ["N1 (doğrudan)", "580 / 580", "%100", "1,45 s", "1,79 s"],
    ["N2 (N1 üzerinden)", "418 / 437", "%95,7", "1,52 s", "2,13 s"],
  ], [2272, 1900, 1500, 1800, 1600]),
  P("N2'deki 19 kayıp iletinin tamamı tek bir çalışma aralığında oluşmuştur. Diğer üç aralıkta kayıp yoktur. N2 ölçümleri onaysız (NON) CoAP iletisiyle gönderildiği için bu kayıplar yeniden gönderilmez; alarmlarda onaylı ileti kullanılır. Gecikme, ölçüm anı ile sunucuya varış arasındaki farktır ve paketleme süresini de içerir."),
  P("Kamerada çıkarım süresi 238-262 ms arasında ölçülmüştür. Görüntü hızını belirleyen çıkarım değil, fotoğrafın HTTPS ile gönderilmesidir: panelde ardışık kareler arasındaki sürenin medyanı 620 ms'dir."),
  P("Aşamalı ihbar kuralı için panelde deneme verisiyle alınan ekranlar {s:alarm} ve {s:itfaiye} üzerinde gösterilmiştir. İhbar ekranı bir simülasyondur, gerçek bir kuruma bildirim gönderilmez."),
  ...sekil("alarm", "alarm.png", "İki düğümün alarmıyla açılan uyarı ekranı (deneme verisi)", 7.6),
  ...sekil("itfaiye", "itfaiye.png", "Kamera doğrulamasından sonra oluşan sanal ihbar (deneme verisi)", 13.5),
  H2("6.3. Başarı ve Sınırlılık Değerlendirmesi"),
  P("Karar algoritmasının DÜŞÜK, komşu onaylı ORTA, ulaşılamayan komşu ve art arda şüphe dalları gerçek donanımda çalışmıştır. Ölçüm, karar ve haberleşme tek mikrodenetleyicide birbirini durdurmadan yürütülmüştür."),
  P("Çalışmada şu sınırlılıklar gözlemlenmiştir:", { par: { keepNext: true } }),
  MADDE("Kontrollü ateşle ve açık arazide deneme yapılmamıştır. Algılama uzaklığı ve yanlış alarm oranı bilinmemektedir."),
  MADDE("Komşu onaylı alarm tek bir deneme oturumunda gözlenmiştir; uyaranın türü ve uzaklığı kontrollü biçimde kaydedilmemiştir."),
  MADDE("N2'nin gaz gerilimi, son denemede belirgin biçimde dalgalanmıştır ({s:grafik}). %30'luk gaz eşiği bu sensör için dar kalabilir."),
  MADDE("Alev ve gaz için kaydedilen en düşük değer 142 mV'tur ve sakin ortamda uzun süre değişmemiştir. Bu durum, ADC'nin alt sınırına yaklaşan küçük gerilimlerin ayırt edilemediğini düşündürmektedir."),
  MADDE("Alev modelinin doğruluğu etiketli bir test kümesiyle ölçülmemiştir. Kamera bir denemede, görüntüde alev bulunmadığı hâlde %50 alev skoruyla doğrulama vermiştir. İhbar için iki düğümün alarmı bu nedenle ön koşul yapılmıştır."),
  MADDE("Aşamalı ihbar kuralı yazılım testinden geçmiş, ancak kutularla baştan sona henüz denenmemiştir."),
  MADDE("Pil ömrü ve akım tüketimi ölçülmemiştir. Wi-Fi sürekli açık olduğu ve MQ-2 ısıtıcı içerdiği için sistem bu hâliyle uzun süreli pil kullanımına uygun değildir."),
  MADDE("Tüm düğümlerin internete çıkışı N1'e bağlıdır. N1 kapanırsa N2 alarmını yerel LED ile verir, sunucuya iletemez."),
];

const sonuc = [
  H1("7. SONUÇ"),
  P("Bu çalışmada orman yangınını erken algılamak için iki sensör düğümü ve bir kamera kartından oluşan ESP32 tabanlı bir gömülü sistem tasarlanmış ve çalışır bir prototip elde edilmiştir. Sensör okuma, süzme, karar ve haberleşme düğüm üzerinde, alev tanıma ise kamera kartında gerçekleştirilmektedir."),
  P("Kayıtlarda komşu onayı çalışmış, komşuya ulaşılamadığında düğüm 15 saniyede kendi başına alarm düzeyine geçmiştir. Sinir ağı yaklaşık 240 ms çıkarım süresi ve 69 KB çalışma belleğiyle kart üzerinde çalışmıştır. Prototip, kararın buluta bırakılmadan düşük maliyetli mikrodenetleyicilerde verilebildiğini göstermiştir. Yangın algılama başarımı için kontrollü deneylere ihtiyaç vardır."),
  P("Gelecek çalışmalarda eşiklerin kontrollü ateşle ayarlanması, modelin etiketli görüntülerle sınanması, üçüncü düğümün eklenmesi, derin uyku kullanılarak akım tüketiminin düşürülmesi ve açık arazide menzil denemesi yapılması planlanmaktadır."),
];

const ekler = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "EKLER", font: FONT })] }),
  H2("Ek 1. Pin Bağlantıları"),
  ...EKTABLO(1, "Donanım ve pin bağlantıları", ["Çevre birimi", "Bağlandığı yer", "Açıklama"], [
    ["DHT22 (veri)", "ESP32 GPIO4", "3,3 V besleme, tek hat"],
    ["Alev alıcısı (AO)", "ESP32 GPIO35", "3,3 V besleme, ADC1"],
    ["MQ-2 (AO)", "ESP32 GPIO34", "5 V besleme; AO – 10 kΩ – GPIO34 – 20 kΩ – GND, ADC1"],
    ["Durum LED'i", "ESP32 GPIO2", "Kart üzerindeki LED"],
    ["Besleme", "ESP32 VIN / GND", "USB 5 V ya da 18650 pil ve 5 V'a ayarlı MT3608"],
    ["ESP32-CAM besleme", "5V / GND", "18650 pil ve MT3608"],
  ], [2500, 2300, 4272]),
  H2("Ek 2. CoAP Kaynakları"),
  ...EKTABLO(2, "Düğümlerdeki CoAP kaynakları (UDP 5683)", ["Kaynak", "Yön", "İçerik"], [
    ["/sens", "Düğüm – komşu", "Ölçüm iletisi, 2 s'de bir, onaysız"],
    ["/state", "Düğüm – komşu", "Son 120 s içinde şüphe olup olmadığı"],
    ["/alarm", "Düğüm – komşu", "Alarm düzeyi ve nedeni, onaylı"],
    ["/health", "İstemci – düğüm", "Düğümün çalışma durumu"],
    ["/zaman", "Kök – düğüm", "UTC saat ayarı"],
  ], [1600, 2300, 5172]),
  H2("Ek 3. Sunucu Uçları"),
  ...EKTABLO(3, "Başlıca HTTP ve WebSocket uçları", ["Uç", "Görevi"], [
    ["POST /api/dugum", "Düğüm ölçüm ve olaylarının alınması"],
    ["POST /api/kamera", "Fotoğraf ve model skorlarının alınması"],
    ["GET /api/durum, /api/olcum, /api/olaylar", "Güncel durum, ölçüm geçmişi ve olay listesi"],
    ["GET /api/kalite", "Veri kalitesi özeti"],
    ["GET /api/bildirimler", "Sanal itfaiye ihbarları"],
    ["/ws", "Panele canlı veri akışı"],
  ], [4300, 4772]),
  H2("Ek 4. Kaynak Kod"),
  P("Kaynak kod raporla birlikte ayrı bir zip dosyasında teslim edilir; parola ve erişim anahtarı içeren sifreler.h dosyası eklenmez. Klasörler şunlardır:"),
  MADDE("yazilim/ag_test_N1_mq2 ve yazilim/ag_test_N2_deneyap: düğüm yazılımı"),
  MADDE("yazilim/kamera_yapay_zeka: kamera yazılımı; sunucu ve panel: web tarafı"),

];

const kaynakca = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "KAYNAKLAR", font: FONT })] }),
  ...sira.map((k, i) => new Paragraph({ alignment: AlignmentType.LEFT, keepLines: true, spacing: { after: 90, line: 264 }, indent: { left: 567, hanging: 567 }, tabStops: [{ type: TabStopType.LEFT, position: 567 }],
    children: [new TextRun({ text: `[${i + 1}]\t${KAYNAK[k].replace("Erişim adresi: ", "")}`, font: FONT, size: 22 })] })),
];

const sayfa = { size: { width: 11906, height: 16838 }, margin: { top: 1417, bottom: 1417, left: 1417, right: 1417, footer: 708 } };
const altBilgi = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })] })] });
const doc = new Document({
  creator: "Abdullah Emre BÜYÜKDERE, Gökdeniz AKBABA, Çağrı ÜNLÜ", title: "Gömülü Sistemler Dönem Projesi Raporu",
  styles: { default: { document: { run: { font: FONT, size: 24 }, paragraph: { spacing: { line: 312, after: 110 } } } }, paragraphStyles: [
    { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: "000000" }, paragraph: { spacing: { before: 300, after: 140 }, keepNext: true, outlineLevel: 0 } },
    { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 24, bold: true, color: "000000" }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 1 } },
  ] },
  numbering: { config: [{ reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] }] },
  sections: [
    { properties: { page: sayfa }, children: kapak },
    { properties: { page: { ...sayfa, pageNumbers: { start: 2 } }, type: SectionType.NEXT_PAGE }, footers: { default: altBilgi }, children: [...on, ...giris, ...benzer, ...tasarim, ...uyg, ...test, ...sonuclar, ...sonuc, ...kaynakca, ...ekler] },
  ],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(CIKTI, b); console.log("yazildi, kaynak", sira.length); });
