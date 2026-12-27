/**
 * Saha haritasi: alcak poligonlu arazi, ornek orman, duguk direkleri ve aralarindaki CoAP baglantisi.
 * Dugum rengi alarm duzeyini, halka ve duman suphe/alarm durumunu gosterir.
 * Kurallar (web-db/visual-3d.md §12): tek 3D bolge, metin DOM'da, lazy-load, adaptif DPR, reduced-motion'da sabit.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Line, OrbitControls, PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD, sayi } from "@/lib/bicim"

const RENK: Record<Duzey | "KAYIP", string> = {
  NORMAL: "#4fd1a1",
  DUSUK: "#f2c94c",
  ORTA: "#f2994a",
  YUKSEK: "#eb5757",
  KAYIP: "#5b6472",
}

const KONUM: Record<string, [number, number]> = { N1: [-6.5, 2.5], N2: [6.5, -2.5], N3: [-1, -8], N4: [2, 8.5] }
const KAMERA_KONUM: [number, number] = [0.5, 3]

/** Arazi yuksekligi: birkac sinus dalgasi, deterministik. */
function yukseklik(x: number, z: number) {
  return (
    Math.sin(x * 0.18) * 1.1 +
    Math.cos(z * 0.15 + 1.3) * 0.9 +
    Math.sin((x + z) * 0.32) * 0.35 +
    Math.cos(x * 0.6 - z * 0.4) * 0.12
  )
}

function rastgele(tohum: number) {
  let s = tohum
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function Arazi() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(64, 64, 72, 72)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    const renk = new Float32Array(p.count * 3)
    const alcak = new THREE.Color("#2a3b2c")
    const yuksek = new THREE.Color("#5a6a43")
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const y = yukseklik(x, z)
      p.setY(i, y)
      c.copy(alcak).lerp(yuksek, THREE.MathUtils.clamp((y + 1.5) / 3.5, 0, 1))
      renk.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute("color", new THREE.BufferAttribute(renk, 3))
    g.computeVertexNormals()
    return g.toNonIndexed()
  }, [])
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors flatShading roughness={1} />
    </mesh>
  )
}

function Orman() {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const SAYI = 520
  const veri = useMemo(() => {
    const r = rastgele(42)
    const out: { x: number; z: number; s: number; renk: THREE.Color }[] = []
    const bos = [...Object.values(KONUM), KAMERA_KONUM]
    while (out.length < SAYI) {
      const x = (r() - 0.5) * 58
      const z = (r() - 0.5) * 58
      if (bos.some(([a, b]) => Math.hypot(a - x, b - z) < 2.6)) continue
      if (Math.hypot(x, z) > 30) continue
      out.push({ x, z, s: 0.4 + r() * 0.6, renk: new THREE.Color().setHSL(0.3 + r() * 0.07, 0.38, 0.22 + r() * 0.12) })
    }
    return out
  }, [])
  const kur = (m: THREE.InstancedMesh | null) => {
    if (!m) return
    ref.current = m
    const o = new THREE.Object3D()
    veri.forEach((a, i) => {
      o.position.set(a.x, yukseklik(a.x, a.z) + 0.9 * a.s, a.z)
      o.scale.set(a.s, a.s * 1.25, a.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, a.renk)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
  return (
    <instancedMesh ref={kur} args={[undefined, undefined, SAYI]} castShadow>
      <coneGeometry args={[0.55, 1.8, 6]} />
      <meshStandardMaterial flatShading roughness={0.9} />
    </instancedMesh>
  )
}

function Duman({ yogunluk, renk }: { yogunluk: number; renk: string }) {
  const ref = useRef<THREE.Points>(null!)
  const N = 70
  const [poz, hiz] = useMemo(() => {
    const r = rastgele(7)
    const p = new Float32Array(N * 3)
    const h = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      p.set([(r() - 0.5) * 0.6, r() * 5, (r() - 0.5) * 0.6], i * 3)
      h[i] = 0.4 + r() * 0.6
    }
    return [p, h]
  }, [])
  useFrame((_, dt) => {
    const a = ref.current.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) + hiz[i] * dt * 1.2
      if (y > 5) y = 0
      a.setY(i, y)
      a.setX(i, a.getX(i) + Math.sin(y * 1.7 + i) * dt * 0.15)
    }
    a.needsUpdate = true
  })
  return (
    <points ref={ref} position={[0, 2.3, 0]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[poz, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.7} color={renk} transparent opacity={0.35 + 0.4 * yogunluk} depthWrite={false} sizeAttenuation />
    </points>
  )
}

function Halka({ renk, hareket }: { renk: string; hareket: boolean }) {
  const ref = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => {
    if (!hareket) return
    const t = (clock.getElapsedTime() % 2) / 2
    ref.current.scale.setScalar(1 + t * 4)
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t)
  })
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0.05}>
      <ringGeometry args={[0.7, 0.85, 48]} />
      <meshBasicMaterial color={renk} transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  )
}

