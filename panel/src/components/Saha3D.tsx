/**
 * Saha haritasi: golgeli arazi, sik cam ormani, dugum direkleri ve aralarindaki CoAP baglantisi.
 * Dugum rengi alarm duzeyini; zemindeki hale ve duman suphe/alarm durumunu gosterir.
 * Tek 3D bolge, metin DOM'da, lazy-load, adaptif DPR; surekli dekoratif hareket yok.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Line, OrbitControls, PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { DugumDurum, Duzey } from "@/lib/veri"
import { DUZEY_AD, sayi } from "@/lib/bicim"
import { agaclariDik, DER, GEN, KAMERA_KONUM, rastgele, yukseklik, type Agac, type Tur } from "@/lib/arazi"
import { metreYaz, useKonumlar, type Mesafeler } from "@/lib/mesafe"

const DUZEY_RENK: Record<Duzey | "KAYIP", string> = {
  NORMAL: "#22a06b",
  DUSUK: "#e6b94f",
  ORTA: "#ed943d",
  YUKSEK: "#dc4545",
  KAYIP: "#77827b",
}

const PALET = {
  acik: { sis: "#dfe8e6", cayir: "#8fae62", toprak: "#ab9f77", kaya: "#a3a8a4", kar: "#f7fafa", agac: 1.5, direk: "#3f4a45", baglanti: "#ffffff", duman: "#59615e", kutu: "#2b3631", isaret: "#ffffff", gunes: "#fff3dc", gok: "#dcebf2", yer: "#8a9477", isik: 2.6, ortam: 1.7 },
  koyu: { sis: "#1a2a2a", cayir: "#41583a", toprak: "#574f3b", kaya: "#5a6664", kar: "#c3d2d6", agac: 1.35, direk: "#c4cec9", baglanti: "#ffffff", duman: "#c3cbc8", kutu: "#c7d0cb", isaret: "#101815", gunes: "#ffe2b8", gok: "#8fb0bd", yer: "#26332c", isik: 2.1, ortam: 1.15 },
}
type Palet = (typeof PALET)["acik"]

const DIREK = 3.7 // dugum isaretinin yerden yuksekligi; agac tepelerinin ustunde

/** Egim ve yukseklige gore boyanan arazi: cayir, toprak, kaya, karli sirt. */
function Arazi({ p }: { p: Palet }) {
  const zemin = useMemo(() => {
    const g = new THREE.PlaneGeometry(GEN * 2, DER * 2, 200, 160)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, yukseklik(pos.getX(i), pos.getZ(i)))
    g.computeVertexNormals()
    const [cayir, toprak, kaya, kar] = [p.cayir, p.toprak, p.kaya, p.kar].map((c) => new THREE.Color(c))
    const renk = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    const r = rastgele(11)
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const benek = 0.5 + 0.5 * Math.sin(x * 0.55 + Math.sin(z * 0.4) * 2)
      c.copy(cayir).lerp(toprak, benek * 0.55)
      c.lerp(kaya, THREE.MathUtils.smoothstep(y, 6.5, 8.5))
      c.lerp(kar, THREE.MathUtils.smoothstep(y + Math.sin(x * 1.1) * 0.5, 8.2, 9.6))
      c.multiplyScalar(0.93 + r() * 0.12)
      c.toArray(renk, i * 3)
    }
    g.setAttribute("color", new THREE.BufferAttribute(renk, 3))
    return g
  }, [p])
  return (
    <mesh geometry={zemin} receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  )
}

