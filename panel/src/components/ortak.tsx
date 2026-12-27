import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { DUZEY_AD, BAYRAK_ACIKLAMA } from "@/lib/bicim"
import type { Duzey } from "@/lib/veri"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export const DUZEY_ROZET: Record<Duzey, string> = {
  NORMAL: "bg-zemin-normal text-metin-normal",
  DUSUK: "bg-zemin-dusuk text-metin-dusuk",
  ORTA: "bg-zemin-orta text-metin-orta",
  YUKSEK: "bg-zemin-yuksek text-metin-yuksek",
}
export const DUZEY_METIN: Record<Duzey, string> = {
  NORMAL: "text-primary",
  DUSUK: "text-metin-dusuk",
  ORTA: "text-metin-orta",
  YUKSEK: "text-metin-yuksek",
}
export const DUZEY_NOKTA: Record<Duzey, string> = {
  NORMAL: "bg-duzey-normal",
  DUSUK: "bg-duzey-dusuk",
  ORTA: "bg-duzey-orta",
  YUKSEK: "bg-duzey-yuksek",
}

/** Hap rozet: mono, tam yuvarlak, durum zemini. */
export function Hap({ children, className, nokta }: { children: ReactNode; className?: string; nokta?: string }) {
  return (
    <span className={cn("etiket-mono inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 whitespace-nowrap", className)}>
      {nokta && <span className={cn("size-1.5 rounded-full", nokta)} aria-hidden />}
      {children}
    </span>
  )
}

export function DuzeyRozeti({ duzey, onEk, nokta }: { duzey: Duzey; kucuk?: boolean; onEk?: string; nokta?: boolean }) {
  const d: Duzey = DUZEY_ROZET[duzey] ? duzey : "NORMAL"
  return (
    <Hap className={DUZEY_ROZET[d]} nokta={nokta ? DUZEY_NOKTA[d] : undefined}>
      {onEk && <>{onEk} · </>}
      {DUZEY_AD[d]}
    </Hap>
  )
}

export function BaglantiNoktasi({ acik, etiket }: { acik: boolean; etiket?: string }) {
  return (
    <span className="etiket-mono inline-flex items-center gap-1.5 text-muted-foreground">
      <span className={cn("size-2 rounded-full", acik ? "bg-duzey-normal" : "bg-cizgi/50")} aria-hidden />
      {etiket}
    </span>
  )
}

export function KaliteRozeti({ kalite }: { kalite: string }) {
  if (kalite === "IYI") return <span>İyi</span>
  return (
    <span className="inline-flex flex-wrap gap-x-1">
      {kalite.split(",").map((b, i) => (
        <Tooltip key={b}>
          <TooltipTrigger render={<span className="cursor-help underline decoration-dotted underline-offset-2" />}>
            {(i ? ", " : "") + (BAYRAK_ACIKLAMA[b]?.[0] ?? b)}
          </TooltipTrigger>
          <TooltipContent>{BAYRAK_ACIKLAMA[b]?.[1] ?? b}</TooltipContent>
        </Tooltip>
      ))}
    </span>
  )
}

export function SayfaBaslik({ baslik, aciklama, sag }: { baslik: string; aciklama?: string; sag?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="baslik text-[28px] leading-[34px] tracking-[-0.02em]">{baslik}</h2>
        {aciklama && <p className="mt-1 text-sm text-muted-foreground">{aciklama}</p>}
      </div>
      {sag}
    </div>
  )
}

export function Bos({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

/** Segmentli kontrol: beyaz zemin, ince cerceve, secili oge acik yesil kap. */
export function Secici<T extends string | number>({
  deger,
  secenekler,
  degis,
  mono = true,
  etiket,
}: {
  deger: T
  secenekler: [T, string][]
  degis: (v: T) => void
  mono?: boolean
  etiket?: string
}) {
  return (
    <div className="inline-flex gap-0.5 rounded-lg border bg-card p-1" role="radiogroup" aria-label={etiket}>
      {secenekler.map(([v, ad]) => (
        <button
          key={String(v)}
          role="radio"
          aria-checked={v === deger}
          onClick={() => degis(v)}
          className={cn(
            "min-h-7 rounded-md px-2.5 transition-colors duration-[120ms] ease-out",
            mono ? "etiket-mono" : "text-[13px] font-medium",
            v === deger
              ? "bg-birincil-zemin text-birincil-zemin-metin"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {ad}
        </button>
      ))}
    </div>
  )
}

/** Kart icindeki tablolarin baslik satiri. */
export const TABLO_BASLIK = "etiket-mono h-10 bg-muted/70 font-medium text-muted-foreground uppercase"
