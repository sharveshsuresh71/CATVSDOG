import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Character } from './characters'
import type { Stats } from './config'

/**
 * Procedural low-poly karts and critter drivers. Static parts are merged into a few vertex-
 * coloured meshes per kart (≈8 draw calls), with separate nodes only for animated parts:
 * steering front wheels, rolling wheels, the body (lean/squash), the head (bob) and the tail.
 */
export const TOON = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.48, metalness: 0.08, envMapIntensity: 1.0 })
/** Smooth-shaded fur for the cats and dogs: rounder, softer forms than the smooth-shaded karts. */
const FUR = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.72, metalness: 0 })

let aoShadowTex: THREE.CanvasTexture | undefined
/** Feathered elliptical ambient-occlusion contact shadow with subtle four-tire corner pools. */
function contactShadowTexture(): THREE.CanvasTexture | undefined {
  if (aoShadowTex || typeof document === 'undefined') return aoShadowTex
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.clearRect(0, 0, size, size)
  // Soft outer ambient occlusion penumbra
  const outer = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.49)
  outer.addColorStop(0, 'rgba(6,8,12,0.86)')
  outer.addColorStop(0.52, 'rgba(8,10,16,0.56)')
  outer.addColorStop(0.8, 'rgba(10,12,18,0.18)')
  outer.addColorStop(1, 'rgba(10,12,18,0)')
  ctx.fillStyle = outer
  ctx.fillRect(0, 0, size, size)
  // Dense under-chassis core shadow
  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.scale(0.68, 0.8)
  const core = ctx.createRadialGradient(0, 0, size * 0.04, 0, 0, size * 0.42)
  core.addColorStop(0, 'rgba(4,5,8,0.65)')
  core.addColorStop(0.7, 'rgba(4,5,8,0.28)')
  core.addColorStop(1, 'rgba(4,5,8,0)')
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // Four dense tire-patch AO anchors
  for (const [tx, ty] of [[0.27, 0.25], [0.73, 0.25], [0.27, 0.75], [0.73, 0.75]]) {
    const g = ctx.createRadialGradient(tx * size, ty * size, 1, tx * size, ty * size, size * 0.14)
    g.addColorStop(0, 'rgba(2,3,5,0.68)')
    g.addColorStop(1, 'rgba(2,3,5,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(tx * size, ty * size, size * 0.14, 0, Math.PI * 2)
    ctx.fill()
  }
  aoShadowTex = new THREE.CanvasTexture(canvas)
  aoShadowTex.colorSpace = THREE.SRGBColorSpace
  return aoShadowTex
}

type V3 = [number, number, number]

export class Parts {
  private list: THREE.BufferGeometry[] = []

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    g.deleteAttribute('uv')
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
    g.applyMatrix4(m)
    const c = new THREE.Color(color)
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i += 1) {
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.list.push(g)
    return this
  }

  /** Capsule-ish limb between two points. */
  limb(a: V3, b: V3, r: number, color: THREE.ColorRepresentation): this {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const len = va.distanceTo(vb)
    const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len), 2, 6)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
    const e = new THREE.Euler().setFromQuaternion(q)
    const mid = va.add(vb).multiplyScalar(0.5)
    return this.add(g, color, [mid.x, mid.y, mid.z], [e.x, e.y, e.z])
  }

  mesh(material: THREE.Material = TOON): THREE.Mesh {
    const merged = mergeGeometries(this.list, false)!
    merged.computeVertexNormals()
    for (const g of this.list) g.dispose()
    this.list = []
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

const ico = (r: number, d = 2) => new THREE.IcosahedronGeometry(r, d)
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const cyl = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s)
const cone = (r: number, h: number, s = 6) => new THREE.ConeGeometry(r, h, s)

const INK = '#2b1a2e'
const WHITE = '#fffaf2'
const PINK = '#ff9ec4'

export type KartSpecialFx = {
  group: THREE.Group
  profileId: KartProfileId
  rings: THREE.Mesh[]
  cones: THREE.ShaderMaterial[]
  glowMeshes: THREE.Mesh[]
  orbiters: THREE.Object3D[]
  baseColor: THREE.Color
  accentColor: THREE.Color
}

export type KartView = {
  root: THREE.Group
  /** Lean/squash node containing chassis + driver. */
  body: THREE.Group
  driver: THREE.Group
  head: THREE.Group
  tail?: THREE.Group
  frontPivots: THREE.Object3D[]
  wheels: THREE.Object3D[]
  /** Local positions of the rear wheel contact points (drift sparks). */
  sparkPoints: THREE.Vector3[]
  /** Local exhaust tips (boost flames). */
  exhausts: THREE.Vector3[]
  shield: THREE.Mesh
  shadow: THREE.Mesh
  /** Optional pulsing underglow. */
  glow?: THREE.Mesh
  /** Per-class 3D special effect rig animated in race and garage select. */
  specialFx?: KartSpecialFx
}

export type KartProfileId = 'speed' | 'monster' | 'rocket' | 'sports' | 'legendary' | 'master'

export type KartProfile = {
  id: KartProfileId
  name: string
  stats: Stats
  kart: string
  accent: string
}

export type KartCustomization = { paint?: string; accent?: string }

/** Distinct performance classes with tailored silhouettes, finishes, and special effects. */
export const KART_PROFILES: KartProfile[] = [
  { id: 'speed', name: 'Speed', stats: { speed: 5, accel: 4, handling: 2, weight: 2 }, kart: '#e93f55', accent: '#36e5ff' },
  { id: 'monster', name: 'Monster', stats: { speed: 2, accel: 3, handling: 3, weight: 5 }, kart: '#4e9b45', accent: '#c9ff47' },
  { id: 'rocket', name: 'Rocket', stats: { speed: 5, accel: 3, handling: 3, weight: 2 }, kart: '#5355d8', accent: '#ff7b36' },
  { id: 'sports', name: 'Sports', stats: { speed: 4, accel: 3, handling: 4, weight: 2 }, kart: '#179fc1', accent: '#7ce8ff' },
  { id: 'legendary', name: 'Legendary', stats: { speed: 4, accel: 4, handling: 2, weight: 3 }, kart: '#a747b7', accent: '#ffd45c' },
  { id: 'master', name: 'Master', stats: { speed: 4, accel: 4, handling: 3, weight: 2 }, kart: '#263645', accent: '#42f2d8' },
]

export function kartProfileById(id: string): KartProfile | undefined {
  return KART_PROFILES.find(profile => profile.id === id)
}

