import { useEffect, useMemo, useState } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Bos, DuzeyRozeti, Hap, Secici } from "@/components/ortak"
import { getir, useCanli, useSimdi, type Duzey, type Olay } from "@/lib/veri"
import { turkce, OLAY_AD, saat, tarih } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const RESET_NEDEN: Record<number, string> = {
  1: "güç verildi",
  3: "yazılımla",
  4: "hata (panic)",
  5: "watchdog",
  6: "watchdog",
  7: "watchdog",
  8: "uykudan",
  9: "düşük gerilim",
}

function alarmDugumu(o: Olay) {
  const a = o.ayrinti.alarm as { id?: string } | null | undefined
  const k = o.ayrinti.kaynak as string | undefined
  return a?.id ?? (k?.startsWith("N") ? k : o.dugum)
}

export function olayAciklama(o: Olay): { metin: string; duzey?: Duzey } {
  const a = o.ayrinti
  switch (o.tur) {
    case "acilis":
      return { metin: `Kart açıldı (${RESET_NEDEN[a.neden as number] ?? "neden " + a.neden}), gaz modülü ${a.gaz_modul}` }
    case "saat_ayarlandi":
      return { metin: `Saat ayarlandı, kaynak: ${a.kaynak}` }
    case "duzey":
      return { metin: turkce(String(a.neden ?? "")), duzey: a.duzey as Duzey }
    case "alarm": {
      const al = a.alarm as { duzey?: Duzey; neden?: string; olcut?: number } | null | undefined
      const kim = alarmDugumu(o)
      return {
        metin: `${kim} alarm verdi${al?.neden ? ": " + turkce(al.neden) : a.neden ? ": " + turkce(String(a.neden)) : ""}${al?.olcut ? ` (${al.olcut} ölçüt)` : ""}`,
        duzey: (al?.duzey ?? a.duzey) as Duzey,
      }
    }
    case "itfaiye_sanal":
      if (a.guncelleme) return { metin: `${a.bildirim} numaralı ihbarı ${a.sensor} sensörü de doğruladı (simülasyon)` }
      return { metin: `İtfaiye ekranında ${a.bildirim} numaralı ${a.deneme ? "deneme ihbarı" : "ihbar"} açıldı (simülasyon)` }
    case "YENIDEN_BASLADI":
      return { metin: `Açılış numarası ${a.onceki_boot} → ${a.yeni_boot}. Sunucu sıra numarasını sıfırladı` }
    case "BOZUK_MESAJ":
      return { metin: "Mesaj çözümlenemedi, ham dosyada saklandı" }
    default:
      return { metin: JSON.stringify(a) }
  }
}

/** Olayin turu ve (varsa) duzeyi tek hapta: "Alarm · Orta", "Açılış". */
export function OlayHapi({ o }: { o: Olay }) {
  const { duzey } = olayAciklama(o)
  const ad = OLAY_AD[o.tur] ?? o.tur
  if (duzey) return <DuzeyRozeti duzey={duzey} onEk={ad} />
  return <Hap className="bg-muted text-muted-foreground">{ad}</Hap>
}

export function OlayListesi({ olaylar }: { olaylar: Olay[] }) {
  useSimdi(5000)
  if (!olaylar.length) return <Bos>Olay yok</Bos>
  return (
    <ul className="divide-y">
      {olaylar.map((o, i) => {
        const { metin, duzey } = olayAciklama(o)
        return (
          <li key={(o.id ?? "") + "-" + i} className="flex items-center gap-3 py-2.5 first:pt-0">
            <span className="etiket-mono sayi shrink-0 text-foreground" title={tarih(o.alis)}>
              {saat(o.alis)}
            </span>
            <span className="etiket-mono w-6 shrink-0 font-semibold">{o.tur === "alarm" ? alarmDugumu(o) : (o.dugum ?? "—")}</span>
            <span className="min-w-0 flex-1 truncate text-[13px]" title={metin}>
              {metin}
            </span>
            {duzey ? <DuzeyRozeti duzey={duzey} /> : <Hap className="bg-muted text-muted-foreground">{OLAY_AD[o.tur] ?? o.tur}</Hap>}
          </li>
        )
      })}
    </ul>
  )
}

const TURLER: [string, string][] = [
  ["", "Hepsi"],
  ["alarm", "Alarm"],
  ["itfaiye_sanal", "Sanal ihbar"],
  ["duzey", "Düzey"],
  ["acilis", "Açılış"],
  ["YENIDEN_BASLADI", "Yeniden başlama"],
  ["saat_ayarlandi", "Saat"],
]
const ARALIK: [number, string][] = [
  [24, "24 sa"],
  [168, "7 gün"],
  [720, "30 gün"],
]

