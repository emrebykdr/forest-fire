/**
 * Saha haritasi: ince cizgili topografik arazi, seyrek agaclar, dugum direkleri ve aralarindaki CoAP baglantisi.
 * Dugum rengi alarm duzeyini; zemindeki hale ve duman suphe/alarm durumunu gosterir.
 * Tek 3D bolge, metin DOM'da, lazy-load, adaptif DPR; surekli dekoratif hareket yok.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Line, OrbitControls, PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD, sayi } from "@/lib/bicim"

const DUZEY_RENK: Record<Duzey | "KAYIP", string> = {
  NORMAL: "#22a06b",
  DUSUK: "#e6b94f",
  ORTA: "#ed943d",
  YUKSEK: "#dc4545",
  KAYIP: "#77827b",
}

const PALET = {
  acik: { sis: "#f8faf7", zemin: "#fbfcfa", cizgi: "#c6d0c9", cizgiSoluk: "#e1e7e2", agac: "#5f9e7c", direk: "#53605a", baglanti: "#168653", duman: "#8d9993", kutu: "#2b3631" },
  koyu: { sis: "#131b17", zemin: "#141c18", cizgi: "#33443b", cizgiSoluk: "#212d27", agac: "#2f6b4d", direk: "#9ba8a1", baglanti: "#22a06b", duman: "#6f7c75", kutu: "#c7d0cb" },
}

const KONUM: Record<string, [number, number]> = { N1: [-6.5, 0.5], N2: [6.5, -1], N3: [-1, 7], N4: [3, -9] }
const KAMERA_KONUM: [number, number] = [1, 4]
const GEN = 34 // arazinin yari genisligi (x)
const DER = 24 // yari derinlik (z)

/** Arazi yuksekligi: genis yamaclar, deterministik. */
function yukseklik(x: number, z: number) {
  return Math.sin(x * 0.13 + 0.4) * 1.3 + Math.cos(z * 0.17 + 1.1) * 1.0 + Math.sin((x - z) * 0.09) * 0.7
}

function rastgele(tohum: number) {
  let s = tohum
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Kenarlara dogru solan zemin ve iki yonde ince egriler. */
function Arazi({ p }: { p: (typeof PALET)["acik"] }) {
  const [zemin, ana, ince] = useMemo(() => {
    const g = new THREE.PlaneGeometry(GEN * 2, DER * 2, 90, 64)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, yukseklik(pos.getX(i), pos.getZ(i)) - 0.02)
    g.computeVertexNormals()

    const cizgiler = (yon: "x" | "z", adim: number) => {
      const pts: number[] = []
      const [disA, disB] = yon === "x" ? [DER, GEN] : [GEN, DER]
      for (let a = -disA; a <= disA + 1e-6; a += adim) {
        for (let b = -disB; b < disB - 1e-6; b += 0.5) {
          const [x1, z1, x2, z2] = yon === "x" ? [b, a, b + 0.5, a] : [a, b, a, b + 0.5]
          pts.push(x1, yukseklik(x1, z1), z1, x2, yukseklik(x2, z2), z2)
        }
      }
      const bg = new THREE.BufferGeometry()
      bg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3))
      return bg
    }
    return [g, cizgiler("x", 2), cizgiler("z", 4)]
  }, [])
  return (
    <>
      <mesh geometry={zemin}>
        <meshBasicMaterial color={p.zemin} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      <lineSegments geometry={ana}>
        <lineBasicMaterial color={p.cizgi} />
      </lineSegments>
      <lineSegments geometry={ince}>
        <lineBasicMaterial color={p.cizgiSoluk} />
      </lineSegments>
    </>
  )
}