/** Yaprak ya da igne kumesi: saydam zeminli gri doku, renk agactan gelir. */
function yaprakDokusu(igne: boolean) {
  const k = document.createElement("canvas")
  k.width = k.height = 256
  const c = k.getContext("2d")!
  const r = rastgele(igne ? 5 : 9)
  const gri = (v: number) => `rgb(${v},${v},${v})`
  c.lineCap = "round"
  if (igne) {
    // ortadan uca dal, iki yaninda asagi egik igneler
    const dal = (x: number, y: number, aci: number, boy: number, kat: number) => {
      const [ux, uy] = [Math.cos(aci), Math.sin(aci)]
      c.strokeStyle = gri(90)
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + ux * boy, y + uy * boy)
      c.stroke()
      for (let t = 0.04; t < 1; t += 0.022)
        for (const yan of [-1, 1]) {
          const a = aci + yan * (0.75 + r() * 0.35)
          const b = (kat ? 21 : 26) * (1.05 - t * 0.5) * (0.7 + r() * 0.5)
          const [px, py] = [x + ux * boy * t, y + uy * boy * t]
          c.strokeStyle = gri(120 + r() * 125)
          c.lineWidth = 2.6
          c.beginPath()
          c.moveTo(px, py)
          c.lineTo(px + Math.cos(a) * b, py + Math.sin(a) * b)
          c.stroke()
        }
      if (!kat) for (const t of [0.12, 0.28, 0.44, 0.6, 0.75]) for (const yan of [-1, 1]) dal(x + ux * boy * t, y + uy * boy * t, aci + yan * 0.8, boy * 0.5 * (1.05 - t), 1)
    }
    dal(128, 6, Math.PI / 2, 236, 0)
  } else {
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2
      const u = Math.sqrt(r()) * 108
      c.save()
      c.translate(128 + Math.cos(a) * u, 128 + Math.sin(a) * u)
      c.rotate(r() * Math.PI * 2)
      c.fillStyle = gri(125 + r() * 130)
      c.beginPath()
      c.ellipse(0, 0, 6 + r() * 4, 12 + r() * 6, 0, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
  }
  const d = new THREE.CanvasTexture(k)
  d.colorSpace = THREE.SRGBColorSpace
  d.anisotropy = 4
  return d
}

