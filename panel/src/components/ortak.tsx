import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { DUZEY_AD, BAYRAK_ACIKLAMA } from "@/lib/bicim"
import type { Duzey } from "@/lib/veri"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const DUZEY_RENK: Record<Duzey, string> = {
  NORMAL: "text-duzey-normal bg-duzey-normal/10 ring-duzey-normal/25",
  DUSUK: "text-duzey-dusuk bg-duzey-dusuk/12 ring-duzey-dusuk/30",
  ORTA: "text-duzey-orta bg-duzey-orta/15 ring-duzey-orta/40",
  YUKSEK: "text-duzey-yuksek bg-duzey-yuksek/15 ring-duzey-yuksek/45",
}

export function DuzeyRozeti({ duzey, kucuk }: { duzey: Duzey; kucuk?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md font-medium ring-1 ring-inset",
        kucuk ? "px-1.5 py-0.5 text-xs" : "px-2 py-1 text-xs",
        DUZEY_RENK[duzey] ?? DUZEY_RENK.NORMAL,
      )}
    >
      <span className={cn("size-1.5 rounded-full bg-current", duzey !== "NORMAL" && "nabiz")} />
      {DUZEY_AD[duzey] ?? duzey}
    </span>
  )
}

export function BaglantiNoktasi({ acik, etiket }: { acik: boolean; etiket?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={cn("size-2 rounded-full", acik ? "bg-duzey-normal" : "bg-muted-foreground/40")}
        aria-hidden
      />
      {etiket}
    </span>
  )
}

export function KaliteRozeti({ kalite }: { kalite: string }) {
  if (kalite === "IYI")
    return <span className="text-xs font-medium text-muted-foreground">Veri iyi</span>
  const liste = kalite.split(",")
  return (
    <span className="flex flex-wrap gap-1">
      {liste.map((b) => (
        <Tooltip key={b}>
          <TooltipTrigger
            render={
              <span className="cursor-help rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground" />
            }
          >
            {BAYRAK_ACIKLAMA[b]?.[0] ?? b}
          </TooltipTrigger>
          <TooltipContent>{BAYRAK_ACIKLAMA[b]?.[1] ?? b}</TooltipContent>
        </Tooltip>
      ))}
    </span>
  )
}

export function SayfaBaslik({ baslik, aciklama, sag }: { baslik: string; aciklama?: string; sag?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="baslik-serif text-3xl font-medium">{baslik}</h1>
        {aciklama && <p className="mt-1 text-sm text-muted-foreground">{aciklama}</p>}
      </div>
      {sag}
    </div>
  )
}

export function Bos({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

export function Secici<T extends string | number>({
  deger,
  secenekler,
  degis,
}: {
  deger: T
  secenekler: [T, string][]
  degis: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5" role="radiogroup">
      {secenekler.map(([v, ad]) => (
        <button
          key={String(v)}
          role="radio"
          aria-checked={v === deger}
          onClick={() => degis(v)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            v === deger ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {ad}
        </button>
      ))}
    </div>
  )
}