function Orman({ renk }: { renk: string }) {
  const SAYI = 54
  const veri = useMemo(() => {
    const r = rastgele(42)
    const out: { x: number; z: number; s: number }[] = []
    const bos = [...Object.values(KONUM), KAMERA_KONUM]
    while (out.length < SAYI) {
      const x = (r() - 0.5) * 44
      const z = (r() - 0.5) * 30
      if (bos.some(([a, b]) => Math.hypot(a - x, b - z) < 2.8)) continue
      out.push({ x, z, s: 0.5 + r() * 0.5 })
    }
    return out
  }, [])
  const kur = (m: THREE.InstancedMesh | null) => {
    if (!m) return
    const o = new THREE.Object3D()
    veri.forEach((a, i) => {
      o.position.set(a.x, yukseklik(a.x, a.z) + 0.45 * a.s, a.z)
      o.scale.setScalar(a.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }
  return (
    <instancedMesh ref={kur} args={[undefined, undefined, SAYI]}>
      <coneGeometry args={[0.32, 0.9, 6]} />
      <meshLambertMaterial color={renk} flatShading />
    </instancedMesh>
  )
}

function Duman({ yogunluk, renk }: { yogunluk: number; renk: string }) {
  const ref = useRef<THREE.Points>(null!)
  const N = 60
  const [poz, hiz] = useMemo(() => {
    const r = rastgele(7)
    const p = new Float32Array(N * 3)
    const h = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      p.set([(r() - 0.5) * 0.6, r() * 4, (r() - 0.5) * 0.6], i * 3)
      h[i] = 0.4 + r() * 0.6
    }
    return [p, h]
  }, [])
  useFrame((_, dt) => {
    const a = ref.current.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) + hiz[i] * dt
      if (y > 4) y = 0
      a.setY(i, y)
      a.setX(i, a.getX(i) + Math.sin(y * 1.7 + i) * dt * 0.12)
    }
    a.needsUpdate = true
  })
  return (
    <points ref={ref} position={[0, 2.4, 0]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[poz, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.55} color={renk} transparent opacity={0.25 + 0.3 * yogunluk} depthWrite={false} sizeAttenuation />
    </points>
  )
}

/** Zemindeki hale; suphede yavasca genisler (durum degisimini dogrular). */
function Hale({ renk, hareket }: { renk: string; hareket: boolean }) {
  const ref = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => {
    if (!hareket) return
    const t = (clock.getElapsedTime() % 2.4) / 2.4
    ref.current.scale.setScalar(1 + t * 1.6)
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - t)
  })
  return (
    <group rotation-x={-Math.PI / 2} position-y={0.06}>
      <mesh>
        <circleGeometry args={[1.35, 48]} />
        <meshBasicMaterial color={renk} transparent opacity={0.14} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[1.3, 1.38, 64]} />
        <meshBasicMaterial color={renk} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <mesh ref={ref}>
        <ringGeometry args={[1.35, 1.45, 64]} />
        <meshBasicMaterial color={renk} transparent opacity={hareket ? 0.45 : 0} depthWrite={false} />
      </mesh>
    </group>
  )
}

function DugumIsareti({
  d,
  cevrimici,
  hareket,
  sec,
  p,
}: {
  d: DugumDurum
  cevrimici: boolean
  hareket: boolean
  sec: (ad: string) => void
  p: (typeof PALET)["acik"]
}) {
  const [x, z] = KONUM[d.dugum] ?? [0, 0]
  const y = yukseklik(x, z)
  const renk = DUZEY_RENK[cevrimici ? d.duzey : "KAYIP"]
  const [uzerinde, setUzerinde] = useState(false)
  const suphe = cevrimici && d.duzey !== "NORMAL"
  return (
    <group position={[x, y, z]}>
      <mesh position-y={1.1}>
        <cylinderGeometry args={[0.045, 0.045, 2.2, 8]} />
        <meshBasicMaterial color={renk} />
      </mesh>
      <group
        position-y={2.35}
        onClick={(e) => {
          e.stopPropagation()
          sec(d.dugum)
        }}
        onPointerOver={() => {
          setUzerinde(true)
          document.body.style.cursor = "pointer"
        }}
        onPointerOut={() => {
          setUzerinde(false)
          document.body.style.cursor = ""
        }}
        scale={uzerinde ? 1.15 : 1}
      >
        <mesh>
          <sphereGeometry args={[0.36, 24, 24]} />
          <meshBasicMaterial color={p.zemin} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.34, 0.07, 12, 40]} />
          <meshBasicMaterial color={renk} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.13, 16, 16]} />
          <meshBasicMaterial color={renk} />
        </mesh>
      </group>
      <Hale renk={renk} hareket={hareket && suphe} />
      {cevrimici && (d.duzey === "ORTA" || d.duzey === "YUKSEK") && (
        <Duman yogunluk={d.duzey === "YUKSEK" ? 1 : 0.6} renk={p.duman} />
      )}
    </group>
  )
}