export default function Olaylar() {
  const { durum, dinle, saatFarki } = useCanli()
  const simdi = useSimdi(10_000)
  const [tur, setTur] = useState("")
  const [dugum, setDugum] = useState("")
  const [saatAralik, setSaatAralik] = useState(24)
  const [olaylar, setOlaylar] = useState<Olay[] | null>(null)

  useEffect(() => {
    let iptal = false
    const q = new URLSearchParams({ limit: "2000" })
    if (tur) q.set("tur", tur)
    if (dugum) q.set("dugum", dugum)
    getir<Olay[]>("/api/olaylar?" + q).then((o) => !iptal && setOlaylar(o))
    const birak = dinle((m) => {
      if (m.tip !== "olay") return
      if (tur && m.tur !== tur) return
      if (dugum && m.dugum !== dugum && alarmDugumu(m) !== dugum) return
      setOlaylar((o) => [m, ...(o ?? [])])
    })
    return () => {
      iptal = true
      birak()
    }
  }, [tur, dugum, dinle])

  // sunucu zaman suzgeci sunmuyor; son 2000 kayit icinde tarayicida suzulur
  const alt = simdi + saatFarki - saatAralik * 3_600_000
  const gorunen = useMemo(() => olaylar?.filter((o) => o.alis >= alt) ?? null, [olaylar, alt])
  const aktif = durum?.aktif_alarm ?? 0
  const sonAlarm = durum ? Math.max(0, ...durum.dugumler.map((d) => d.son_alarm ?? 0)) : 0
  const dugumler: [string, string][] = [["", "Hepsi"], ...(durum?.dugumler.map((d) => [d.dugum, d.dugum] as [string, string]) ?? [])]

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            {aktif ? (
              <Hap className="bg-zemin-orta text-metin-orta">{aktif} aktif alarm</Hap>
            ) : (
              <Hap className="bg-zemin-normal text-metin-normal">Aktif alarm yok</Hap>
            )}
            <span className="etiket-mono text-muted-foreground">
              Son alarm: {sonAlarm ? `${new Date(sonAlarm).toLocaleDateString("tr-TR")} ${saat(sonAlarm)}` : "kayıt yok"}
            </span>
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Düğümlerin bildirdiği olaylar ve sunucunun tespit ettikleri kalıcı olarak kaydedilir, silinmez.
          </p>
        </div>
        <span className="etiket-mono sayi text-foreground">{gorunen ? `${gorunen.length} kayıt` : ""}</span>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Secici etiket="Olay türü" mono={false} deger={tur} secenekler={TURLER} degis={setTur} />
        <Secici etiket="Düğüm" deger={dugum} secenekler={dugumler} degis={setDugum} />
        <div className="ml-auto">
          <Secici etiket="Zaman aralığı" deger={saatAralik} secenekler={ARALIK} degis={setSaatAralik} />
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border bg-card">
        {!gorunen ? (
          <div className="p-6 text-sm text-muted-foreground">Yükleniyor…</div>
        ) : gorunen.length === 0 ? (
          <div className="p-6">
            <Bos>Bu süzgece uyan olay yok</Bos>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-44 pl-6">Zaman</TableHead>
                <TableHead className="w-20">Düğüm</TableHead>
                <TableHead className="w-48">Olay / seviye</TableHead>
                <TableHead>Ayrıntı</TableHead>
                <TableHead className="w-28 pr-6 text-right">Kaynak</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gorunen.map((o, i) => {
                const { metin } = olayAciklama(o)
                return (
                  <TableRow key={(o.id ?? "c") + "-" + i}>
                    <TableCell className="etiket-mono sayi pl-6 text-foreground" title={tarih(o.alis)}>
                      {new Date(o.alis).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" })} {saat(o.alis)}
                    </TableCell>
                    <TableCell className="etiket-mono font-semibold">{o.tur === "alarm" ? alarmDugumu(o) : (o.dugum ?? "—")}</TableCell>
                    <TableCell>
                      <OlayHapi o={o} />
                    </TableCell>
                    <TableCell className={cn("max-w-md truncate text-[13px]", o.tur === "alarm" && "font-medium")} title={metin}>
                      {metin}
                    </TableCell>
                    <TableCell className="etiket-mono pr-6 text-right text-muted-foreground">{o.kaynak ?? ""}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  )
}
