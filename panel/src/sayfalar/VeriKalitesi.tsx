import { useEffect, useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Bos, SayfaBaslik, Secici } from "@/components/ortak"
import { getir, type Kalite } from "@/lib/veri"
import { BAYRAK_ACIKLAMA, sayi, yuzde } from "@/lib/bicim"

const ARALIKLAR: [number, string][] = [
  [1, "1 sa"],
  [24, "24 sa"],
  [168, "7 gün"],
]

const ms = (v: number | null) => (v == null ? "—" : v < 1000 ? `${sayi(v)} ms` : `${sayi(v / 1000, 1)} sn`)

export default function VeriKalitesi() {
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

  return (
    <>
      <SayfaBaslik
        baslik="Veri kalitesi"
        aciklama="Kayıp ve tekrar mesajlar, yeniden başlamalar, gecikme ve hatalı ölçümler. Bayraklı veri silinmez, alarm ve model eğitiminde ayrı tutulur."
        sag={<Secici deger={saat} secenekler={ARALIKLAR} degis={setSaat} />}
      />

      {!k ? (
        <Bos>Yükleniyor…</Bos>
      ) : dugumler.length === 0 ? (
        <Bos>Bu aralıkta ölçüm yok</Bos>
      ) : (
        <>
          <Card className="py-0">
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Düğüm</TableHead>
                    <TableHead className="text-right">Gelen mesaj</TableHead>
                    <TableHead className="text-right">Kayıp mesaj</TableHead>
                    <TableHead className="text-right">Veri kaybı</TableHead>
                    <TableHead className="text-right">İyi veri</TableHead>
                    <TableHead className="text-right">Bayat</TableHead>
                    <TableHead className="text-right">Hatalı</TableHead>
                    <TableHead className="text-right">Yeniden başlama</TableHead>
                    <TableHead className="pr-4 text-right">Gecikme medyan / %95</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="sayi font-mono text-[13px]">
                  {dugumler.map(([d, x]) => (
                    <TableRow key={d}>
                      <TableCell className="pl-4 font-medium">{d}</TableCell>
                      <TableCell className="text-right">{sayi(x.mesaj)}</TableCell>
                      <TableCell className="text-right">{sayi(x.kayip)}</TableCell>
                      <TableCell className={"text-right " + (x.kayip_oran > 0.02 ? "text-duzey-orta" : "")}>
                        {yuzde(x.kayip_oran, 2)}
                      </TableCell>
                      <TableCell className="text-right">{x.mesaj ? yuzde(x.iyi / x.mesaj, 1) : "—"}</TableCell>
                      <TableCell className="text-right">{sayi(x.bayat)}</TableCell>
                      <TableCell className={"text-right " + (x.yanlis ? "text-duzey-dusuk" : "")}>{sayi(x.yanlis)}</TableCell>
                      <TableCell className="text-right">{sayi(x.yeniden_basladi)}</TableCell>
                      <TableCell className="pr-4 text-right">
                        {ms(x.gecikme_ms.medyan)} / {ms(x.gecikme_ms.p95)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Bayrak dağılımı</CardTitle>
                <CardDescription>Bir ölçüm birden çok bayrak taşıyabilir</CardDescription>
              </CardHeader>
              <CardContent>
                {grafik.length ? (
                  <ChartContainer config={config} className="h-[240px] w-full">
                    <BarChart data={grafik} margin={{ left: 0, right: 8 }}>
                      <CartesianGrid vertical={false} strokeOpacity={0.5} />
                      <XAxis dataKey="ad" tickLine={false} axisLine={false} fontSize={11} interval={0} />
                      <YAxis width={40} tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      {dugumler.map(([d]) => (
                        <Bar key={d} dataKey={d} fill={`var(--color-${d})`} radius={3} />
                      ))}
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <Bos>Bu aralıkta hiçbir ölçüm bayrak almadı</Bos>
                )}
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Bayraklar ne anlama geliyor</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2.5 text-xs">
                  {Object.entries(BAYRAK_ACIKLAMA).map(([b, [ad, acik]]) => (
                    <div key={b} className="grid grid-cols-[7.5rem_1fr] gap-2">
                      <dt className="font-medium">
                        {ad}
                        {k.gruplar.bayat.includes(b) && <span className="ml-1 text-muted-foreground">· bayat</span>}
                        {k.gruplar.yanlis.includes(b) && <span className="ml-1 text-muted-foreground">· hatalı</span>}
                      </dt>
                      <dd className="text-muted-foreground">{acik}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