type Hedefler = Record<string, { konum: THREE.Vector3; el: HTMLElement | null }>

/** Etiketler kanvas disinda duz DOM'da; her karede 3D nokta ekrana izdusurulur. */
function Izdusum({ hedefler }: { hedefler: React.RefObject<Hedefler> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const h of Object.values(hedefler.current)) {
      if (!h.el) continue
      v.copy(h.konum).project(camera)
      const gorunur = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1
      const x = Math.round(((v.x + 1) / 2) * size.width)
      const y = Math.round(((1 - v.y) / 2) * size.height)
      h.el.style.transform = `translate(${x}px, ${y}px) translate(12px, -50%)`
      h.el.style.visibility = gorunur ? "visible" : "hidden"
    }
  })
  return null
}

/** Dar kanvasta dugumler kenardan tasmasin diye gorus acisi genisler. */
function Cerceve() {
  const { camera, size } = useThree()
  useEffect(() => {
    const k = camera as THREE.PerspectiveCamera
    const oran = size.width / size.height
    k.fov = oran < 2.2 ? Math.min(66, 34 * (2.2 / oran) ** 0.8) : 34
    k.updateProjectionMatrix()
  }, [camera, size.width, size.height])
  return null
}

/** Disaridan gelen yakinlastirma istegi: + / - dugmeleri. */
function Yakinlik({ istek }: { istek: { yon: number; n: number } }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.Camera; controls: { target: THREE.Vector3; update: () => void } | null }
  useEffect(() => {
    if (!istek.n || !controls) return
    const fark = camera.position.clone().sub(controls.target)
    const uzak = THREE.MathUtils.clamp(fark.length() * (istek.yon > 0 ? 0.8 : 1.25), 14, 52)
    camera.position.copy(controls.target).add(fark.setLength(uzak))
    controls.update()
  }, [istek, camera, controls])
  return null
}

function Kamera3D({ p }: { p: (typeof PALET)["acik"] }) {
  const [x, z] = KAMERA_KONUM
  const y = yukseklik(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position-y={0.9}>
        <cylinderGeometry args={[0.04, 0.04, 1.8, 8]} />
        <meshBasicMaterial color={p.direk} />
      </mesh>
      <mesh position={[0, 1.9, 0.08]} rotation-y={0.6}>
        <boxGeometry args={[0.4, 0.3, 0.5]} />
        <meshLambertMaterial color={p.kutu} />
      </mesh>
    </group>
  )
}

/** Iki dugum arasi CoAP baglantisi: kesikli yay. */
function Baglanti({ a, b, aktif, p }: { a: string; b: string; aktif: boolean; p: (typeof PALET)["acik"] }) {
  const noktalar = useMemo(() => {
    const [p1, p2] = [KONUM[a], KONUM[b]].map(([x, z]) => new THREE.Vector3(x, yukseklik(x, z) + 2.35, z))
    const orta = p1.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, 1.6, 0))
    return new THREE.QuadraticBezierCurve3(p1, orta, p2).getPoints(48)
  }, [a, b])
  return (
    <Line
      points={noktalar}
      color={aktif ? p.baglanti : p.direk}
      lineWidth={2}
      dashed
      dashSize={0.35}
      gapSize={0.28}
      transparent
      opacity={aktif ? 0.95 : 0.4}
    />
  )
}