export function bubbleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPop: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      uniform float uTime;
      void main() {
        vec3 p = position * (1.0 + 0.035 * sin(uTime * 6.0 + position.y * 4.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      uniform float uTime; uniform float uPop;
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
        vec3 a = vec3(0.55, 0.95, 1.0); vec3 b = vec3(1.0, 0.6, 0.9);
        vec3 col = mix(a, b, 0.5 + 0.5 * sin(vP.y * 3.0 + uTime * 2.0));
        float alpha = (0.015 + f * 0.16) * (1.0 - uPop);
        gl_FragColor = vec4(col * (1.0 + f), alpha);
      }`,
  })
}

/** Driver torso + head for one species (also used for portraits). */
function buildDriver(c: Character): { driver: THREE.Group; head: THREE.Group; tail?: THREE.Group } {
  const driver = new THREE.Group()
  const torso = new Parts()
  torso.add(ico(0.42), c.fur, [0, 0.95, -0.32], [0, 0, 0], [1, 1.05, 0.9])
  torso.add(ico(0.3), c.belly, [0, 0.9, -0.08], [0, 0, 0], [1, 1.1, 0.45])
  torso.add(new THREE.TorusGeometry(0.28, 0.09, 5, 10), c.kartAccent, [0, 1.24, -0.28], [Math.PI / 2, 0, 0])
  torso.limb([0.34, 1.08, -0.22], [0.17, 0.98, 0.3], 0.1, c.fur)
  torso.limb([-0.34, 1.08, -0.22], [-0.17, 0.98, 0.3], 0.1, c.fur)
  torso.add(ico(0.1, 0), c.furDark, [0.16, 0.98, 0.34])
  torso.add(ico(0.1, 0), c.furDark, [-0.16, 0.98, 0.34])
  driver.add(torso.mesh(FUR))

  const head = new THREE.Group()
  head.position.set(0, 1.58, -0.24)
  const h = new Parts()
  const eye = (x: number, y: number, z: number, sy = 1, r = 0.075) => {
    h.add(ico(r, 1), INK, [x, y, z], [0, 0, 0], [1, sy, 0.8])
    if (sy > 0.6) h.add(ico(r * 0.35, 0), WHITE, [x + 0.025, y + 0.03, z + r * 0.7])
  }
  const cheeks = (y = -0.12, z = 0.36) => {
    h.add(ico(0.075, 1), PINK, [0.3, y, z], [0, 0, 0], [1, 0.6, 0.4])
    h.add(ico(0.075, 1), PINK, [-0.3, y, z], [0, 0, 0], [1, 0.6, 0.4])
  }
  let tail: THREE.Group | undefined
  switch (c.id) {
    case 'hamster':
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.08, 0.95, 1])
      h.add(ico(0.2), c.belly, [0.3, -0.14, 0.22], [0, 0, 0], [1, 0.85, 0.9])
      h.add(ico(0.2), c.belly, [-0.3, -0.14, 0.22], [0, 0, 0], [1, 0.85, 0.9])
      h.add(ico(0.26), c.belly, [0, -0.12, 0.33], [0, 0, 0], [1.1, 0.75, 0.6])
      for (const s of [1, -1]) {
        h.add(ico(0.15), c.furDark, [s * 0.32, 0.38, -0.02], [0, 0, 0], [1, 1, 0.45])
        h.add(ico(0.09), PINK, [s * 0.32, 0.38, 0.04], [0, 0, 0], [1, 1, 0.3])
      }
      eye(0.18, 0.06, 0.43)
      eye(-0.18, 0.06, 0.43)
      h.add(ico(0.05, 0), '#ff6f91', [0, -0.05, 0.52])
      cheeks()
      break
    case 'hedgehog': {
      h.add(ico(0.48), c.fur, [0, 0, 0])
      h.add(ico(0.3), c.belly, [0, -0.08, 0.26], [0, 0, 0], [1.1, 0.9, 0.9])
      h.add(cone(0.14, 0.32, 6), c.belly, [0, -0.1, 0.55], [Math.PI / 2, 0, 0])
      h.add(ico(0.07, 0), INK, [0, -0.1, 0.72])
      eye(0.17, 0.08, 0.42)
      eye(-0.17, 0.08, 0.42)
      cheeks(-0.14, 0.34)
      // Spikes over the back of the head.
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2
        const ring = i % 2 === 0 ? 0.35 : 0.8
        const dir = new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.35, -0.9 + ring * 0.4).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        const e = new THREE.Euler().setFromQuaternion(q)
        const p = dir.clone().multiplyScalar(0.42)
        if (p.z > 0.15) continue
        h.add(cone(0.11, 0.42, 4), c.furDark, [p.x, p.y, p.z], [e.x, e.y, e.z])
      }
      for (const s of [1, -1]) h.add(ico(0.1), c.furDark, [s * 0.3, 0.36, 0.05], [0, 0, 0], [1, 1, 0.5])
      break
    }
    case 'sloth':
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.02, 0.96, 1])
      h.add(ico(0.36), c.belly, [0, -0.02, 0.2], [0, 0, 0], [1.2, 0.95, 0.85])
      for (const s of [1, -1]) {
        h.add(ico(0.13), c.furDark, [s * 0.19, 0.02, 0.42], [0, 0, s * 0.5], [1.5, 0.75, 0.45])
        h.add(ico(0.05, 1), INK, [s * 0.2, 0.02, 0.48], [0, 0, 0], [1.3, 0.45, 0.6])
      }
      h.add(ico(0.07, 0), '#3b2a22', [0, -0.12, 0.53], [0, 0, 0], [1.2, 0.8, 0.8])
      h.add(box(0.14, 0.025, 0.02), '#3b2a22', [0, -0.24, 0.49])
      h.add(ico(0.14, 0), c.furDark, [0.05, 0.5, -0.02], [0.4, 0, 0.3], [1, 1.4, 1])
      cheeks(-0.18, 0.4)
      break
    case 'redpanda':
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.1, 0.95, 1])
      h.add(ico(0.26), c.belly, [0, -0.14, 0.34], [0, 0, 0], [1.2, 0.75, 0.6])
      for (const s of [1, -1]) {
        h.add(cone(0.17, 0.32, 5), c.fur, [s * 0.33, 0.43, -0.02], [0, 0, -s * 0.35])
        h.add(cone(0.1, 0.2, 5), WHITE, [s * 0.32, 0.41, 0.06], [0, 0, -s * 0.35])
        h.add(ico(0.065, 0), WHITE, [s * 0.2, 0.21, 0.42])
        h.add(ico(0.12), c.furDark, [s * 0.22, -0.18, 0.3], [0, 0, 0], [0.7, 1.2, 0.5])
      }
      eye(0.19, 0.06, 0.44)
      eye(-0.19, 0.06, 0.44)
      h.add(ico(0.055, 0), INK, [0, -0.08, 0.55])
      break
    case 'bunny':
      h.add(ico(0.48), c.fur, [0, 0, 0], [0, 0, 0], [1, 0.98, 1])
      h.add(ico(0.24), c.belly, [0, -0.14, 0.32], [0, 0, 0], [1.2, 0.75, 0.6])
      for (const s of [1, -1]) {
        h.add(new THREE.CapsuleGeometry(0.11, 0.62, 2, 6), c.fur, [s * 0.17, 0.72, -0.1], [-0.25, 0, -s * 0.18])
        h.add(new THREE.CapsuleGeometry(0.055, 0.5, 2, 5), PINK, [s * 0.17, 0.72, -0.02], [-0.25, 0, -s * 0.18], [1, 1, 0.5])
      }
      eye(0.17, 0.06, 0.42)
      eye(-0.17, 0.06, 0.42)
      h.add(ico(0.055, 0), '#ff6f91', [0, -0.07, 0.5])
      h.add(box(0.1, 0.09, 0.03), WHITE, [0, -0.2, 0.47])
      cheeks()
      break
    case 'frog':
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.25, 0.78, 1])
      h.add(ico(0.36), c.belly, [0, -0.2, 0.18], [0, 0, 0], [1.35, 0.5, 0.9])
      for (const s of [1, -1]) {
        h.add(ico(0.18), c.fur, [s * 0.25, 0.32, 0.12])
        h.add(ico(0.13), WHITE, [s * 0.25, 0.35, 0.22])
        h.add(ico(0.07), INK, [s * 0.25, 0.36, 0.33])
        h.add(ico(0.025, 0), WHITE, [s * 0.25 + 0.03, 0.39, 0.39])
      }
      h.add(box(0.46, 0.03, 0.03), '#2d5c2a', [0, -0.13, 0.49], [0, 0, 0])
      cheeks(-0.08, 0.42)
      break
    case 'tiger':
    case 'snowball':
    case 'shadow':
    case 'orangecat':
    case 'ninjacat': {
      const cat = c.id
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.05, 0.98, 1])
      h.add(ico(cat === 'shadow' ? 0.24 : 0.27), c.belly, [0, -0.18, 0.34], [0, 0, 0], [1.15, 0.75, 0.62])
      for (const s of [1, -1]) {
        const earTilt = cat === 'snowball' ? 0.08 : 0.18
        h.add(cone(cat === 'shadow' ? 0.18 : 0.17, 0.34, 5), c.fur, [s * 0.32, 0.39, -0.02], [0, 0, -s * earTilt])
        h.add(cone(0.085, 0.2, 5), cat === 'snowball' ? '#f4a9bd' : c.furDark, [s * 0.32, 0.39, 0.075], [0, 0, -s * earTilt])
      }
      if (cat === 'shadow') {
        // Dark mask and a sharp silver forehead slash make Shadow distinct from the black ninja.
        h.add(ico(0.18), '#171827', [0, 0.05, 0.4], [0, 0, 0], [1.85, 0.65, 0.3])
        h.add(cone(0.07, 0.32, 4), '#d8e0f0', [0.04, 0.39, 0.42], [0, 0, Math.PI])
      } else if (cat === 'ninjacat') {
        h.add(box(0.79, 0.16, 0.12), '#bd354f', [0, 0.34, 0.33], [0, 0, -0.04])
        h.add(box(0.62, 0.17, 0.12), '#171827', [0, 0.055, 0.42])
        for (const s of [1, -1]) h.add(ico(0.045, 0), '#f6f2df', [s * 0.17, 0.06, 0.49])
      } else {
        h.add(ico(0.14), c.furDark, [0, 0.36, 0.4], [0, 0, 0], [1.55, 0.55, 0.35])
      }
      if (cat !== 'ninjacat') {
        eye(0.18, 0.07, 0.43, 1, 0.072)
        eye(-0.18, 0.07, 0.43, 1, 0.072)
      }
      h.add(ico(0.052, 0), cat === 'snowball' ? '#8ca9c0' : '#ee7184', [0, -0.095, 0.535])
      cheeks(-0.17, 0.42)
      // Three tapered whisker marks on each muzzle add a readable cat silhouette.
      for (const s of [1, -1]) for (let i = 0; i < 3; i += 1) {
        h.add(box(0.2, 0.018, 0.014), cat === 'snowball' ? '#8ca9c0' : c.furDark, [s * 0.35, -0.13 - i * 0.055, 0.42], [0, 0, s * (i - 1) * 0.1])
      }
      if (cat === 'tiger' || cat === 'orangecat') {
        const stripe = cat === 'tiger' ? '#542d25' : '#a94f24'
        for (const s of [1, -1]) {
          h.add(box(0.075, 0.24, 0.035), stripe, [s * 0.3, 0.05, 0.43], [0, 0, -s * 0.48])
          h.add(box(0.06, 0.17, 0.035), stripe, [s * 0.36, -0.1, 0.43], [0, 0, s * 0.35])
        }
        for (let i = -1; i <= 1; i += 1) h.add(box(0.055, 0.17, 0.035), stripe, [i * 0.13, 0.3, 0.43], [0, 0, i * -0.25])
      }
      break
    }
    case 'goldenretriever':
    case 'bulldog':
    case 'husky':
    case 'corgi':
    case 'dalmatian': {
      const dog = c.id
      h.add(ico(0.5), c.fur, [0, 0, 0], [0, 0, 0], [1.04, 0.96, 1])
      const muzzleColor = dog === 'husky' || dog === 'dalmatian' ? WHITE : c.belly
      h.add(ico(dog === 'bulldog' ? 0.31 : 0.25), muzzleColor, [0, -0.18, 0.36], [0, 0, 0], [1.3, 0.72, 0.65])
      if (dog === 'bulldog') {
        for (const s of [1, -1]) {
          h.add(ico(0.16), c.fur, [s * 0.37, 0.27, 0.02], [0, 0, -s * 0.7], [1, 1.2, 0.8])
          h.add(box(0.44, 0.035, 0.035), c.furDark, [0, 0.02, 0.45], [0, 0, 0])
          h.add(box(0.42, 0.03, 0.03), c.furDark, [0, -0.08, 0.47], [0, 0, 0])
        }
        h.add(box(0.25, 0.11, 0.06), WHITE, [0, -0.33, 0.48])
        h.add(ico(0.055, 0), '#412c32', [0, -0.07, 0.53], [0, 0, 0], [1.4, 0.8, 0.8])
      } else {
        for (const s of [1, -1]) {
          const floppy = dog === 'goldenretriever' || dog === 'dalmatian'
          const earX = dog === 'corgi' ? s * 0.36 : s * 0.39
          const earY = dog === 'corgi' ? 0.38 : floppy ? 0.08 : 0.35
          const ear = floppy ? ico(0.18) : cone(dog === 'corgi' ? 0.2 : 0.16, dog === 'corgi' ? 0.46 : 0.34, 5)
          h.add(ear, c.furDark, [earX, earY, -0.02], [0, 0, dog === 'corgi' ? -s * 0.75 : floppy ? s * 0.55 : -s * 0.15], [floppy ? 0.8 : 1, floppy ? 1.35 : 1, 0.72])
        }
        if (dog === 'husky') {
          h.add(ico(0.23), WHITE, [0, 0.08, 0.4], [0, 0, 0], [0.42, 1.2, 0.35])
          h.add(ico(0.09), '#55bce8', [0.19, 0.07, 0.44], [0, 0, 0], [1, 1, 0.5])
          h.add(ico(0.09), '#bf8a55', [-0.19, 0.07, 0.44], [0, 0, 0], [1, 1, 0.5])
        }
        if (dog === 'dalmatian') {
          for (const [x, y, r] of [[-0.31, 0.18, 0.09], [0.31, 0.22, 0.08], [-0.36, -0.02, 0.06], [0.27, -0.12, 0.07], [0, 0.42, 0.06]] as [number, number, number][]) {
            h.add(ico(r, 1), c.furDark, [x, y, 0.35], [0, 0, 0], [1, 0.9, 0.4])
          }
        }
        eye(0.18, 0.07, 0.43)
        eye(-0.18, 0.07, 0.43)
        h.add(ico(0.055, 0), dog === 'husky' ? '#343d53' : c.furDark, [0, -0.08, 0.53])
        if (dog === 'goldenretriever') cheeks(-0.18, 0.41)
      }
      break
    }
  }
  const headMesh = h.mesh(FUR)
  head.add(headMesh)
  driver.add(head)

  if (c.id === 'redpanda') {
    tail = new THREE.Group()
    tail.position.set(0, 0.8, -0.95)
    const t = new Parts()
    for (let i = 0; i < 6; i += 1) {
      const k = i / 5
      t.add(ico(0.2 - k * 0.04, 1), i % 2 === 0 ? c.fur : c.furDark, [0, k * 0.55, -0.1 - Math.sin(k * 2.2) * 0.35], [0, 0, 0], [1, 0.9, 1])
    }
    tail.add(t.mesh(FUR))
    driver.add(tail)
  } else if (c.id === 'bunny' || c.id === 'hamster') {
    const t = new Parts().add(ico(0.12), c.id === 'bunny' ? WHITE : c.furDark, [0, 0.82, -0.72])
    driver.add(t.mesh(FUR))
  } else if (['tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat', 'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian'].includes(c.id)) {
    tail = new THREE.Group()
    tail.position.set(0, 0.78, -0.72)
    const t = new Parts()
    if (c.id === 'bulldog' || c.id === 'corgi' || c.id === 'dalmatian') {
      t.add(ico(c.id === 'bulldog' ? 0.13 : 0.1), c.furDark, [0, 0.06, -0.08], [0.45, 0, 0], [0.85, 1.2, 1.25])
    } else {
      for (let i = 0; i < 5; i += 1) {
        const k = i / 4
        const stripe = (c.id === 'tiger' && i % 2 === 0) || (c.id === 'shadow' && i === 4)
        t.add(ico(0.14 - k * 0.025), stripe ? c.furDark : c.fur, [0, k * 0.17, -0.12 - Math.sin(k * 2.5) * 0.28], [0, 0, 0], [1, 1, 1])
      }
    }
    tail.add(t.mesh(FUR))
    driver.add(tail)
  }
  return { driver, head, tail }
}

/** Unique per-racer trim on the kart so no two cats or dogs share the same vehicle. */
function addSignature(chassis: Parts, c: Character): void {
  switch (c.id) {
    case 'tiger':
      for (const x of [-0.3, 0, 0.3]) chassis.add(box(0.12, 0.05, 0.6), c.furDark, [x, 0.6, 0.55])
      chassis.add(box(0.08, 0.5, 0.5), c.fur, [0, 1.1, -1.0])
      break
    case 'snowball':
      chassis.add(box(1.0, 0.1, 0.08), c.kartAccent, [0, 0.62, 0.98])
      break
    case 'shadow':
      for (const s of [1, -1]) chassis.add(box(0.7, 0.06, 0.3), c.furDark, [s * 0.5, 1.05, -1.05], [0, 0, s * 0.25])
      chassis.add(box(0.9, 0.08, 0.1), '#e85c86', [0, 0.82, 0.98])
      break
    case 'orangecat':
      for (const s of [1, -1]) chassis.add(cone(0.16, 0.42, 4), c.fur, [s * 0.36, 1.2, 0.1], [0, 0, -s * 0.2])
      break
    case 'ninjacat':
      chassis.add(box(1.2, 0.14, 0.08), INK, [0, 0.9, 0.98])
      for (const s of [1, -1]) chassis.add(box(0.14, 0.04, 0.1), '#ff3d5a', [s * 0.3, 0.9, 1.03])
      break
    case 'goldenretriever':
      for (const s of [1, -1]) chassis.add(ico(0.2, 1), c.furDark, [s * 0.66, 0.9, -0.3], [0, 0, 0], [0.5, 1.2, 0.9])
      break
    case 'bulldog':
      chassis.add(box(1.5, 0.22, 0.16), c.furDark, [0, 0.42, 1.14])
      break
    case 'husky':
      for (const s of [1, -1]) chassis.add(box(0.07, 0.08, 2.3), c.kartAccent, [s * 0.45, 0.06, 0])
      break
    case 'corgi':
      chassis.add(ico(0.16), c.fur, [0, 0.92, -1.2])
      for (const s of [1, -1]) chassis.add(cone(0.12, 0.3, 4), c.furDark, [s * 0.3, 1.1, -0.1])
      break
    case 'dalmatian':
      for (const [x, z] of [[-0.35, 0.3], [0.2, 0.55], [0.4, -0.2], [-0.2, -0.5], [0.1, 0.9]]) chassis.add(ico(0.09, 0), c.furDark, [x, 0.62, z], [0, 0, 0], [1, 0.3, 1])
      break
  }
}

/** Per-racer vehicle design: each cat or dog gets its own body, cockpit, nose, spoiler and wheel sizes. */
export type KartDesign = {
  length: number
  width: number
  height: number
  nose: 'round' | 'wedge' | 'snout' | 'bumper'
  cockpit: 'bubble' | 'open' | 'visor' | 'hood'
  spoiler: 'wing' | 'fin' | 'bar' | 'none'
  fenders: boolean
  wheelR: number
}

export const KART_DESIGNS: Record<string, KartDesign> = {
  tiger: { length: 2.2, width: 1.36, height: 0.92, nose: 'snout', cockpit: 'bubble', spoiler: 'wing', fenders: true, wheelR: 0.36 },
  snowball: { length: 1.9, width: 1.3, height: 0.86, nose: 'round', cockpit: 'bubble', spoiler: 'fin', fenders: true, wheelR: 0.34 },
  shadow: { length: 2.1, width: 1.3, height: 0.7, nose: 'wedge', cockpit: 'visor', spoiler: 'wing', fenders: false, wheelR: 0.33 },
  orangecat: { length: 2.0, width: 1.34, height: 0.88, nose: 'round', cockpit: 'open', spoiler: 'bar', fenders: true, wheelR: 0.35 },
  ninjacat: { length: 2.2, width: 1.28, height: 0.68, nose: 'wedge', cockpit: 'visor', spoiler: 'none', fenders: false, wheelR: 0.33 },
  goldenretriever: { length: 2.1, width: 1.36, height: 0.9, nose: 'round', cockpit: 'bubble', spoiler: 'fin', fenders: true, wheelR: 0.36 },
  bulldog: { length: 1.8, width: 1.5, height: 0.98, nose: 'bumper', cockpit: 'open', spoiler: 'none', fenders: true, wheelR: 0.4 },
  husky: { length: 2.3, width: 1.3, height: 0.8, nose: 'wedge', cockpit: 'hood', spoiler: 'bar', fenders: false, wheelR: 0.34 },
  corgi: { length: 1.8, width: 1.36, height: 0.9, nose: 'round', cockpit: 'bubble', spoiler: 'fin', fenders: true, wheelR: 0.35 },
  dalmatian: { length: 2.0, width: 1.36, height: 0.84, nose: 'snout', cockpit: 'open', spoiler: 'bar', fenders: true, wheelR: 0.35 },
}
const DEFAULT_DESIGN: KartDesign = { length: 2.0, width: 1.36, height: 0.88, nose: 'round', cockpit: 'bubble', spoiler: 'fin', fenders: true, wheelR: 0.35 }

const CHROME = new THREE.MeshStandardMaterial({ color: '#dfe6ee', metalness: 0.9, roughness: 0.22 })
const GLASS = new THREE.MeshStandardMaterial({ color: '#9fe3ff', transparent: true, opacity: 0.5, roughness: 0.06, metalness: 0.05 })
const LIGHT = new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#fff2b0', emissiveIntensity: 0.9, roughness: 0.3 })
const RUBBER = new THREE.MeshStandardMaterial({ color: '#241c2a', roughness: 0.85, metalness: 0 })

/** Builds the body, glass, chrome and light parts for one racer. Returns the body-colour parts. */
function buildChassisParts(design: KartDesign, kc: string, ac: string, sig: { chrome: Parts; glass: Parts; light: Parts }): Parts {
  const chassis = new Parts()
  const { chrome, glass, light } = sig
  const L = design.length
  const W = design.width
  const H = design.height
  // Smooth main hull, rounded at the front and back.
  chassis.add(ico(1, 2), kc, [0, 0.45 + H * 0.05, 0], [0, 0, 0], [W / 2, H / 2, L / 2])
  chassis.add(box(W * 0.78, 0.2, L * 0.7), kc, [0, 0.36, 0])
  // Nose variants.
  if (design.nose === 'wedge') chassis.add(box(W * 0.8, H * 0.4, L * 0.3), kc, [0, 0.5, L / 2 - 0.1], [-0.35, 0, 0])
  if (design.nose === 'snout') chassis.add(ico(0.32, 1), kc, [0, 0.52, L / 2 + 0.05], [0, 0, 0], [1, 0.8, 1.1])
  if (design.nose === 'bumper') chassis.add(box(W * 1.08, 0.24, 0.18), ac, [0, 0.4, L / 2 + 0.02])
  // Accent stripe down the flank.
  for (const sgn of [1, -1]) chassis.add(box(0.05, 0.06, L * 0.7), ac, [sgn * (W / 2 + 0.005), 0.66, 0])
  // Fenders over each wheel.
  if (design.fenders) {
    for (const sgn of [1, -1]) for (const z of [L * 0.38, -L * 0.38]) chassis.add(cyl(design.wheelR + 0.1, design.wheelR + 0.1, 0.42, 12), kc, [sgn * (W / 2 - 0.02), design.wheelR * 0.9, z], [0, 0, Math.PI / 2], [1, 0.45, 1])
  }
  // Cockpit.
  const cockY = 0.84 + H * 0.12
  if (design.cockpit === 'bubble') {
    glass.add(ico(0.42, 2), '#ffffff', [0, cockY, -0.05], [0, 0, 0], [0.88, 0.62, 1.05])
    chrome.add(new THREE.TorusGeometry(0.4, 0.035, 6, 14), '#ffffff', [0, cockY - 0.12, -0.05], [Math.PI / 2, 0, 0], [0.88, 1, 1.05])
  } else if (design.cockpit === 'visor') {
    glass.add(box(W * 0.72, 0.22, 0.6), '#ffffff', [0, cockY + 0.06, 0.12], [-0.25, 0, 0])
  } else if (design.cockpit === 'hood') {
    glass.add(box(W * 0.7, 0.36, 0.06), '#ffffff', [0, cockY + 0.12, 0.2], [-0.5, 0, 0])
    chassis.add(box(W * 0.62, 0.1, 0.5), ac, [0, cockY - 0.06, -0.1])
  } else {
    chassis.add(box(W * 0.62, 0.12, 0.5), '#2c2030', [0, cockY - 0.06, -0.05])
    glass.add(box(W * 0.5, 0.16, 0.04), '#ffffff', [0, cockY + 0.1, 0.22], [-0.45, 0, 0])
    for (const sgn of [1, -1]) chrome.add(cyl(0.035, 0.035, 0.5, 6), '#ffffff', [sgn * 0.3, cockY + 0.2, -0.05])
  }
  // Mirrors, headlights, tail lights, exhausts.
  for (const sgn of [1, -1]) {
    chrome.add(box(0.08, 0.06, 0.06), '#ffffff', [sgn * (W / 2 + 0.04), cockY + 0.02, 0.3])
    light.add(ico(0.09, 1), '#ffffff', [sgn * (W * 0.32), 0.6, L / 2 - 0.02], [0, 0, 0], [1, 0.7, 0.6])
    chassis.add(box(0.2, 0.1, 0.05), '#ff4f6d', [sgn * (W * 0.32), 0.6, -L / 2 - 0.02])
    chrome.add(cyl(0.045, 0.045, 0.14, 8), '#ffffff', [sgn * 0.3, 0.42, -L / 2 - 0.03], [Math.PI / 2, 0, 0])
  }
  // Spoiler.
  if (design.spoiler === 'wing') {
    for (const sgn of [1, -1]) chrome.add(cyl(0.03, 0.03, 0.4, 6), '#ffffff', [sgn * 0.42, 0.98, -L / 2 + 0.2], [0, 0, sgn * 0.12])
    chassis.add(box(W * 1.02, 0.07, 0.34), ac, [0, 1.12, -L / 2 + 0.16], [0.12, 0, 0])
  } else if (design.spoiler === 'fin') {
    chassis.add(box(0.1, 0.5, 0.5), ac, [0, 1.02, -L / 2 + 0.1], [-0.1, 0, 0])
  } else if (design.spoiler === 'bar') {
    for (const sgn of [1, -1]) chrome.add(cyl(0.04, 0.04, 0.75, 6), '#ffffff', [sgn * 0.4, 0.98, -0.5], [Math.PI / 2, 0, 0])
    chrome.add(cyl(0.035, 0.035, 0.85, 6), '#ffffff', [0, 1.08, -0.5], [0, 0, Math.PI / 2])
  }
  return chassis
}

/** Default garage paint from the save file; racers show their own colours unless the player picks another paint. */
const STOCK_PAINT = '#e76526'

/**
 * Kenney car kits (CC0), one per kart class, preloaded from public/models/karts by main.ts.
 * When a kit is missing, buildKart falls back to the procedural kart below.
 */
const kitTemplates = new Map<string, THREE.Object3D>()

export function setKartKitTemplates(kits: Record<string, THREE.Object3D>): void {
  kitTemplates.clear()
  for (const [id, scene] of Object.entries(kits)) kitTemplates.set(id, scene)
}

/**
 * Coherent grand-prix scales for each kart class. With baseScale 1.0 on the ~3.1m Kenney karts and
 * 1.62 on the ~2.0m mad-kart, all six vehicles span 3.0–3.6m in length and sit cleanly on the road.
 */
export const KIT_SCALE: Record<KartProfileId, number> = { speed: 1.04, sports: 1.06, rocket: 1.08, legendary: 1.1, monster: 1.16, master: 1.08 }

/** The size factor for a profile's kart. 1 when that profile is drawn procedurally. */
export function kartScaleFor(profileId?: string): number {
  if (!profileId || !kitTemplates.has(profileId)) return 1
  const baseScale = kitTemplates.get(profileId)?.userData.baseScale
  return (KIT_SCALE[profileId as KartProfileId] ?? 1) * (typeof baseScale === 'number' ? baseScale : 1)
}

/** Racing-kit cars keep their authored textures, upgraded to clearcoat automotive PBR finishes. */
export const LIVERY_KITS = new Set<string>(['speed', 'sports', 'rocket', 'legendary', 'master', 'monster'])

const RACER_NUMBERS: Record<string, number> = {
  tiger: 1, snowball: 2, shadow: 3, orangecat: 4, ninjacat: 5,
  goldenretriever: 6, bulldog: 7, husky: 8, corgi: 9, dalmatian: 10,
}
const numberTextures = new Map<string, THREE.CanvasTexture>()

/** A crisp racing roundel for the roof and doors. One canvas per number/accent pair. */
function numberTexture(number: number, accent: string): THREE.CanvasTexture {
  const key = `${number}:${accent}`
  const cached = numberTextures.get(key)
  if (cached) return cached
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2)
  ctx.fillStyle = '#fffaf2'
  ctx.fill()
  ctx.lineWidth = size * 0.075
  ctx.strokeStyle = accent
  ctx.stroke()
  ctx.fillStyle = '#22242b'
  ctx.font = `bold ${Math.round(size * 0.5)}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(number), size / 2, size * 0.53)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  numberTextures.set(key, texture)
  return texture
}

