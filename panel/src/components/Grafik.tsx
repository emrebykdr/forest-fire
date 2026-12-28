import { CartesianGrid, Line, LineChart, ReferenceArea, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { saat, saatDk, sayi } from "@/lib/bicim"

export interface Seri {
  anahtar: string
  ad: string
  renk: string
  kesik?: boolean
}

export interface Bolge {
  bas: number
  bit: number
  renk: string
}

export function Grafik({
  veri,
  seriler,
  birim,
  ondalik = 0,
  yukseklik = 200,
  bolgeler = [],
  alan,
  bosluklariBirlestir = false,
}: {
  veri: Record<string, number | null>[]
  seriler: Seri[]
  birim: string
  ondalik?: number
  yukseklik?: number
  bolgeler?: Bolge[]
  alan?: [number, number]
  bosluklariBirlestir?: boolean
}) {
  const config: ChartConfig = Object.fromEntries(seriler.map((s) => [s.anahtar, { label: s.ad, color: s.renk }]))
  const [t0, t1] = alan ?? [veri[0]?.t ?? 0, veri[veri.length - 1]?.t ?? 0]
  const isaretler = t1 > t0 ? Array.from({ length: 6 }, (_, i) => Math.round(t0! + ((t1! - t0!) * i) / 5)) : []
  return (
    <ChartContainer config={config} className="w-full" style={{ height: yukseklik }}>
      <LineChart data={veri} margin={{ top: 6, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
        <XAxis
          dataKey="t"
          type="number"
          domain={[t0 ?? 0, t1 ?? 0]}
          ticks={isaretler}
          tickFormatter={(v) => saatDk(v)}
          tickLine={false}
          axisLine={false}
          fontSize={11}
          fontFamily="IBM Plex Mono, monospace"
          tickMargin={8}
        />
        <YAxis
          width={48}
          tickLine={false}
          axisLine={false}
          fontSize={11}
          fontFamily="IBM Plex Mono, monospace"
          domain={["auto", "auto"]}
          tickFormatter={(v) => sayi(v, ondalik)}
        />
        {bolgeler.map((b, i) => (
          <ReferenceArea key={i} x1={b.bas} x2={b.bit} fill={b.renk} fillOpacity={0.16} strokeOpacity={0} ifOverflow="hidden" />
        ))}
        <ChartTooltip
          cursor={{ strokeOpacity: 0.3 }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, p) => (p?.[0]?.payload?.t ? saat(p[0].payload.t) : "")}
              formatter={(v, ad) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{config[String(ad)]?.label}</span>
                  <span className="sayi font-mono font-medium">
                    {sayi(Number(v), ondalik)} {birim}
                  </span>
                </div>
              )}
            />
          }
        />
        {seriler.map((s) => (
          <Line
            key={s.anahtar}
            dataKey={s.anahtar}
            type="monotone"
            stroke={`var(--color-${s.anahtar})`}
            strokeWidth={1.6}
            strokeDasharray={s.kesik ? "4 4" : undefined}
            strokeOpacity={s.kesik ? 0.7 : 1}
            dot={false}
            connectNulls={bosluklariBirlestir}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  )
}