function DugumIsareti({
  d,
  cevrimici,
  hareket,
  sec,
}: {
  d: DugumDurum
  cevrimici: boolean
  hareket: boolean
  sec: (ad: string) => void
}) {
  const [x, z] = KONUM[d.dugum] ?? [0, 0]
  const y = yukseklik(x, z)
  const anahtar = cevrimici ? d.duzey : "KAYIP"
  const renk = RENK[anahtar]
  const kure = useRef<THREE.Mesh>(null!)
  const [uzerinde, setUzerinde] = useState(false)
  useFrame(({ clock }) => {
    if (!hareket || !cevrimici) return
    const m = kure.current.material as THREE.MeshStandardMaterial
    m.emissiveIntensity = 1.4 + Math.sin(clock.getElapsedTime() * (d.duzey === "NORMAL" ? 1.5 : 5)) * 0.5
  })
  const suphe = cevrimici && d.duzey !== "NORMAL"
  return (
    <group position={[x, y, z]}>
      <mesh position-y={0.9} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 1.8, 8]} />
        <meshStandardMaterial color="#8a93a3" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position-y={1.25} castShadow>
        <boxGeometry args={[0.55, 0.42, 0.32]} />
        <meshStandardMaterial color="#d9dde3" roughness={0.6} />
      </mesh>
      <mesh
        ref={kure}
        position-y={2.05}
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
      >
        <sphereGeometry args={[uzerinde ? 0.3 : 0.24, 24, 24]} />
        <meshStandardMaterial color={renk} emissive={renk} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      <pointLight position-y={2.1} color={renk} intensity={suphe ? 6 : 2} distance={suphe ? 8 : 4} />
      <Halka renk={renk} hareket={hareket && suphe} />
      {cevrimici && (d.duzey === "ORTA" || d.duzey === "YUKSEK") && <Duman yogunluk={d.duzey === "YUKSEK" ? 1 : 0.6} renk="#d6cfc4" />}
    </group>
  )
}

type Hedefler = Record<string, { konum: THREE.Vector3; el: HTMLElement | null }>

/**
 * Etiketler kanvasin disinda, duz DOM'da durur (drei Html sayfa degisiminde React'le cakisiyordu).
 * Her karede 3D noktayi ekrana izdusurup etiketin transform'unu yazar; React yeniden cizmez.
 */
function Izdusum({ hedefler }: { hedefler: React.RefObject<Hedefler> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const h of Object.values(hedefler.current)) {
      if (!h.el) continue
      v.copy(h.konum).project(camera)
      const gorunur = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15
      const x = Math.round(((v.x + 1) / 2) * size.width)
      const y = Math.round(((1 - v.y) / 2) * size.height)
      h.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      h.el.style.visibility = gorunur ? "visible" : "hidden"
    }
  })
  return null
}

/** Dar (telefon) kanvasta yatay aci daralir; dugumler kenardan tasmasin diye fov acilir. */
function Cerceve() {
  const { camera, size } = useThree()
  useEffect(() => {
    const k = camera as THREE.PerspectiveCamera
    const oran = size.width / size.height
    k.fov = oran < 1.6 ? Math.min(62, 36 * (1.6 / oran) ** 0.8) : 36
    k.updateProjectionMatrix()
  }, [camera, size.width, size.height])
  return null
}

function Kamera3D() {
  const [x, z] = KAMERA_KONUM
  const y = yukseklik(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position-y={1.1}>
        <cylinderGeometry args={[0.06, 0.08, 2.2, 8]} />
        <meshStandardMaterial color="#8a93a3" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.3, 0.1]} rotation-y={0.6}>
        <boxGeometry args={[0.45, 0.35, 0.55]} />
        <meshStandardMaterial color="#2c3340" roughness={0.5} />
      </mesh>
    </group>
  )
}