function hexToHsv(hex: string): [number, number, number] {
  const raw = hex.replace('#', '')
  const full = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
    if (h < 0) h += 1
  }
  return [h, max === 0 ? 0 : d / max, max]
}

/**
 * The supplied sedan is a single baked orange texture. A small fragment-shader patch turns the
 * orange paint pixels into the racer's colour while leaving glass, chrome, tyres and tail lights
 * alone. That gives ten distinct liveries from one GLB without ten copies of a 4K texture.
 */
function sedanPaintMaterial(source: THREE.Material, paint: string): THREE.Material {
  const material = (source as THREE.MeshStandardMaterial).clone()
  const [h, s, v] = hexToHsv(paint)
  material.onBeforeCompile = shader => {
    shader.uniforms.uPaintHsv = { value: new THREE.Vector3(h, s, v) }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPaintHsv;
        vec3 carRgb2Hsv(vec3 c) {
          vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
          vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
          vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
          float d = q.x - min(q.w, q.y);
          float e = 1.0e-10;
          return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
        }
        vec3 carHsv2Rgb(vec3 c) {
          vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
          vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
          return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
        }
      `)
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
          vec3 carSrgb = pow(max(diffuseColor.rgb, 0.0), vec3(1.0 / 2.2));
          vec3 carHsv = carRgb2Hsv(carSrgb);
          float carHueDist = min(abs(carHsv.x - 0.035), 1.0 - abs(carHsv.x - 0.035));
          float carPaint = smoothstep(0.11, 0.025, carHueDist);
          carPaint *= smoothstep(0.16, 0.30, carHsv.y) * (1.0 - smoothstep(0.88, 0.97, carHsv.y));
          carPaint *= smoothstep(0.10, 0.22, carHsv.z);
          carPaint *= 1.0 - smoothstep(0.80, 0.94, carHsv.z) * smoothstep(0.70, 0.88, carHsv.y);
          float carSat = mix(carHsv.y, uPaintHsv.y, 0.82);
          float carVal = clamp(carHsv.z + (uPaintHsv.z - 0.62) * 0.42, 0.0, 1.0);
          vec3 carPainted = carHsv2Rgb(vec3(uPaintHsv.x, carSat, carVal));
          diffuseColor.rgb = mix(diffuseColor.rgb, pow(carPainted, vec3(2.2)), carPaint);
        #endif
      `)
  }
  material.customProgramCacheKey = () => 'sedan-paint'
  material.needsUpdate = true
  return material
}

