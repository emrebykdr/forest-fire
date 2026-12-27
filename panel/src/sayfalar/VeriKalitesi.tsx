import { useEffect, useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Bos, Secici } from "@/components/ortak"
import { getir, useCanli, type Kalite } from "@/lib/veri"
import { BAYRAK_ACIKLAMA, saat as saatYaz, sayi, yuzde } from "@/lib/bicim"
import { cn } from "@/lib/utils"

const ARALIKLAR: [number, string][] = [
  [1, "1 sa"],
  [24, "24 sa"],
  [168, "7 gün"],
]

const ms = (v: number | null) => (v == null ? "—" : v < 1000 ? `${sayi(v)} ms` : `${sayi(v / 1000, 1)} sn`)

function Ozet({ baslik, deger, alt, vurgu }: { baslik: string; deger: string; alt: string; vurgu?: string }) {
  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="text-[13px] text-muted-foreground">{baslik}</div>
      <div className={cn("olcu mt-3 text-2xl md:text-[28px] md:leading-[34px]", vurgu)}>{deger}</div>
      <div className="etiket-mono mt-2 text-muted-foreground">{alt}</div>
    </div>
  )
}

export default function VeriKalitesi() {
  const { durum } = useCanli()
  const [saat, setSaat] = useState(24)
  const [k, setK] = useState<Kalite | null>(null)
  useEffect(() => {
    let iptal = false
    const f = () => getir<Kalite>(`/api/kalite?saat=${saat}`).then((x) => !iptal && setK(x))
    f()
    const z = setInterval(f, 15_000)
    return () => {
      iptal = true
      clearInterval(z)
    }
  }, [saat])

  const dugumler = k ? Object.entries(k.dugumler) : []
  const bayraklar = Object.keys(BAYRAK_ACIKLAMA).filter((b) => b !== "IYI")
  const grafik = bayraklar
    .map((b) => ({ ad: BAYRAK_ACIKLAMA[b][0], ...Object.fromEntries(dugumler.map(([d, x]) => [d, x.bayraklar[b] ?? 0])) }))
    .filter((r) => dugumler.some(([d]) => (r as Record<string, number | string>)[d] as number > 0))
  const config = Object.fromEntries(dugumler.map(([d], i) => [d, { label: d, color: `var(--chart-${i + 1})` }]))
  const top = (f: (x: Kalite["dugumler"][string]) => number) => dugumler.reduce((s, [, x]) => s + f(x), 0)
  const mesaj = top((x) => x.mesaj)
  const iyiT = top((x) => x.iyi)
  const sonAlis = durum?.dugumler.length ? Math.max(...durum.dugumler.map((d) => d.alis)) : 0
  const renkAd = (b: string) =>
    b === "IYI" ? "text-primary" : k?.gruplar.yanlis.includes(b) ? "text-metin-yuksek" : k?.gruplar.bilgi.includes(b) ? "text-muted-foreground" : "text-foreground"

  return (
    <>
      {!k ? (
        <Bos>Yükleniyor…</Bos>
      ) : dugumler.length === 0 ? (
        <Bos>Bu aralıkta ölçüm yok</Bos>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Ozet baslik="Gelen ölçüm" deger={sayi(mesaj)} alt="Ham dosyada değiştirilmeden saklanır" />
            <Ozet baslik="İşlenmiş geçerli veri" deger={mesaj ? yuzde(iyiT / mesaj, 1) : "—"} alt="Alarm ve model eğitimi için hazır" vurgu="text-primary" />
            <Ozet baslik="Bayat / hatalı işaretli" deger={`${sayi(top((x) => x.bayat))} / ${sayi(top((x) => x.yanlis))}`} alt="Silinmez, ayrı işaretlenir" />
            <Ozet
              baslik="Son veri alınma"
              deger={sonAlis ? saatYaz(sonAlis) : "—"}
              alt={"Medyan gecikme: " + dugumler.map(([d, x]) => `${d} ${ms(x.gecikme_ms.medyan)}`).join(" · ")}
            />
          </div>

          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
              <div>
                <h2 className="baslik text-lg tracking-[-0.01em]">Düğüm bazlı kalite ölçütleri</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">Kayıp mesajlar, yeniden başlamalar ve bayraklı ölçümler ham veriden ayrı işlenir.</p>
              </div>
              <Secici etiket="Zaman aralığı" deger={saat} secenekler={ARALIKLAR} degis={setSaat} />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">Düğüm</TableHead>
                  <TableHead>Gelen mesaj</TableHead>
                  <TableHead>Kayıp</TableHead>
                  <TableHead>Veri kaybı</TableHead>
                  <TableHead>Geçerli veri</TableHead>
                  <TableHead>Bayat</TableHead>
                  <TableHead>Hatalı</TableHead>
                  <TableHead>Yeniden başlama</TableHead>
                  <TableHead className="pr-6 text-right">Gecikme (medyan / %95)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="sayi font-mono text-[13px]">
                {dugumler.map(([d, x]) => (
                  <TableRow key={d}>
                    <TableCell className="pl-6 font-semibold">{d}</TableCell>
                    <TableCell>{sayi(x.mesaj)}</TableCell>
                    <TableCell>{sayi(x.kayip)}</TableCell>
                    <TableCell className={x.kayip_oran > 0.02 ? "text-metin-orta" : ""}>{yuzde(x.kayip_oran, 2)}</TableCell>
                    <TableCell className="text-primary">{x.mesaj ? yuzde(x.iyi / x.mesaj, 1) : "—"}</TableCell>
                    <TableCell>{sayi(x.bayat)}</TableCell>
                    <TableCell className={x.yanlis ? "text-metin-yuksek" : ""}>{sayi(x.yanlis)}</TableCell>
                    <TableCell>{sayi(x.yeniden_basladi)}</TableCell>
                    <TableCell className="pr-6 text-right">
                      {ms(x.gecikme_ms.medyan)} / {ms(x.gecikme_ms.p95)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>

          <div className="grid gap-4 lg:grid-cols-5">
            <section className="min-w-0 rounded-xl border bg-card p-6 lg:col-span-2">
              <h3 className="baslik text-lg tracking-[-0.01em]">Bayrak dağılımı</h3>
              <p className="mt-1 text-[13px] text-muted-foreground">Bir ölçüm birden çok kalite bayrağı taşıyabilir.</p>
              <div className="mt-5">
                {grafik.length ? (
                  <ChartContainer config={config} className="h-[220px] w-full">
                    <BarChart data={grafik} margin={{ left: 0, right: 8 }} accessibilityLayer={false}>
                      <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
                      <XAxis dataKey="ad" tickLine={false} axisLine={false} fontSize={11} interval={0} />
                      <YAxis width={36} tickLine={false} axisLine={false} fontSize={11} fontFamily="IBM Plex Mono, monospace" allowDecimals={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      {dugumler.map(([d]) => (
                        <Bar key={d} dataKey={d} fill={`var(--color-${d})`} radius={[3, 3, 0, 0]} maxBarSize={36} />
                      ))}
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <Bos>Bu aralıkta hiçbir ölçüm bayrak almadı</Bos>
                )}
              </div>
            </section>
            <section className="min-w-0 rounded-xl border bg-card p-6 lg:col-span-3">
              <h3 className="baslik text-lg tracking-[-0.01em]">Bayraklar ne anlama geliyor</h3>
              <dl className="mt-4 grid gap-x-8 text-[13px] sm:grid-cols-2">
                {Object.entries(BAYRAK_ACIKLAMA).map(([b, [ad, acik]]) => (
                  <div key={b} className="border-b py-2.5">
                    <dt className={cn("font-medium", renkAd(b))}>
                      {ad}
                      {k.gruplar.bayat.includes(b) && " · bayat"}
                      {k.gruplar.yanlis.includes(b) && " · hatalı"}
                    </dt>
                    <dd className="mt-0.5 text-muted-foreground">{acik}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </>
  )
}