/** Tac: yaprak kartlari. Normaller tacin merkezinden disari bakar, isik yumusak dolasir. */
function tacGeometrisi(tur: Tur) {
  const r = rastgele({ cam: 21, ladin: 22, mese: 23, hus: 24 }[tur])
  const parca: THREE.BufferGeometry[] = []
  const igneli = tur === "cam" || tur === "ladin"
  const [alt, ust] = { cam: [0.9, 2.9], ladin: [0.25, 3.0], mese: [0.85, 2.5], hus: [0.8, 2.9] }[tur]
  const ekle = (g: THREE.BufferGeometry, icte: number) => {
    const pos = g.attributes.position
    const nor = g.attributes.normal
    const renk = new Float32Array(pos.count * 3)
    const n = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const y = (pos.getY(i) - alt) / (ust - alt)
      n.set(pos.getX(i), igneli ? 0.45 : (y - 0.35) * 1.3, pos.getZ(i)).normalize()
      nor.setXYZ(i, n.x, n.y, n.z)
      // alt ve ic kisimlar los
      const isik = THREE.MathUtils.clamp((0.5 + 0.6 * y) * (0.62 + 0.5 * icte), 0.28, 1.15)
      renk.fill(isik, i * 3, i * 3 + 3)
    }
    g.setAttribute("color", new THREE.BufferAttribute(renk, 3))
    parca.push(g)
  }
  if (igneli) {
    const kat = tur === "ladin" ? 11 : 8
    for (let k = 0; k < kat; k++) {
      const t = k / (kat - 1)
      const boy = (tur === "ladin" ? 0.95 * (1 - t) ** 0.85 + 0.12 : 0.85 * Math.sin(Math.PI * (0.28 + t * 0.66)) + 0.14) * (0.92 + r() * 0.16)
      const adet = Math.max(4, Math.round(8 - t * 4))
      for (let i = 0; i < adet; i++) {
        const g = new THREE.PlaneGeometry(boy * 0.95, boy, 1, 2)
        g.translate(0, -boy / 2, 0) // dalin koku merkezde
        g.rotateX(-Math.PI / 2 + (tur === "ladin" ? 0.42 : 0.12) - t * 0.5 + (r() - 0.5) * 0.2)
        g.rotateY((i / adet) * Math.PI * 2 + k * 1.1 + r() * 0.3)
        g.translate(0, alt + (ust - alt) * t * 0.95 + (r() - 0.5) * 0.08, 0)
        ekle(g, 0.75 + r() * 0.3)
      }
    }
    for (const a of [0, Math.PI / 2]) {
      const g = new THREE.PlaneGeometry(0.3, 0.5)
      g.rotateZ(Math.PI)
      g.rotateY(a)
      g.translate(0, ust + 0.02, 0)
      ekle(g, 1)
    }
  } else {
    const kume: [number, number, number, number][] =
      tur === "mese"
        ? [[0, 1.75, 0, 0.62], [0.5, 1.45, 0.15, 0.45], [-0.45, 1.5, 0.28, 0.46], [0.05, 1.42, -0.5, 0.44], [0.12, 2.12, 0.08, 0.42]]
        : [[0, 1.2, 0, 0.36], [0.12, 1.65, 0.06, 0.4], [-0.1, 2.05, -0.05, 0.34], [0.04, 2.45, 0.02, 0.25]]
    for (const [x, y, z, yc] of kume) {
      const adet = Math.round(tur === "mese" ? 17 : 14)
      for (let i = 0; i < adet; i++) {
        const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
        const u = yc * (0.45 + 0.5 * r())
        const b = yc * (1.05 + r() * 0.4)
        const g = new THREE.PlaneGeometry(b, b)
        g.rotateZ(r() * 6)
        g.rotateX((r() - 0.5) * 2.4)
        g.rotateY(r() * Math.PI * 2)
        g.translate(x + v.x * u, y + v.y * u, z + v.z * u)
        ekle(g, u / yc)
      }
    }
  }
  return mergeGeometries(parca)
}

const TURLER: Tur[] = ["cam", "ladin", "mese", "hus"]
const GOVDE: Record<Tur, string> = { cam: "#7d5a42", ladin: "#5c4838", mese: "#66513f", hus: "#d8d4ca" }

/** Bir turun butun agaclari: govdeler ve yaprakli taclar. */
function AgacTuru({ tur, agaclar, parlaklik, doku }: { tur: Tur; agaclar: Agac[]; parlaklik: number; doku: THREE.Texture }) {
  const gl = useThree((t) => t.gl)
  const tac = useMemo(() => tacGeometrisi(tur), [tur])
  const govde = useMemo(() => {
    const boy = tur === "mese" ? 1.7 : 2.5
    const g = new THREE.CylinderGeometry(0.02, tur === "hus" ? 0.06 : 0.1, boy, 6)
    g.translate(0, boy / 2, 0)
    return g
  }, [tur])
  const kur = useCallback(
    (boya: boolean) => (m: THREE.InstancedMesh | null) => {
      if (!m) return
      const o = new THREE.Object3D()
      const c = new THREE.Color()
      agaclar.forEach((a, i) => {
        o.position.set(a.x, yukseklik(a.x, a.z) - 0.06, a.z)
        o.rotation.set((a.ton - 0.5) * 0.09, a.ton * 40, 0)
        o.scale.set(a.s, a.s * (0.82 + a.ton * 0.3), a.s)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        if (boya) m.setColorAt(i, c.set(a.renk).multiplyScalar(parlaklik * (0.85 + a.ton * 0.35)))
      })
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
      // agaclar kimildamaz: golge haritasi bir kez hesaplanir
      gl.shadowMap.autoUpdate = false
      gl.shadowMap.needsUpdate = true
    },
    [agaclar, parlaklik, gl],
  )
  const [kurTac, kurGovde] = useMemo(() => [kur(true), kur(false)], [kur])
  return (
    <>
      <instancedMesh key={"g" + agaclar.length} ref={kurGovde} args={[govde, undefined, agaclar.length]} castShadow receiveShadow>
        <meshLambertMaterial color={GOVDE[tur]} />
      </instancedMesh>
      <instancedMesh key={"t" + agaclar.length} ref={kurTac} args={[tac, undefined, agaclar.length]} castShadow receiveShadow>
        <meshLambertMaterial map={doku} alphaTest={0.4} vertexColors side={THREE.DoubleSide} onBeforeCompile={tekYon} />
      </instancedMesh>
    </>
  )
}