/** Stripes, roundels, a splitter and an optional wing turn the sedan into a readable race car. */
function addSedanDesigns(body: THREE.Group, c: Character, profileId: string | undefined, accent: string, box: THREE.Box3): void {
  if (box.isEmpty()) return
  const width = box.max.x - box.min.x
  const height = box.max.y - box.min.y
  const length = box.max.z - box.min.z
  const roofY = box.max.y
  const frontZ = box.max.z
  const rearZ = box.min.z
  const number = RACER_NUMBERS[c.id] ?? 0
  const decal = new THREE.MeshStandardMaterial({
    map: numberTexture(number, accent),
    transparent: true,
    roughness: 0.55,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(width * 0.66, 0.78), Math.min(length * 0.3, 0.78)), decal)
  roof.rotation.x = -Math.PI / 2
  roof.position.set(0, roofY + 0.014, 0)
  roof.renderOrder = 4
  body.add(roof)
  for (const side of [1, -1]) {
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), decal)
    door.position.set(side * (width / 2 + 0.012), box.min.y + height * 0.46, 0.04)
    door.rotation.y = side * Math.PI / 2
    door.renderOrder = 4
    body.add(door)
  }
  const stripeMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.38, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: -1 })
  for (const x of [-width * 0.14, width * 0.14]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, length * 0.34), stripeMat)
    stripe.position.set(x, box.min.y + height * 0.66, frontZ - length * 0.22)
    stripe.rotation.x = -0.13
    body.add(stripe)
  }
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.02, 0.04, 0.18),
    new THREE.MeshStandardMaterial({ color: '#1b1c22', roughness: 0.45, metalness: 0.35 }),
  )
  splitter.position.set(0, box.min.y + 0.07, frontZ - 0.02)
  body.add(splitter)
  if (profileId === 'speed' || profileId === 'rocket' || profileId === 'legendary') {
    const wingMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.32, metalness: 0.25 })
    const bladeY = box.min.y + height * 0.7
    const bladeZ = rearZ + length * 0.04
    const blade = new THREE.Mesh(new THREE.BoxGeometry(width * 1.04, 0.055, 0.3), wingMat)
    blade.position.set(0, bladeY, bladeZ)
    blade.rotation.x = 0.08
    body.add(blade)
    for (const side of [1, -1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.12), wingMat)
      strut.position.set(side * width * 0.31, bladeY - 0.09, bladeZ)
      body.add(strut)
    }
  }
  for (const side of [1, -1]) {
    const head = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), new THREE.MeshBasicMaterial({ color: '#fff3c2', toneMapped: false }))
    head.position.set(side * width * 0.33, box.min.y + height * 0.6, frontZ + 0.008)
    body.add(head)
    const tail = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), new THREE.MeshBasicMaterial({ color: '#ff3b3b', toneMapped: false }))
    tail.position.set(side * width * 0.34, box.min.y + height * 0.62, rearZ - 0.008)
    tail.rotation.y = Math.PI
    body.add(tail)
  }
}

