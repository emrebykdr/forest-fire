import { useEffect, useState } from "react"
import { AlertTriangle, Clock, Power, RefreshCw, TrendingUp, FileWarning } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Bos, DuzeyRozeti, SayfaBaslik, Secici } from "@/components/ortak"
import { getir, useCanli, useSimdi, type Duzey, type Olay } from "@/lib/veri"
import { turkce, OLAY_AD, once, saat, tarih } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const IKON: Record<string, typeof Clock> = {
  acilis: Power,
  saat_ayarlandi: Clock,
  duzey: TrendingUp,
  alarm: AlertTriangle,
  YENIDEN_BASLADI: RefreshCw,
  BOZUK_MESAJ: FileWarning,
}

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
        metin: `${kim} alarm verdi${al?.neden ? ": " + turkce(al.neden) : a.neden ? ": " + turkce(String(a.neden)) : ""}${al?.olcut ? ` (${al.olcut} ölçüt)` : ""}, kök düğüm kaydetti`,
        duzey: (al?.duzey ?? a.duzey) as Duzey,
      }
    }
    case "YENIDEN_BASLADI":
      return { metin: `Açılış numarası ${a.onceki_boot} → ${a.yeni_boot}. Sunucu sıra numarasını sıfırladı` }
    case "BOZUK_MESAJ":
      return { metin: "Mesaj çözümlenemedi, ham dosyada saklandı" }
    default:
      return { metin: JSON.stringify(a) }
  }
}

export function OlayListesi({ olaylar }: { olaylar: Olay[] }) {
  const { saatFarki } = useCanli()
  useSimdi(5000)
  if (!olaylar.length) return <Bos>Olay yok</Bos>
  return (
    <ul className="space-y-3">
      {olaylar.map((o, i) => {
        const Ikon = IKON[o.tur] ?? Clock
        const { metin, duzey } = olayAciklama(o)
        const onemli = o.tur === "alarm"
        return (
          <li key={(o.id ?? "") + "-" + i} className="flex gap-3">
            <span
              className={cn(
                "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted",
                onemli && "bg-duzey-orta/15 text-duzey-orta",
              )}
            >
              <Ikon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium">{OLAY_AD[o.tur] ?? o.tur}</span>
                {o.dugum && <span className="font-mono text-xs text-muted-foreground">{o.tur === "alarm" ? alarmDugumu(o) : o.dugum}</span>}
                {duzey && <DuzeyRozeti duzey={duzey} kucuk />}
                <span className="sayi ml-auto shrink-0 font-mono text-xs text-muted-foreground" title={tarih(o.alis)}>
                  {once(Date.now() + saatFarki - o.alis)}
                </span>
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground" title={metin}>
                {metin}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const TURLER: [string, string][] = [
  ["", "Hepsi"],
  ["alarm", "Alarm"],
  ["duzey", "Düzey"],
  ["acilis", "Açılış"],
  ["YENIDEN_BASLADI", "Yeniden başlama"],
  ["saat_ayarlandi", "Saat"],
]

export default function Olaylar() {
  const { durum, dinle } = useCanli()
  const [tur, setTur] = useState("")
  const [dugum, setDugum] = useState("")
  const [olaylar, setOlaylar] = useState<Olay[] | null>(null)

  useEffect(() => {
    let iptal = false
    const q = new URLSearchParams({ limit: "500" })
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

  const dugumler: [string, string][] = [["", "Hepsi"], ...(durum?.dugumler.map((d) => [d.dugum, d.dugum] as [string, string]) ?? [])]

  return (
    <>
      <SayfaBaslik
        baslik="Olaylar ve alarmlar"
        aciklama="Düğümlerin bildirdiği olaylar (açılış, saat, düzey, alarm) ve sunucunun tespit ettikleri. Kayıtlar silinmez."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Secici deger={tur} secenekler={TURLER} degis={setTur} />
        <Secici deger={dugum} secenekler={dugumler} degis={setDugum} />
        <span className="text-xs text-muted-foreground">{olaylar ? `${olaylar.length} kayıt` : ""}</span>
      </div>
      <Card className="py-0">
        <CardContent className="px-0">
          {!olaylar ? (
            <div className="p-6 text-sm text-muted-foreground">Yükleniyor…</div>
          ) : olaylar.length === 0 ? (
            <div className="p-6">
              <Bos>Bu filtreye uyan olay yok</Bos>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40 pl-4">Zaman</TableHead>
                  <TableHead className="w-20">Düğüm</TableHead>
                  <TableHead className="w-40">Olay</TableHead>
                  <TableHead>Ayrıntı</TableHead>
                  <TableHead className="w-28 pr-4 text-right">Kaynak</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {olaylar.map((o, i) => {
                  const { metin, duzey } = olayAciklama(o)
                  return (
                    <TableRow key={(o.id ?? "c") + "-" + i} className={o.tur === "alarm" ? "bg-duzey-orta/5" : ""}>
                      <TableCell className="sayi pl-4 font-mono text-xs" title={tarih(o.alis)}>
                        {new Date(o.alis).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" })} {saat(o.alis)}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{o.tur === "alarm" ? alarmDugumu(o) : (o.dugum ?? "—")}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2 text-sm">
                          {OLAY_AD[o.tur] ?? o.tur}
                          {duzey && <DuzeyRozeti duzey={duzey} kucuk />}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground" title={metin}>
                        {metin}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-mono text-xs text-muted-foreground">{o.kaynak ?? ""}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  )
}