/** Kartin arka yuzunde normal ters donmesin: tac tek hacim gibi aydinlansin. */
const tekYon: THREE.Material["onBeforeCompile"] = (g) => {
  g.fragmentShader = g.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;")
}

function Orman({ parlaklik, adlar }: { parlaklik: number; adlar: string }) {
  const agaclar = useMemo(() => agaclariDik(adlar.split(",")), [adlar])
  const gruplar = useMemo(() => TURLER.map((t) => [t, agaclar.filter((a) => a.tur === t)] as const), [agaclar])
  const [igne, yaprak] = useMemo(() => [yaprakDokusu(true), yaprakDokusu(false)], [])
  return gruplar.map(([t, l]) => (
    <AgacTuru key={t} tur={t} agaclar={l} parlaklik={parlaklik} doku={t === "cam" || t === "ladin" ? igne : yaprak} />
  ))
}

function dumanDokusu() {
  const k = document.createElement("canvas")
  k.width = k.height = 64
  const c = k.getContext("2d")!
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, "rgba(255,255,255,0.75)")
  g.addColorStop(0.45, "rgba(255,255,255,0.3)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(k)
}

/** Yumusak duman: yukseldikce ruzgarla yana kayar, yayilir ve solar. */
function Duman({ yogunluk, renk }: { yogunluk: number; renk: string }) {
  const ref = useRef<THREE.Points>(null!)
  const N = 130
  const BOY = 7.5
  const doku = useMemo(dumanDokusu, [])
  useEffect(() => () => doku.dispose(), [doku])
  const [poz, rgba, veri] = useMemo(() => {
    const r = rastgele(7)
    return [
      new Float32Array(N * 3),
      new Float32Array(N * 4),
      Array.from({ length: N }, () => ({ faz: r(), hiz: 0.85 + r() * 0.3, aci: r() * Math.PI * 2, uzak: Math.sqrt(r()) })),
    ]
  }, [])
  const c = useMemo(() => new THREE.Color(renk), [renk])
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const g = ref.current.geometry
    veri.forEach((v, i) => {
      const o = (v.faz + (t * v.hiz) / 7) % 1
      const yay = 0.12 + o * 1.5
      poz[i * 3] = Math.cos(v.aci + o * 1.5) * v.uzak * yay + o * o * 2.6
      poz[i * 3 + 1] = o * BOY
      poz[i * 3 + 2] = Math.sin(v.aci + o * 1.5) * v.uzak * yay
      rgba.set([c.r, c.g, c.b, Math.min(1, o * 8) * (1 - o) ** 1.4 * (0.38 + 0.3 * yogunluk)], i * 4)
    })
    g.attributes.position.needsUpdate = true
    g.attributes.color.needsUpdate = true
  })
  return (
    <points ref={ref} position={[0, 0.4, -0.5]} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[poz, 3]} />
        <bufferAttribute attach="attributes-color" args={[rgba, 4]} />
      </bufferGeometry>
      <pointsMaterial size={2.1} map={doku} vertexColors transparent depthWrite={false} sizeAttenuation />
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
    <group rotation-x={-Math.PI / 2} position-y={0.3}>
      <mesh>
        <circleGeometry args={[1.35, 48]} />
        <meshBasicMaterial color={renk} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[1.3, 1.38, 64]} />
        <meshBasicMaterial color={renk} transparent opacity={0.8} depthWrite={false} />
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
  konum: [x, z],
}: {
  d: DugumDurum
  konum: [number, number]
  cevrimici: boolean
  hareket: boolean
  sec: (ad: string) => void
  p: Palet
}) {
  const y = yukseklik(x, z)
  const renk = DUZEY_RENK[cevrimici ? d.duzey : "KAYIP"]
  const [uzerinde, setUzerinde] = useState(false)
  const suphe = cevrimici && d.duzey !== "NORMAL"
  return (
    <group position={[x, y, z]}>
      <mesh position-y={DIREK / 2 - 0.15}>
        <cylinderGeometry args={[0.07, 0.07, DIREK - 0.3, 8]} />
        <meshBasicMaterial color={renk} />
      </mesh>
      <group
        position-y={DIREK}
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
        scale={uzerinde ? 1.6 : 1.4}
      >
        <mesh>
          <sphereGeometry args={[0.36, 24, 24]} />
          <meshBasicMaterial color={p.isaret} />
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

type Hedefler = Record<string, { konum: THREE.Vector3; el: HTMLElement | null; sol?: boolean; orta?: boolean }>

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
      h.el.style.transform = `translate(${x}px, ${y}px) ${h.orta ? "translate(-50%, -130%)" : h.sol ? "translate(calc(-100% - 14px), -50%)" : x > size.width - 185 ? "translate(calc(-100% + 50px), calc(-100% - 22px))" : "translate(14px, -50%)"}`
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
    k.fov = oran < 2.2 ? Math.min(60, 34 * (2.2 / oran) ** 0.75) : 34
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
    const uzak = THREE.MathUtils.clamp(fark.length() * (istek.yon > 0 ? 0.8 : 1.25), 14, 38)
    camera.position.copy(controls.target).add(fark.setLength(uzak))
    controls.update()
  }, [istek, camera, controls])
  return null
}