/** Procedural soft elliptical underglow texture so chassis underglow looks like real ground-bounced LED light. */
let underglowTex: THREE.CanvasTexture | undefined
function getUnderglowTexture(): THREE.CanvasTexture | undefined {
  if (underglowTex || typeof document === 'undefined') return underglowTex
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62)
  grad.addColorStop(0, 'rgba(255,255,255,0.65)')
  grad.addColorStop(0.55, 'rgba(255,255,255,0.28)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)
  underglowTex = new THREE.CanvasTexture(canvas)
  underglowTex.colorSpace = THREE.SRGBColorSpace
  return underglowTex
}

/** Class bodywork colors for the Master-Series variants (`master` stays signature stock unless customized). */
const MASTER_LIVERY_PAINT: Partial<Record<KartProfileId, string>> = {
  speed: '#d9283e',
  monster: '#3f8c3a',
  rocket: '#3d4be0',
  sports: '#149ec2',
  legendary: '#8b30ba',
}

/**
 * Luminance-preserving metallic clearcoat paint for mad-kart's baked textures so each class
 * and garage custom color retains every rivet, panel seam, and ambient-occlusion crease.
 */
function sharpenKartMaps(src: THREE.MeshStandardMaterial): void {
  for (const map of [src.map, src.normalMap, src.roughnessMap, src.metalnessMap, src.emissiveMap]) {
    if (map) map.anisotropy = Math.max(map.anisotropy || 1, 8)
  }
}

function madKartBodyPaintMaterial(src: THREE.MeshStandardMaterial, paintHex: string, goldTrim = false): THREE.MeshPhysicalMaterial {
  sharpenKartMaps(src)
  const mat = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color ? src.color.clone() : new THREE.Color('#ffffff'),
    map: src.map ?? null,
    normalMap: src.normalMap ?? null,
    roughnessMap: src.roughnessMap ?? null,
    metalnessMap: src.metalnessMap ?? null,
    roughness: goldTrim ? 0.18 : 0.2,
    metalness: goldTrim ? 0.9 : 0.42,
    clearcoat: goldTrim ? 0.82 : 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
  })
  const tint = new THREE.Color(paintHex)
  mat.onBeforeCompile = shader => {
    shader.uniforms.uMasterTint = { value: tint }
    shader.uniforms.uMasterBlend = { value: goldTrim ? 0.78 : 0.86 }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uMasterTint;
        uniform float uMasterBlend;
      `)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float texLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 litTone = uMasterTint * clamp(0.42 + texLum * 1.65, 0.32, 1.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, litTone, uMasterBlend);
      `)
  }
  mat.customProgramCacheKey = () => `madkart-paint-${paintHex}-${goldTrim ? 1 : 0}`
  mat.needsUpdate = true
  return mat
}

/** Upgrade a kit material while preserving ALL authored base textures, decals, and panel detail. */
function liveryMaterial(source: THREE.Material, customPaint?: string, isWheel = false, profileId?: KartProfileId): THREE.Material {
  const src = source as THREE.MeshStandardMaterial
  sharpenKartMaps(src)
  const name = (src.name || '').toLowerCase()
  if (isWheel || name.includes('tire') || name.includes('tyre')) {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: src.map ? new THREE.Color('#c2c7cf') : (src.color ? src.color.clone() : new THREE.Color('#1c1e24')),
      map: src.map ?? null,
      normalMap: src.normalMap ?? null,
      roughnessMap: src.roughnessMap ?? null,
      metalnessMap: src.metalnessMap ?? null,
      roughness: Math.max(src.roughness ?? 0.89, 0.88),
      metalness: Math.min(src.metalness ?? 0.04, 0.08),
      envMapIntensity: 0.65,
    })
  }
  if (name.includes('glass') || name.includes('windshield') || name.includes('window')) {
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: src.map ? new THREE.Color('#9ec6de') : new THREE.Color('#345872'),
      map: src.map ?? null,
      roughness: 0.04,
      metalness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.75,
    })
  }
  const classPaint = customPaint ?? (profileId ? MASTER_LIVERY_PAINT[profileId] : undefined)
  if ((name.includes('carroceria') || name.includes('front')) && classPaint) {
    return madKartBodyPaintMaterial(src, classPaint, false)
  }
  if (profileId === 'legendary' && name.includes('chassi')) {
    return madKartBodyPaintMaterial(src, '#f5c249', true)
  }
  const baseColor = src.color ? src.color.clone() : new THREE.Color('#ffffff')
  const isMetallicTrim = (src.metalness ?? 0) > 0.25 || name.includes('chrome') || name.includes('grey') || name.includes('gray') || name.includes('engine') || name.includes('chassi')
  if (customPaint && !isMetallicTrim) {
    baseColor.lerp(new THREE.Color(customPaint), 0.36)
  }
  if (isMetallicTrim) {
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: baseColor,
      map: src.map ?? null,
      normalMap: src.normalMap ?? null,
      roughnessMap: src.roughnessMap ?? null,
      metalnessMap: src.metalnessMap ?? null,
      roughness: Math.min(src.roughness ?? 0.22, 0.2),
      metalness: Math.max(src.metalness ?? 0.78, 0.86),
      clearcoat: 0.65,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.65,
    })
  }
  return new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: baseColor,
    map: src.map ?? null,
    normalMap: src.normalMap ?? null,
    roughnessMap: src.roughnessMap ?? null,
    metalnessMap: src.metalnessMap ?? null,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color('#000000'),
    emissiveMap: src.emissiveMap ?? null,
    emissiveIntensity: src.emissiveIntensity ?? 0,
    roughness: Math.min(src.roughness ?? 0.36, 0.22),
    metalness: Math.max(src.metalness ?? 0.14, 0.24),
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.48,
  })
}

function jetConeMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPower: { value: 0.5 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uPower;
      void main() {
        vUv = uv;
        vec3 p = position;
        float tip = 1.0 - uv.y;
        p.x *= 1.0 + sin(uTime * 38.0 + uv.y * 12.0) * 0.08 * tip;
        p.z *= 1.0 + cos(uTime * 34.0 + uv.y * 10.0) * 0.08 * tip;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uPower;
      uniform vec3 uColor;
      void main() {
        float axial = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.05, 1.0 - vUv.y);
        float diamonds = 0.55 + 0.45 * sin(vUv.y * 26.0 - uTime * 36.0);
        vec3 core = mix(uColor, vec3(1.0, 0.98, 0.88), smoothstep(0.45, 0.95, vUv.y));
        float alpha = (0.28 + 0.65 * uPower) * (1.0 - vUv.y * 0.25) * pow(vUv.y, 0.55) * (0.72 + 0.28 * diamonds);
        gl_FragColor = vec4(core * (1.2 + uPower * 0.8), clamp(alpha * axial * 1.4, 0.0, 0.95));
      }
    `,
  })
}

function exhaustBellGeometry(outerR: number, length: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(outerR * 0.68, 0),
    new THREE.Vector2(outerR * 0.85, length * 0.4),
    new THREE.Vector2(outerR, length),
    new THREE.Vector2(outerR * 0.82, length),
    new THREE.Vector2(outerR * 0.58, length * 0.35),
  ]
  const g = new THREE.LatheGeometry(pts, 18)
  g.computeVertexNormals()
  return g
}

function buildSpecialFx(body: THREE.Group, profileId: KartProfileId, accent: string, bodyBox: THREE.Box3, exhausts: THREE.Vector3[]): KartSpecialFx {
  const group = new THREE.Group()
  group.name = `special-fx-${profileId}`
  const profile = kartProfileById(profileId)
  const fxHex = profile?.accent ?? accent
  const baseColor = new THREE.Color(profile?.kart ?? accent)
  const accentColor = new THREE.Color(fxHex)
  const rings: THREE.Mesh[] = []
  const cones: THREE.ShaderMaterial[] = []
  const glowMeshes: THREE.Mesh[] = []
  const orbiters: THREE.Object3D[] = []

  const width = bodyBox.isEmpty() ? 1.7 : bodyBox.max.x - bodyBox.min.x
  const minY = bodyBox.isEmpty() ? 0.1 : bodyBox.min.y
  const maxY = bodyBox.isEmpty() ? 1.45 : bodyBox.max.y
  const length = bodyBox.isEmpty() ? 3.2 : bodyBox.max.z - bodyBox.min.z
  const rearZ = bodyBox.isEmpty() ? -1.5 : bodyBox.min.z
  const frontZ = bodyBox.isEmpty() ? 1.5 : bodyBox.max.z

  const chromeMat = new THREE.MeshPhysicalMaterial({ color: '#dde3ea', metalness: 0.92, roughness: 0.16, clearcoat: 0.55, envMapIntensity: 1.4 })
  const carbonMat = new THREE.MeshPhysicalMaterial({ color: '#1e232b', metalness: 0.35, roughness: 0.32, clearcoat: 0.85, clearcoatRoughness: 0.08, envMapIntensity: 1.2 })
  const goldMat = new THREE.MeshPhysicalMaterial({ color: '#f5c249', metalness: 0.9, roughness: 0.2, clearcoat: 0.75, envMapIntensity: 1.5 })
  const paintAeroMat = new THREE.MeshPhysicalMaterial({ color: baseColor, metalness: 0.38, roughness: 0.22, clearcoat: 0.95, envMapIntensity: 1.35 })
  const emissiveMat = (hex: string, _intensity = 1.6, opacity = 0.9) => new THREE.MeshBasicMaterial({
    color: hex,
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
    depthWrite: opacity >= 1,
  })

  // Sleek soft ground-bounced LED underglow pool tucked cleanly underneath the Master chassis.
  const ugTex = getUnderglowTexture()
  if (ugTex) {
    const ug = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 1.15, length * 0.92),
      new THREE.MeshBasicMaterial({ map: ugTex, color: fxHex, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    ug.rotation.x = -Math.PI / 2
    ug.position.set(0, 0.036, (bodyBox.min.z + bodyBox.max.z) * 0.5)
    ug.renderOrder = 2
    group.add(ug)
    glowMeshes.push(ug)
  }

  // Smooth sculpted projector exhaust tips + dynamic jet flame cores at real rear outlets.
  const addExhaustTip = (ex: THREE.Vector3, bellR: number, bellLen: number, coneLen: number, flameHex: string) => {
    const bell = new THREE.Mesh(exhaustBellGeometry(bellR, bellLen), chromeMat)
    bell.rotation.x = -Math.PI / 2
    bell.position.set(ex.x, ex.y, rearZ + 0.06)
    group.add(bell)
    const mat = jetConeMaterial(flameHex)
    const coneMesh = new THREE.Mesh(new THREE.ConeGeometry(bellR * 0.88, coneLen, 16, 1, true), mat)
    coneMesh.rotation.x = -Math.PI / 2
    coneMesh.position.set(ex.x, ex.y, rearZ - bellLen * 0.55 - coneLen * 0.45)
    group.add(coneMesh)
    cones.push(mat)
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(bellR * 0.72, bellR * 0.14, 8, 20),
      new THREE.MeshBasicMaterial({ color: flameHex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }),
    )
    innerRing.position.set(ex.x, ex.y, rearZ - bellLen + 0.04)
    group.add(innerRing)
    rings.push(innerRing)
  }

  switch (profileId) {
    case 'speed': {
      // Master Apex F1 Aero: Carbon twin-plane rear DRS wing + front nose splitter + cyan plasma jets + slipstream rings.
      const wingY = maxY + 0.18
      const wingZ = rearZ + 0.24
      const mainPlane = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.045, 0.34), carbonMat)
      mainPlane.position.set(0, wingY, wingZ)
      mainPlane.rotation.x = 0.08
      const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.035, 0.18), paintAeroMat)
      drsFlap.position.set(0, wingY + 0.09, wingZ - 0.09)
      drsFlap.rotation.x = 0.22
      group.add(mainPlane, drsFlap)
      for (const side of [-1, 1]) {
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.42), paintAeroMat)
        endplate.position.set(side * width * 0.48, wingY + 0.02, wingZ - 0.02)
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.16), chromeMat)
        strut.position.set(side * width * 0.2, wingY - 0.16, wingZ + 0.04)
        const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.26), carbonMat)
        fPlate.position.set(side * width * 0.38, minY + 0.22, frontZ - 0.18)
        group.add(endplate, strut, fPlate)
      }
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 0.032, 0.2), carbonMat)
      splitter.position.set(0, minY + 0.15, frontZ - 0.1)
      group.add(splitter)
      for (const ex of exhausts) addExhaustTip(ex, 0.085, 0.18, 0.72, fxHex)
      for (let i = 0; i < 2; i += 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.24 + i * 0.1, 0.012, 8, 32),
          new THREE.MeshBasicMaterial({ color: i === 0 ? fxHex : '#ffe06a', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }),
        )
        ring.position.set(0, minY + (maxY - minY) * 0.34, rearZ - 0.18 - i * 0.22)
        group.add(ring)
        rings.push(ring)
      }
      break
    }
    case 'monster': {
      // Master Baja Crawler: Tubular rollbar with 4 rally LED foglamps + vertical chrome diesel stacks + heavy skid bumper.
      const barY = maxY + 0.14
      const barZ = rearZ + length * 0.36
      const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, width * 0.56, 12), carbonMat)
      crossBar.rotation.z = Math.PI / 2
      crossBar.position.set(0, barY, barZ)
      group.add(crossBar)
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.32, 10), carbonMat)
        post.position.set(side * width * 0.27, barY - 0.15, barZ)
        post.rotation.z = -side * 0.18
        group.add(post)
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.54, 14), chromeMat)
        stack.position.set(side * width * 0.27, maxY - 0.08, rearZ + 0.34)
        stack.rotation.x = -0.18
        const flare = new THREE.Mesh(exhaustBellGeometry(0.072, 0.12), chromeMat)
        flare.position.set(side * width * 0.27, maxY + 0.17, rearZ + 0.29)
        flare.rotation.x = -0.18
        const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 8, 18), emissiveMat(fxHex, 1.8, 0.85))
        rimGlow.rotation.x = Math.PI / 2 - 0.18
        rimGlow.position.set(side * width * 0.27, maxY + 0.26, rearZ + 0.27)
        group.add(stack, flare, rimGlow)
        glowMeshes.push(rimGlow)
      }
      for (const lx of [-0.28, -0.1, 0.1, 0.28]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 12), carbonMat)
        pod.rotation.x = Math.PI / 2
        pod.position.set(lx, barY + 0.05, barZ + 0.02)
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 12), emissiveMat('#fff4c4', 1.8, 0.96))
        lens.position.set(lx, barY + 0.05, barZ + 0.058)
        group.add(pod, lens)
        glowMeshes.push(lens)
      }
      const bullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, width * 0.62, 12), chromeMat)
      bullBar.rotation.z = Math.PI / 2
      bullBar.position.set(0, minY + 0.26, frontZ - 0.04)
      group.add(bullBar)
      for (const ex of exhausts) addExhaustTip(ex, 0.085, 0.14, 0.5, fxHex)
      break
    }
    case 'rocket': {
      // Master Twin-Turbine: Sculpted dual titanium jet-turbine nacelles + intake spinners firing amber Mach cones!
      const nacellePts = [
        new THREE.Vector2(0.08, 0),
        new THREE.Vector2(0.14, 0.14),
        new THREE.Vector2(0.145, 0.54),
        new THREE.Vector2(0.115, 0.72),
      ]
      const nacelleGeo = new THREE.LatheGeometry(nacellePts, 20)
      nacelleGeo.computeVertexNormals()
      const nacelleY = minY + (maxY - minY) * 0.56
      const nacelleZ = rearZ + 0.42
      for (const side of [-1, 1]) {
        const nx = side * width * 0.29
        const pod = new THREE.Mesh(nacelleGeo, chromeMat)
        pod.rotation.x = Math.PI / 2
        pod.position.set(nx, nacelleY, nacelleZ - 0.34)
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 10, 24), paintAeroMat)
        collar.position.set(nx, nacelleY, nacelleZ + 0.28)
        const coneSpinner = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 14), carbonMat)
        coneSpinner.rotation.x = Math.PI / 2
        coneSpinner.position.set(nx, nacelleY, nacelleZ + 0.34)
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.24), carbonMat)
        strut.position.set(side * width * 0.18, nacelleY - 0.08, nacelleZ)
        group.add(pod, collar, coneSpinner, strut)
        addExhaustTip(new THREE.Vector3(nx, nacelleY, rearZ), 0.12, 0.24, 1.05, fxHex)
      }
      break
    }
    case 'sports': {
      // Master GT Track: Sleek curved GT ducktail spoiler + brushed chrome diffuser exhausts + rear crimson LED bar.
      const spoilerZ = rearZ + 0.28
      const spoilerY = maxY + 0.04
      const blade = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.042, 0.24), paintAeroMat)
      blade.position.set(0, spoilerY, spoilerZ)
      blade.rotation.x = 0.14
      group.add(blade)
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.18), carbonMat)
        leg.position.set(side * width * 0.26, spoilerY - 0.09, spoilerZ)
        group.add(leg)
      }
      const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.03, 0.16), carbonMat)
      lip.position.set(0, minY + 0.14, frontZ - 0.08)
      group.add(lip)
      for (const ex of exhausts) addExhaustTip(ex, 0.08, 0.16, 0.58, '#7ce8ff')
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, width * 0.4, 6, 12), emissiveMat('#ff3b4f', 1.6, 0.88))
      bar.rotation.z = Math.PI / 2
      bar.position.set(0, minY + (maxY - minY) * 0.38, rearZ + 0.04)
      group.add(bar)
      glowMeshes.push(bar)
      break
    }
    case 'legendary': {
      // Master Royal Gold Apex: 24K brushed-gold aero fins + hovering royal halo + orbiting starlight motes + gold jets.
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.42), goldMat)
        fin.position.set(side * width * 0.28, maxY + 0.02, rearZ + 0.36)
        fin.rotation.x = -0.22
        fin.rotation.z = -side * 0.16
        group.add(fin)
      }
      for (const ex of exhausts) addExhaustTip(ex, 0.085, 0.17, 0.64, '#ffd45c')
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.016, 10, 40),
        new THREE.MeshBasicMaterial({ color: '#ffd45c', transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }),
      )
      halo.rotation.x = Math.PI / 2
      halo.position.set(0, maxY + 0.08, rearZ * 0.48)
      group.add(halo)
      rings.push(halo)
      const orbMat = new THREE.MeshBasicMaterial({ color: '#ffe585', transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false })
      for (let i = 0; i < 4; i += 1) {
        const star = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), orbMat.clone())
        star.userData.baseAngle = (i / 4) * Math.PI * 2
        star.userData.radius = 0.5
        star.userData.centerY = maxY + 0.09
        star.userData.centerZ = rearZ * 0.48
        group.add(star)
        orbiters.push(star)
      }
      break
    }
    case 'master': {
      // Signature Carbon Master: Original mad-kart obsidian finish + carbon splitter + teal plasma jets + wake ring.
      const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.032, 0.16), carbonMat)
      lip.position.set(0, minY + 0.14, frontZ - 0.08)
      group.add(lip)
      for (const ex of exhausts) {
        const mat = jetConeMaterial('#42f2d8')
        const coneMesh = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.68, 16, 1, true), mat)
        coneMesh.rotation.x = -Math.PI / 2
        coneMesh.position.set(ex.x, ex.y + 0.04, rearZ - 0.3)
        group.add(coneMesh)
        cones.push(mat)
      }
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.013, 8, 36),
        new THREE.MeshBasicMaterial({ color: '#42f2d8', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }),
      )
      ring.position.set(0, minY + (maxY - minY) * 0.36, rearZ - 0.14)
      group.add(ring)
      rings.push(ring)
      break
    }
  }
  body.add(group)
  return { group, profileId, rings, cones, glowMeshes, orbiters, baseColor, accentColor }
}

export function updateKartSpecialFx(
  view: KartView,
  time: number,
  speedRatio = 0.4,
  boosting = false,
  drifting = false,
): void {
  const fx = view.specialFx
  if (!fx) return
  const intensity = THREE.MathUtils.clamp((boosting ? 1 : 0.35 + speedRatio * 0.45) + (drifting ? 0.2 : 0), 0.25, 1.35)
  for (const mat of fx.cones) {
    mat.uniforms.uTime.value = time
    mat.uniforms.uPower.value = intensity
  }
  fx.rings.forEach((ring, i) => {
    const m = ring.material as THREE.MeshBasicMaterial
    if (fx.profileId === 'speed') {
      const wave = (time * (boosting ? 4.5 : 2.2) + i * 0.45) % 1
      const s = 0.78 + wave * (boosting ? 0.55 : 0.28)
      ring.scale.set(s, s, 1)
      m.opacity = (1 - wave) * (boosting ? 0.85 : 0.45)
    } else if (fx.profileId === 'master') {
      ring.rotation.z = time * 2.4 * (boosting ? 1.8 : 1)
      const s = 0.94 + Math.sin(time * 9 + i) * (boosting ? 0.14 : 0.05)
      ring.scale.setScalar(s)
      m.opacity = boosting ? 0.9 : 0.58
    } else if (fx.profileId === 'legendary') {
      ring.rotation.z = time * 1.4
      ring.scale.setScalar(0.95 + Math.sin(time * 5) * 0.05)
      m.opacity = boosting ? 0.9 : 0.6
    } else {
      const s = 0.88 + Math.sin(time * 18 + i) * 0.14 * intensity
      ring.scale.setScalar(s)
      m.opacity = 0.42 + 0.38 * intensity
    }
  })
  for (const orb of fx.orbiters) {
    const a = (orb.userData.baseAngle ?? 0) + time * (boosting ? 4.2 : 2.1)
    const r = (orb.userData.radius ?? 0.48) * (boosting ? 1.12 : 1)
    orb.position.set(
      Math.cos(a) * r,
      (orb.userData.centerY ?? 1) + Math.sin(time * 4 + a) * 0.07,
      (orb.userData.centerZ ?? -0.8) + Math.sin(a) * r,
    )
    orb.rotation.y = time * 3
  }
  for (const g of fx.glowMeshes) {
    const m = g.material as THREE.MeshBasicMaterial
    if (m.transparent) m.opacity = THREE.MathUtils.clamp((boosting ? 0.78 : 0.45) + Math.sin(time * 10) * 0.1, 0.22, 0.88)
  }
}

function buildKitKart(c: Character, kit: THREE.Object3D, paint: string, accent: string, scale: number, livery: boolean, profileId?: string, customPaint?: string): KartView {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const scene = kit.clone(true)
  scene.scale.setScalar(scale)
  scene.updateMatrixWorld(true)
  const wheels: THREE.Object3D[] = []
  const frontPivots: THREE.Object3D[] = []
  const rearPoints: THREE.Vector3[] = []
  const bodyBox = new THREE.Box3()
  const paintable = !!kit.userData.paintable
  const madKart = !!kit.userData.madKart
  body.add(scene)
  scene.updateMatrixWorld(true)

  // Ground actual rolling wheels on y = 0 so every GLB sits cleanly on the road surface.
  const isRoadWheelName = (name: string) => /^wheel-(front|rear|back)-/i.test(name)
  const wheelBounds = new THREE.Box3()
  scene.traverse(o => {
    if (o instanceof THREE.Mesh && isRoadWheelName(o.name)) {
      wheelBounds.union(new THREE.Box3().setFromObject(o))
    }
  })
  if (!wheelBounds.isEmpty() && Number.isFinite(wheelBounds.min.y)) {
    scene.position.y -= wheelBounds.min.y
    scene.updateMatrixWorld(true)
  }

  const meshes: THREE.Mesh[] = []
  scene.traverse(o => {
    if (o instanceof THREE.Mesh) meshes.push(o)
  })
  const profId = profileId as KartProfileId | undefined
  for (const m of meshes) {
    const isRoadWheel = isRoadWheelName(m.name)
    const isSpareWheel = /^wheel-back$/i.test(m.name)
    const sourceMaterial = m.material as THREE.Material
    if (isRoadWheel || isSpareWheel) {
      m.material = liveryMaterial(sourceMaterial, undefined, true, profId)
      if (profId === 'monster' && isRoadWheel) m.scale.multiplyScalar(1.22)
    } else if (madKart) {
      m.material = liveryMaterial(sourceMaterial, customPaint, false, profId)
    } else if (paintable) {
      m.material = sedanPaintMaterial(sourceMaterial, paint)
    } else if (livery) {
      m.material = liveryMaterial(sourceMaterial, customPaint, false, profId)
    } else {
      m.material = new THREE.MeshPhysicalMaterial({
        color: paint,
        metalness: 0.15,
        roughness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        emissive: paint,
        emissiveIntensity: 0.1,
      })
    }
    m.castShadow = true
    m.receiveShadow = true
    if (isRoadWheel) {
      if (/front/i.test(m.name)) {
        const parent = m.parent
        if (parent && /^steer-front-/i.test(parent.name)) {
          frontPivots.push(parent)
        } else if (parent) {
          // Kenney karts place wheel-front-left/right directly under scene without steering pivots.
          // Wrap in a steering pivot at the wheel's exact axle position so front wheels turn cleanly!
          const pivot = new THREE.Group()
          pivot.name = `steer-${m.name}`
          pivot.position.copy(m.position)
          m.position.set(0, 0, 0)
          parent.add(pivot)
          pivot.add(m)
          frontPivots.push(pivot)
        }
        // Only spin wheels that are geometrically circular in YZ; skip eccentric steering-knuckle assemblies.
        const geo = m.geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        const sz = geo.boundingBox ? geo.boundingBox.getSize(new THREE.Vector3()) : null
        const aspect = sz && sz.y > 0 && sz.z > 0 ? Math.max(sz.y, sz.z) / Math.min(sz.y, sz.z) : 1
        if (aspect < 1.25) wheels.push(m)
      } else {
        rearPoints.push(new THREE.Vector3().setFromMatrixPosition(m.matrixWorld))
        wheels.push(m)
      }
    }
  }
  // Re-ground scaled wheels cleanly on y = 0 after class wheel scaling (e.g. Monster's 1.22x tires).
  scene.updateMatrixWorld(true)
  const scaledWheelBounds = new THREE.Box3()
  scene.traverse(o => {
    if (o instanceof THREE.Mesh && isRoadWheelName(o.name)) {
      scaledWheelBounds.union(new THREE.Box3().setFromObject(o))
    }
  })
  if (!scaledWheelBounds.isEmpty() && Number.isFinite(scaledWheelBounds.min.y)) {
    scene.position.y -= scaledWheelBounds.min.y
  }
  scene.updateMatrixWorld(true)
  bodyBox.setFromObject(scene)
  if (paintable && !madKart) addSedanDesigns(body, c, profileId, accent, bodyBox)

  const { driver, head, tail } = buildDriver(c)
  driver.scale.setScalar(1.2)
  body.add(driver)

  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 2), bubbleMaterial())
  shield.position.y = 0.95
  shield.visible = false
  root.add(shield)

  const width = bodyBox.isEmpty() ? 1.5 : bodyBox.max.x - bodyBox.min.x
  const length = bodyBox.isEmpty() ? 3.1 : bodyBox.max.z - bodyBox.min.z
  const shadowOpacity = 0.74
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 2.15),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      color: '#ffffff',
      transparent: true,
      opacity: shadowOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  shadow.userData.baseOpacity = shadowOpacity
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(width * 0.66, length * 0.58, 1)
  shadow.renderOrder = 1

  const fxAccent = kartProfileById(profileId ?? '')?.accent ?? accent
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.84, 0.96, 32),
    new THREE.MeshBasicMaterial({ color: fxAccent, transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  glow.rotation.x = -Math.PI / 2
  glow.position.y = 0.03
  glow.scale.set(width * 0.56, length * 0.5, 1)
  glow.renderOrder = 2
  root.add(glow)

  const sparkPoints = rearPoints.length >= 2
    ? rearPoints.slice(0, 2).map(p => new THREE.Vector3(p.x, 0.06, p.z))
    : [new THREE.Vector3(width * 0.42, 0.06, bodyBox.min.z + 0.5), new THREE.Vector3(-width * 0.42, 0.06, bodyBox.min.z + 0.5)]
  const rearZ = bodyBox.isEmpty() ? -1.4 : bodyBox.min.z + 0.06
  const exhaustY = bodyBox.isEmpty() ? 0.42 : bodyBox.min.y + (bodyBox.max.y - bodyBox.min.y) * 0.24
  const exhaustSpread = Math.min(0.42, width * 0.2)
  const exhausts = [new THREE.Vector3(exhaustSpread, exhaustY, rearZ), new THREE.Vector3(-exhaustSpread, exhaustY, rearZ)]
  const specialFx = buildSpecialFx(body, (profileId as KartProfileId) ?? 'sports', accent, bodyBox, exhausts)

  return {
    root,
    body,
    driver,
    head,
    tail,
    frontPivots,
    wheels,
    sparkPoints,
    exhausts,
    shield,
    shadow,
    glow,
    specialFx,
  }
}

export function buildKart(c: Character, profile?: KartProfile | KartProfileId, customization?: KartCustomization): KartView {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const selectedProfile = typeof profile === 'string' ? kartProfileById(profile) : profile
  const customPaint = customization?.paint && customization.paint.toLowerCase() !== STOCK_PAINT ? customization.paint : undefined
  const kc = customPaint ?? c.kart
  const ac = customization?.accent ?? c.kartAccent
  const kit = selectedProfile ? kitTemplates.get(selectedProfile.id) : undefined
  if (kit) return buildKitKart(c, kit, kc, ac, kartScaleFor(selectedProfile?.id), !!selectedProfile && LIVERY_KITS.has(selectedProfile.id), selectedProfile?.id, customPaint)
  const design = KART_DESIGNS[c.id] ?? DEFAULT_DESIGN
  const chrome = new Parts()
  const glass = new Parts()
  const light = new Parts()
  const chassis = buildChassisParts(design, kc, ac, { chrome, glass, light })
  addSignature(chassis, c)
  if (selectedProfile?.id === 'speed') {
    chassis.add(box(0.09, 0.035, 1.25), ac, [0, 0.57, 0.05])
    chassis.add(cone(0.24, 0.42, 6), ac, [0, 0.68, 0.91], [-Math.PI / 2, 0, 0])
  } else if (selectedProfile?.id === 'monster') {
    for (const s of [1, -1]) {
      chassis.add(box(0.28, 0.22, 1.15), ac, [s * 0.77, 0.64, 0.02])
      chassis.add(box(1.65, 0.16, 0.22), ac, [0, 0.36, 1.17])
    }
  } else if (selectedProfile?.id === 'rocket') {
    for (const s of [1, -1]) {
      chassis.add(box(0.12, 0.48, 0.62), ac, [s * 0.64, 0.56, -0.58], [0.15, 0, -s * 0.22])
      chassis.add(cyl(0.16, 0.22, 0.5, 8), '#d3d9e8', [s * 0.3, 0.52, -1.42], [Math.PI / 2, 0, 0])
    }
  } else if (selectedProfile?.id === 'sports') {
    for (const s of [1, -1]) chassis.add(box(0.08, 0.035, 1.48), ac, [s * 0.36, 0.58, 0.12])
    chassis.add(box(0.48, 0.14, 0.34), '#263b52', [0, 0.77, 0.32], [-0.08, 0, 0])
  } else if (selectedProfile?.id === 'legendary') {
    for (const s of [1, -1]) chassis.add(cone(0.14, 0.36, 5), ac, [s * 0.42, 1.42, -1.04], [0, 0, -s * 0.22])
    chassis.add(ico(0.16, 1), WHITE, [0, 0.72, 1.06], [0, 0, 0], [1, 1, 0.35])
  }
  body.add(chassis.mesh())
  body.add(chrome.mesh(CHROME))
  body.add(glass.mesh(GLASS))
  body.add(light.mesh(LIGHT))

  const { driver, head, tail } = buildDriver(c)
  // A tiny polished gold crown is the first free accessory in the no-grind garage.
  const crown = new Parts()
  crown.add(new THREE.CylinderGeometry(0.31, 0.34, 0.10, 10), '#f7c94b', [0, 0, 0])
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2
    crown.add(new THREE.ConeGeometry(0.075, 0.25, 5), '#ffe889', [Math.cos(a) * 0.25, 0.15, Math.sin(a) * 0.25])
  }
  crown.add(new THREE.SphereGeometry(0.055, 8, 6), '#ff6caa', [0, 0.04, 0.325])
  const crownMesh = crown.mesh()
  crownMesh.position.set(0, 0.55, 0)
  head.add(crownMesh)
  body.add(driver)

  const wheels: THREE.Object3D[] = []
  const frontPivots: THREE.Group[] = []
  const makeWheel = (r: number, w: number) => {
    const g = new THREE.Group()
    const tyre = new Parts()
    tyre.add(cyl(r, r, w, 14), '#ffffff', [0, 0, 0], [0, 0, Math.PI / 2])
    tyre.add(new THREE.TorusGeometry(r * 0.94, w * 0.22, 6, 18), '#ffffff', [0, 0, 0], [0, Math.PI / 2, 0])
    g.add(tyre.mesh(RUBBER))
    const rim = new Parts()
    rim.add(cyl(r * 0.62, r * 0.62, w + 0.03, 12), ac, [0, 0, 0], [0, 0, Math.PI / 2])
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2
      rim.add(box(w + 0.04, r * 0.5, 0.05), WHITE, [0, Math.sin(a) * r * 0.3, Math.cos(a) * r * 0.3], [a, 0, 0])
    }
    g.add(rim.mesh(TOON))
    const hub = new Parts().add(cyl(r * 0.22, r * 0.22, w + 0.06, 8), '#ffffff', [0, 0, 0], [0, 0, Math.PI / 2])
    g.add(hub.mesh(CHROME))
    return g
  }
  for (const s of [1, -1]) {
    const pivot = new THREE.Group()
    pivot.position.set(s * (design.width / 2 - 0.02), design.wheelR, design.length * 0.38)
    const w = makeWheel(design.wheelR, 0.3)
    pivot.add(w)
    root.add(pivot)
    frontPivots.push(pivot)
    wheels.push(w)
    const rear = makeWheel(design.wheelR + 0.04, 0.4)
    rear.position.set(s * (design.width / 2 + 0.02), design.wheelR + 0.04, -design.length * 0.38)
    root.add(rear)
    wheels.push(rear)
  }

  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 2), bubbleMaterial())
  shield.position.y = 0.95
  shield.visible = false
  root.add(shield)

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 2.5),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  shadow.userData.baseOpacity = 0.72
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.86, 1.26, 1)
  shadow.renderOrder = 1

  return {
    root,
    body,
    driver,
    head,
    tail,
    frontPivots,
    wheels,
    sparkPoints: [new THREE.Vector3(0.82, 0.05, -1.05), new THREE.Vector3(-0.82, 0.05, -1.05)],
    exhausts: [new THREE.Vector3(0.3, 0.95, -1.55), new THREE.Vector3(-0.3, 0.95, -1.55)],
    shield,
    shadow,
  }
}

/**
 * Head-and-shoulders portraits for UI cards, rendered once with the game renderer. `riderFor`
 * can supply a GLB driver for a racer so its card matches the race; without it the procedural
 * critter is drawn.
 */
export function renderPortraits(gl: THREE.WebGLRenderer, roster: Character[], size = 160, riderFor?: (c: Character) => THREE.Object3D | undefined): Map<string, string> {
  const out = new Map<string, string>()
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#fff4f8', '#7a688d', 1.7))
  const key = new THREE.DirectionalLight('#fff4e6', 2.4)
  key.position.set(2, 3, 4)
  scene.add(key)
  const rim = new THREE.DirectionalLight('#bfe2ff', 0.9)
  rim.position.set(-2.5, 2, -2)
  scene.add(rim)
  const cam = new THREE.PerspectiveCamera(27, 1, 0.1, 20)
  cam.position.set(0.24, 1.18, 2.38)
  cam.lookAt(0, 1.07, 0.04)
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 })
  target.texture.colorSpace = THREE.SRGBColorSpace
  const pixels = new Uint8Array(size * size * 4)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const prevTarget = gl.getRenderTarget()
  const prevClear = gl.getClearColor(new THREE.Color())
  const prevAlpha = gl.getClearAlpha()
  const prevTone = gl.toneMapping
  gl.setClearColor(0x000000, 0)
  for (const c of roster) {
    const { driver } = buildDriver(c)
    driver.rotation.y = 0.2
    scene.add(driver)
    const rider = riderFor?.(c)
    if (rider) {
      driver.visible = false
      rider.rotation.y = -0.14
      rider.position.y = 0.0
      scene.add(rider)
    }
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, cam)
    gl.readRenderTargetPixels(target, 0, 0, size, size, pixels)
    const img = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      const src = (size - 1 - y) * size * 4
      img.data.set(pixels.subarray(src, src + size * 4), y * size * 4)
    }
    ctx.clearRect(0, 0, size, size)
    ctx.putImageData(img, 0, 0)
    out.set(c.id, canvas.toDataURL('image/png'))
    scene.remove(driver)
    if (rider) scene.remove(rider)
    driver.traverse(o => (o as THREE.Mesh).geometry?.dispose())
  }
  gl.setRenderTarget(prevTarget)
  gl.setClearColor(prevClear, prevAlpha)
  gl.toneMapping = prevTone
  target.dispose()
  return out
}