/** Iki dugum arasi CoAP baglantisi; uzerinde ilerleyen paketler. */
function Baglanti({ a, b, aktif, hareket }: { a: string; b: string; aktif: boolean; hareket: boolean }) {
  const [p1, p2] = [KONUM[a], KONUM[b]].map(([x, z]) => new THREE.Vector3(x, yukseklik(x, z) + 2.05, z))
  const egri = useMemo(() => {
    const orta = p1.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, 2.2, 0))
    return new THREE.QuadraticBezierCurve3(p1, orta, p2)
  }, [p1.x, p1.z, p2.x, p2.z]) // eslint-disable-line react-hooks/exhaustive-deps
  const noktalar = useMemo(() => egri.getPoints(40), [egri])
  const paket = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    if (!paket.current) return
    paket.current.children.forEach((c, i) => {
      const t = (clock.getElapsedTime() * 0.25 + i / 3) % 1
      c.position.copy(egri.getPoint(i % 2 ? 1 - t : t))
    })
  })
  return (
    <>
      <Line points={noktalar} color={aktif ? "#7fd6e6" : "#4b5361"} lineWidth={1.2} dashed dashSize={0.35} gapSize={0.25} transparent opacity={aktif ? 0.7 : 0.35} />
      {aktif && hareket && (
        <group ref={paket}>
          {[0, 1, 2].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.07, 8, 8]} />
              <meshBasicMaterial color="#bff4ff" toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}
    </>
  )
}

export default function Saha3D({
  dugumler,
  cevrimici,
  sec,
}: {
  dugumler: DugumDurum[]
  cevrimici: (d: DugumDurum) => boolean
  sec: (ad: string) => void
}) {
  const [dpr, setDpr] = useState(1.5)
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
      shadows
      dpr={dpr}
      camera={{ position: [20, 21, 23], fov: 36 }}
      gl={{ antialias: true, alpha: true }}
      aria-label="Saha haritası: düğümlerin konumu ve alarm durumu"
    >
      <Cerceve />
      <Izdusum hedefler={hedefler} />
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.5)} />
      <fog attach="fog" args={["#151a22", 34, 75]} />
      <hemisphereLight args={["#c9dcff", "#2a3522", 1.0]} />
      <directionalLight
        position={[14, 22, 8]}
        intensity={1.6}
        color="#ffe2c4"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <Arazi />
      <Orman />
      <Kamera3D />
      {dugumler
        .filter((d) => d.dugum !== "N1" && KONUM[d.dugum])
        .map((d) => (
          <Baglanti key={d.dugum} a="N1" b={d.dugum} aktif={!!kok && cevrimici(kok) && cevrimici(d)} hareket={hareket} />
        ))}
      {dugumler
        .filter((d) => KONUM[d.dugum])
        .map((d) => (
          <DugumIsareti key={d.dugum} d={d} cevrimici={cevrimici(d)} hareket={hareket} sec={sec} />
        ))}
      <OrbitControls
        enablePan={false}
        minDistance={16}
        maxDistance={46}
        maxPolarAngle={Math.PI / 2.35}
        autoRotate={hareket}
        autoRotateSpeed={0.35}
        enableDamping
        target={[0, -3, 0]}
      />
    </Canvas>
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {gorunenler.map((d) => {
        const [x, z] = KONUM[d.dugum]
        const acik = cevrimici(d)
        const renk = RENK[acik ? d.duzey : "KAYIP"]
        return (
          <button
            key={d.dugum}
            ref={hedef(d.dugum, x, z, 2.75)}
            onClick={() => sec(d.dugum)}
            aria-label={`${d.dugum} ayrıntısını aç`}
            style={{ visibility: "hidden" }}
            className="pointer-events-auto absolute top-0 left-0 flex min-h-7 items-center gap-2 rounded-md border border-white/10 bg-black/65 px-2.5 py-1 text-xs whitespace-nowrap text-white backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-black/80"
          >
            <span className="size-1.5 rounded-full" style={{ background: renk }} />
            <span className="font-semibold">{d.dugum}</span>
            <span className="sayi font-mono text-white/75">
              {sayi(d.T, 1)}°C<span className="hidden sm:inline"> · {sayi(d.gaz_mv)} mV</span>
            </span>
            {acik ? (
              d.duzey !== "NORMAL" && <span style={{ color: renk }}>{DUZEY_AD[d.duzey]}</span>
            ) : (
              <span className="text-white/50">sessiz</span>
            )}
          </button>
        )
      })}
      <span
        ref={hedef("kamera", KAMERA_KONUM[0], KAMERA_KONUM[1], 2.8)}
        style={{ visibility: "hidden" }}
        className="absolute top-0 left-0 rounded border border-white/10 bg-black/55 px-1.5 py-0.5 text-xs whitespace-nowrap text-white/75"
      >
        ESP32-CAM
      </span>
    </div>
    </div>
  )
}
