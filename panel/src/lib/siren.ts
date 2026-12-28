import { useCallback, useEffect, useRef, useState } from "react"

/** Alarm sesi tarayicida uretilir, ses dosyasi gerekmez. */
let baglam: AudioContext | null = null
let calan: { osc: OscillatorNode; guc: GainNode } | null = null

function sirenDurdur() {
  if (!calan || !baglam) return
  const { osc, guc } = calan
  calan = null
  const t = baglam.currentTime
  guc.gain.cancelScheduledValues(t)
  guc.gain.setTargetAtTime(0, t, 0.04)
  osc.stop(t + 0.3)
}

function sirenCal(sn: number) {
  if (baglam?.state !== "running") return
  sirenDurdur()
  const t = baglam.currentTime
  const osc = baglam.createOscillator()
  const suzgec = baglam.createBiquadFilter()
  const guc = baglam.createGain()
  osc.type = "sawtooth"
  suzgec.type = "lowpass"
  suzgec.frequency.value = 2200
  osc.frequency.setValueAtTime(620, t)
  for (let i = 0; i < sn; i++) {
    osc.frequency.linearRampToValueAtTime(1180, t + i + 0.55)
    osc.frequency.linearRampToValueAtTime(620, t + i + 1)
  }
  guc.gain.setValueAtTime(0, t)
  guc.gain.linearRampToValueAtTime(0.22, t + 0.08)
  guc.gain.setValueAtTime(0.22, t + sn - 0.4)
  guc.gain.linearRampToValueAtTime(0, t + sn)
  osc.connect(suzgec).connect(guc).connect(baglam.destination)
  osc.start(t)
  osc.stop(t + sn + 0.05)
  calan = { osc, guc }
}

/** Tarayici, sayfaya bir kez tiklanmadan ses caldirmaz; ilk tikta kilit acilir. */
export function useSiren() {
  const [hazir, setHazir] = useState(false)
  const [sessiz, setSessiz] = useState(() => localStorage.getItem("alarm-sesi") === "kapali")
  const sessizRef = useRef(sessiz)
  useEffect(() => {
    const ac = () => {
      baglam ??= new AudioContext()
      baglam.resume().then(() => setHazir(baglam?.state === "running")).catch(() => {})
    }
    addEventListener("pointerdown", ac)
    addEventListener("keydown", ac)
    return () => {
      removeEventListener("pointerdown", ac)
      removeEventListener("keydown", ac)
    }
  }, [])
  const degis = useCallback(() => {
    const yeni = !sessizRef.current
    sessizRef.current = yeni
    localStorage.setItem("alarm-sesi", yeni ? "kapali" : "acik")
    setSessiz(yeni)
    if (yeni) sirenDurdur()
  }, [])
  const cal = useCallback((sn: number) => {
    if (!sessizRef.current) sirenCal(sn)
  }, [])
  return { hazir, sessiz, degis, cal, durdur: sirenDurdur }
}