export default function Saha3D({
  dugumler,
  cevrimici,
  sec,
  koyu,
  yakinlik,
}: {
  dugumler: DugumDurum[]
  cevrimici: (d: DugumDurum) => boolean
  sec: (ad: string) => void
  koyu: boolean
  yakinlik: { yon: number; n: number }
}) {
  const p = koyu ? PALET.koyu : PALET.acik
  const [dpr, setDpr] = useState(1.75)
  const hareket = useMemo(() => !matchMedia("(prefers-reduced-motion: reduce)").matches, [])
  const kok = dugumler.find((d) => d.dugum === "N1")
  const hedefler = useRef<Hedefler>({})
  const hedef = (ad: string, x: number, z: number, yukari: number) => (el: HTMLElement | null) => {
    hedefler.current[ad] = { konum: new THREE.Vector3(x, yukseklik(x, z) + yukari, z), el }
  }
  const gorunenler = dugumler.filter((d) => KONUM[d.dugum])
  return (
    <div className="relative h-full w-full">
      <Canvas
        dpr={dpr}
        camera={{ position: [0, 15, 24], fov: 34 }}
        flat
        gl={{ antialias: true, alpha: true }}
        aria-label="Saha haritası: düğümlerin konumu ve alarm durumu"
      >
        <Cerceve />
        <Izdusum hedefler={hedefler} />
        <Yakinlik istek={yakinlik} />
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.75)} />
        <fog attach="fog" args={[p.sis, 26, 58]} />
        <ambientLight intensity={koyu ? 0.8 : 1.1} />
        <directionalLight position={[10, 20, 8]} intensity={koyu ? 0.8 : 1.2} />
        <Arazi key={koyu ? "k" : "a"} p={p} />
        <Orman renk={p.agac} />
        <Kamera3D p={p} />
        {dugumler
          .filter((d) => d.dugum !== "N1" && KONUM[d.dugum])
          .map((d) => (
            <Baglanti key={d.dugum} a="N1" b={d.dugum} aktif={!!kok && cevrimici(kok) && cevrimici(d)} p={p} />
          ))}
        {gorunenler.map((d) => (
          <DugumIsareti key={d.dugum} d={d} cevrimici={cevrimici(d)} hareket={hareket} sec={sec} p={p} />
        ))}
        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={14}
          maxDistance={52}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI / 2.6}
          enableDamping
          target={[0, 0, -1]}
        />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {gorunenler.map((d) => {
          const [x, z] = KONUM[d.dugum]
          const acik = cevrimici(d)
          return (
            <button
              key={d.dugum}
              ref={hedef(d.dugum, x, z, 2.35)}
              onClick={() => sec(d.dugum)}
              aria-label={`${d.dugum} ayrıntısını aç`}
              style={{ visibility: "hidden" }}
              className="pointer-events-auto absolute top-0 left-0 rounded-md border bg-card px-2 py-1 text-left whitespace-nowrap transition-colors duration-[120ms] hover:border-primary/40"
            >
              <span className="etiket-mono block font-semibold text-foreground">
                {d.dugum} · {d.gaz_modul === "mq2" ? "MQ-2" : "Deneyap"}
                {acik && d.duzey !== "NORMAL" && <span style={{ color: DUZEY_RENK[d.duzey] }}> · {DUZEY_AD[d.duzey]}</span>}
                {!acik && <span className="text-muted-foreground"> · sessiz</span>}
              </span>
              <span className="sayi block font-mono text-[11px] text-muted-foreground">
                {sayi(d.T, 1)}°C · {sayi(d.gaz_mv)}mV
              </span>
            </button>
          )
        })}
        <span
          ref={hedef("kamera", KAMERA_KONUM[0], KAMERA_KONUM[1], 2.1)}
          style={{ visibility: "hidden" }}
          className="etiket-mono absolute top-0 left-0 rounded border bg-card/90 px-1.5 py-0.5 whitespace-nowrap text-muted-foreground"
        >
          ESP32-CAM
        </span>
      </div>
    </div>
  )
}