function Kamera3D({ p }: { p: Palet }) {
  const [x, z] = KAMERA_KONUM
  const y = yukseklik(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position-y={1.35}>
        <cylinderGeometry args={[0.05, 0.05, 2.7, 8]} />
        <meshBasicMaterial color={p.direk} />
      </mesh>
      <mesh position={[0, 2.8, 0.08]} rotation-y={0.6}>
        <boxGeometry args={[0.4, 0.3, 0.5]} />
        <meshLambertMaterial color={p.kutu} />
      </mesh>
    </group>
  )
}

/** Iki dugum arasi CoAP baglantisi: kesikli yay. */
function Baglanti({ a, b, aktif, p }: { a: [number, number]; b: [number, number]; aktif: boolean; p: Palet }) {
  const [ax, az] = a
  const [bx, bz] = b
  const noktalar = useMemo(() => {
    const [p1, p2] = [[ax, az], [bx, bz]].map(([x, z]) => new THREE.Vector3(x, yukseklik(x, z) + DIREK, z))
    const orta = p1.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, 1.6, 0))
    return new THREE.QuadraticBezierCurve3(p1, orta, p2).getPoints(48)
  }, [ax, az, bx, bz])
  return (
    <Line
      points={noktalar}
      color={aktif ? p.baglanti : p.direk}
      lineWidth={3}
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
  mesafeler,
}: {
  dugumler: DugumDurum[]
  cevrimici: (d: DugumDurum) => boolean
  sec: (ad: string) => void
  koyu: boolean
  yakinlik: { yon: number; n: number }
  mesafeler: Mesafeler
}) {
  const p = koyu ? PALET.koyu : PALET.acik
  const [dpr, setDpr] = useState(1.75)
  const hareket = useMemo(() => !matchMedia("(prefers-reduced-motion: reduce)").matches, [])
  const kok = dugumler.find((d) => d.dugum === "N1")
  const hedefler = useRef<Hedefler>({})
  const konumlar = useKonumlar(dugumler.map((d) => d.dugum), mesafeler)
  const hedef = (ad: string, x: number, z: number, yukari: number, yer?: { sol?: boolean; orta?: boolean }) => (el: HTMLElement | null) => {
    hedefler.current[ad] = { konum: new THREE.Vector3(x, yukseklik(x, z) + yukari, z), el, ...yer }
  }
  const gorunenler = dugumler.filter((d) => konumlar[d.dugum])
  const komsular = konumlar.N1 ? gorunenler.filter((d) => d.dugum !== "N1") : []
  return (
    <div className="relative h-full w-full">
      <Canvas
        dpr={dpr}
        camera={{ position: [0, 15, 24], fov: 34 }}
        flat
        shadows
        gl={{ antialias: true, alpha: true }}
        aria-label="Saha haritası: düğümlerin konumu ve alarm durumu"
      >
        <Cerceve />
        <Izdusum hedefler={hedefler} />
        <Yakinlik istek={yakinlik} />
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.75)} />
        <fog attach="fog" args={[p.sis, 30, 78]} />
        <color attach="background" args={[p.sis]} />
        <hemisphereLight args={[p.gok, p.yer, p.ortam]} />
        <directionalLight
          position={[-26, 24, 6]}
          color={p.gunes}
          intensity={p.isik}
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-bias={-0.0006}
          shadow-normalBias={0.04}
          shadow-camera-left={-55}
          shadow-camera-right={55}
          shadow-camera-top={45}
          shadow-camera-bottom={-45}
          shadow-camera-near={1}
          shadow-camera-far={110}
        />
        <Arazi p={p} />
        <Orman parlaklik={p.agac} adlar={gorunenler.map((d) => d.dugum).join(",")} />
        <Kamera3D p={p} />
        {komsular.map((d) => (
          <Baglanti key={d.dugum} a={konumlar.N1} b={konumlar[d.dugum]} aktif={!!kok && cevrimici(kok) && cevrimici(d)} p={p} />
        ))}
        {gorunenler.map((d) => (
          <DugumIsareti key={d.dugum} d={d} konum={konumlar[d.dugum]} cevrimici={cevrimici(d)} hareket={hareket} sec={sec} p={p} />
        ))}
        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={false} // sayfa kaydirilirken harita uzaklasmasin; + / - dugmeleri var
          minDistance={14}
          maxDistance={38}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI / 2.7}
          minAzimuthAngle={-0.9}
          maxAzimuthAngle={0.9}
          enableDamping
          target={[0, 0, -1]}
        />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {gorunenler.map((d) => {
          const [x, z] = konumlar[d.dugum]
          const acik = cevrimici(d)
          return (
            <button
              key={d.dugum}
              ref={hedef(d.dugum, x, z, DIREK, { sol: d.dugum === "N1" })}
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
        {komsular.map((d) => {
          const m = mesafeler[d.dugum]
          if (!m) return null
          const [a, b] = [konumlar.N1, konumlar[d.dugum]]
          return (
            <span
              key={"m" + d.dugum}
              ref={hedef("m" + d.dugum, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, DIREK + 0.9, { orta: true })}
              style={{ visibility: "hidden" }}
              className="olcu absolute top-0 left-0 rounded-full bg-primary px-2.5 py-0.5 text-base whitespace-nowrap text-primary-foreground"
            >
              ≈ {metreYaz(m.metre)}
            </span>
          )
        })}
        <span
          ref={hedef("kamera", KAMERA_KONUM[0], KAMERA_KONUM[1], 3)}
          style={{ visibility: "hidden" }}
          className="etiket-mono absolute top-0 left-0 rounded border bg-card/90 px-1.5 py-0.5 whitespace-nowrap text-muted-foreground"
        >
          ESP32-CAM
        </span>
      </div>
    </div>
  )
}
