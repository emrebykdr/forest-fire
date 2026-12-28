import type { KameraKare } from "@/lib/kamera"

function Cubuk({ ad, deger }: { ad: string; deger: number }) {
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span>{ad}</span>
        <span className="etiket-mono sayi">%{deger}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-duzey-orta transition-[width] duration-300" style={{ width: `${deger}%` }} />
      </div>
    </div>
  )
}

export function KameraSkor({ k }: { k: Pick<KameraKare, "ates" | "duman"> }) {
  return (
    <div className="space-y-3">
      <Cubuk ad="Alev" deger={k.ates} />
      <Cubuk ad="Duman" deger={k.duman} />
    </div>
  )
}
