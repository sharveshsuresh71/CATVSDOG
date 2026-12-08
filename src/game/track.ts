import * as THREE from 'three'
import { COLLISION, groups, type SurfaceInfo } from '../engine/kart'
import type { Physics } from '../engine/physics'
import { TrackSpline } from '../engine/spline'
import { CONFIG } from './config'
import { TRACK_LAYOUTS, TRACK_PALETTES, type TrackId } from './track-data'

export { TRACKS } from './track-data'
export type { TrackId } from './track-data'

/**
 * Track layouts are data (control points + feature anchors by world position); meshes, colliders,
 * walls with branch gaps, the minimap and all lookups are generated from the splines so tweaking a
 * point keeps everything consistent.
 */
// [x, z, y]
export const MAIN_POINTS: [number, number, number][] = TRACK_LAYOUTS['candy-island'].points
/** Shortcut on the new custom circuit. */
export const SHORTCUT = TRACK_LAYOUTS['candy-island'].shortcut

export const HALF_WIDTH = 8
export const SHOULDER = 2.4
export const WALL = HALF_WIDTH + SHOULDER + 0.5
export const SHORT_HALF = 4.6
export const SHORT_WALL = SHORT_HALF + 0.9

export type PathId = 'main' | 'short'
export type Pad = { path: PathId; s: number; lateral: number; length: number; width: number }
export type Ramp = { s: number; length: number; width: number; lip: number }
export type ItemSpot = { pos: THREE.Vector3; path: PathId; mainS: number }

export type Loc = {
  path: PathId
  s: number
  lateral: number
  /** Distance along the main loop (shortcut positions are mapped onto it). */
  mainS: number
  half: number
  height: number
  distance: number
}

/** Per-racer tracking hints so lookups stay local. */
export class Tracker {
  hintMain = -1
  hintShort = -1
  loc: Loc = { path: 'main', s: 0, lateral: 0, mainS: 0, half: HALF_WIDTH, height: 0, distance: 0 }
}

const SPRINKLES = ['#ff7aa8', '#7fe0ff', '#ffd84d', '#a78bff', '#8ef0a0'].map(c => new THREE.Color(c))
let asphaltTextures: { color: THREE.CanvasTexture; roughness: THREE.DataTexture; normal: THREE.DataTexture } | undefined

function seededHash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function roadTextures(): typeof asphaltTextures {
  if (asphaltTextures || typeof document === 'undefined') return asphaltTextures
  const canvas = document.createElement('canvas')
  const size = 1024
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  // Seamless deterministic PBR asphalt aggregate height, albedo modulation, and micro-roughness.
  // Albedo stays near bright neutral so vertexColors drive each track's rich tarmac hue accurately.
  const img = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const tilePeriod = (Math.PI * 2) / size

  for (let y = 0; y < size; y += 1) {
    const ty = y * tilePeriod
    for (let x = 0; x < size; x += 1) {
      const tx = x * tilePeriod
      const i = y * size + x
      // Broad paving roller undulation + subtle lane-direction wear streaks
      const macro =
        Math.sin(tx * 2 + ty * 1) * 0.14 +
        Math.cos(tx * 3 - ty * 2) * 0.10 +
        Math.sin(ty * 5 + Math.cos(tx * 2) * 0.8) * 0.08
      const streak = Math.sin(ty * 11) * 0.05 + Math.cos(ty * 23 + Math.sin(tx * 3) * 0.4) * 0.03
      // Multi-scale crushed basalt & quartz aggregate grit
      const coarse = seededHash(Math.floor(x / 3), Math.floor(y / 3))
      const med = seededHash(Math.floor(x / 2) + 17.3, Math.floor(y / 2) + 9.1)
      const fine = seededHash(x + 41.7, y + 83.2)
      const grit = coarse * 0.46 + med * 0.34 + fine * 0.20
      const sparkle = fine > 0.965 ? 0.24 : 0
      const pit = coarse < 0.09 && fine < 0.35 ? -0.26 : 0

      height[i] = 0.5 + macro * 0.35 + (grit - 0.5) * 0.72 + sparkle * 0.3 + pit * 0.65

      // Neutral monochrome albedo modulation with subtle warm/cool mineral variation
      const base = 216 + (grit - 0.5) * 62 + macro * 22 + streak * 18 + sparkle * 52 + pit * 58
      const mineralShift = (med - 0.5) * 8
      const o = i * 4
      img.data[o] = Math.max(96, Math.min(255, Math.round(base + mineralShift)))
      img.data[o + 1] = Math.max(96, Math.min(255, Math.round(base)))
      img.data[o + 2] = Math.max(96, Math.min(255, Math.round(base - mineralShift * 0.7)))
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  // Subtle sealed tar expansion seams & hairline asphalt cracks (seamless wrap)
  ctx.strokeStyle = 'rgba(38, 42, 48, 0.22)'
  ctx.lineWidth = 2.0
  for (const seamX of [256, 768]) {
    ctx.beginPath()
    for (let y = 0; y <= size; y += 16) {
      const wobble = Math.sin((y / size) * Math.PI * 6 + seamX) * 2.2
      if (y === 0) ctx.moveTo(seamX + wobble, y)
      else ctx.lineTo(seamX + wobble, y)
    }
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(28, 30, 34, 0.16)'
  ctx.lineWidth = 1.2
  for (let c = 0; c < 14; c += 1) {
    let cx = seededHash(c * 3.1, 7.2) * size
    let cy = seededHash(c * 5.7, 2.9) * size
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    for (let s = 0; s < 10; s += 1) {
      cx += (seededHash(c * 13 + s, 1.4) - 0.5) * 34
      cy += (seededHash(c * 17 + s, 4.8) - 0.5) * 34
      ctx.lineTo(cx, cy)
    }
    ctx.stroke()
  }

  // Sobel 3x3 normal map & paired physical roughness map (peaks slightly satin, pits matte)
  const normal = new Uint8Array(size * size * 4)
  const roughness = new Uint8Array(size * size * 4)
  const strength = 2.4
  for (let y = 0; y < size; y += 1) {
    const ym = ((y + size - 1) % size) * size
    const yc = y * size
    const yp = ((y + 1) % size) * size
    for (let x = 0; x < size; x += 1) {
      const xm = (x + size - 1) % size
      const xp = (x + 1) % size
      const tl = height[ym + xm], t = height[ym + x], tr = height[ym + xp]
      const l = height[yc + xm], c = height[yc + x], r = height[yc + xp]
      const bl = height[yp + xm], b = height[yp + x], br = height[yp + xp]
      let nx = ((tl + 2 * l + bl) - (tr + 2 * r + br)) * strength
      let ny = ((tl + 2 * t + tr) - (bl + 2 * b + br)) * strength
      const inv = 1 / Math.hypot(nx, ny, 1)
      nx *= inv
      ny *= inv
      const o = (yc + x) * 4
      normal[o] = Math.round((nx * 0.5 + 0.5) * 255)
      normal[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      normal[o + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      normal[o + 3] = 255
      // Polished mineral aggregate tips catch grazing sun; recessed pores stay rough
      const rv = Math.max(158, Math.min(246, Math.round(234 - c * 64 + (seededHash(x * 1.9, y * 1.3) - 0.5) * 18)))
      roughness[o] = roughness[o + 1] = roughness[o + 2] = rv
      roughness[o + 3] = 255
    }
  }

  const color = new THREE.CanvasTexture(canvas)
  color.wrapS = color.wrapT = THREE.RepeatWrapping
  color.colorSpace = THREE.SRGBColorSpace
  color.anisotropy = 16
  const normalMap = new THREE.DataTexture(normal, size, size, THREE.RGBAFormat)
  const roughnessMap = new THREE.DataTexture(roughness, size, size, THREE.RGBAFormat)
  for (const map of [normalMap, roughnessMap]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 16
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.needsUpdate = true
  }
  asphaltTextures = { color, normal: normalMap, roughness: roughnessMap }
  return asphaltTextures
}

export class Track {
  readonly trackId: TrackId
  readonly palette: (typeof TRACK_PALETTES)[TrackId]
  readonly main: TrackSpline
  readonly short: TrackSpline
  readonly group = new THREE.Group()
  readonly pads: Pad[] = []
  readonly ramps: Ramp[] = []
  readonly itemSpots: ItemSpot[] = []
  readonly routeObstacles: { position: THREE.Vector3; radius: number; hazard: boolean }[] = []
  /** Shortcut s-range (fraction of its length) covered with slow cotton-candy fluff. */
  readonly fluff: { from: number; to: number }
  readonly shortMap: { start: number; end: number }
  readonly padMeshes: THREE.Mesh[] = []
  readonly landmarks: { arch: THREE.Vector3; archYaw: number; ramp: THREE.Vector3 }
  private readonly shortBox = new THREE.Box3()
  private readonly chevron: THREE.CanvasTexture

  constructor(private readonly physics: Physics, trackId: TrackId = 'candy-island') {
    this.trackId = trackId
    this.palette = TRACK_PALETTES[trackId]
    const source = TRACK_LAYOUTS[trackId]
    // Grand-prix scale: expand the full centreline and every feature anchor so each lap
    // has a genuinely longer route with more room for overtakes and scenic set pieces.
    const SCALE = 2.05
    const layout = {
      ...source,
      points: source.points.map(([x, z, y]) => [x * SCALE, z * SCALE, y] as [number, number, number]),
      shortcut: { from: [source.shortcut.from[0] * SCALE, source.shortcut.from[1] * SCALE] as [number, number], via: source.shortcut.via.map(([x, z, y]) => [x * SCALE, z * SCALE, y] as [number, number, number]), to: [source.shortcut.to[0] * SCALE, source.shortcut.to[1] * SCALE] as [number, number] },
      rampAt: [source.rampAt[0] * SCALE, source.rampAt[1] * SCALE] as [number, number],
      padsAt: source.padsAt.map(([x, z]) => [x * SCALE, z * SCALE] as [number, number]),
      itemsAt: source.itemsAt.map(([x, z]) => [x * SCALE, z * SCALE] as [number, number]),
    }
    this.fluff = trackId === 'candy-island' ? { from: 0.36, to: 0.7 } : { from: 2, to: -1 }
    this.main = new TrackSpline(layout.points.map(([x, z, y]) => ({ x, y, z })), { closed: true, step: 1, halfWidth: HALF_WIDTH })
    const shortcut = layout.shortcut
    const sA = this.main.closest(new THREE.Vector3(shortcut.from[0], 0, shortcut.from[1])).s
    const sB = this.main.closest(new THREE.Vector3(shortcut.to[0], 1, shortcut.to[1])).s
    const probe = this.main.closest(new THREE.Vector3(shortcut.via[0][0], 0, shortcut.via[0][1]))
    const inner = Math.sign(probe.lateral) || 1
    // Branch mouths follow the main road's tangent before peeling away, so the split reads as a
    // clear fork and karts never meet a wall end head-on.
    const pts = [
      this.main.pointAt(sA - 20, inner * 2.5),
      this.main.pointAt(sA - 8, inner * 6),
      this.main.pointAt(sA + 4, inner * 11.5),
      ...shortcut.via.map(([x, z, y]) => new THREE.Vector3(x, y, z)),
      this.main.pointAt(sB - 4, inner * 11.5),
      this.main.pointAt(sB + 8, inner * 6),
      this.main.pointAt(sB + 20, inner * 2.5),
    ]
    this.short = new TrackSpline(pts, { closed: false, step: 1, halfWidth: SHORT_HALF })
    this.shortMap = { start: this.main.wrap(sA - 20), end: this.main.wrap(sB + 20) }
    for (const smp of this.short.samples) this.shortBox.expandByPoint(smp.pos)
    this.shortBox.expandByScalar(SHORT_WALL + 2)
    this.chevron = chevronTexture()

    // Feature anchors by world position (robust to spline edits).
    const sAt = (x: number, z: number) => this.main.closest(new THREE.Vector3(x, 0, z)).s
    const crest = sAt(...layout.rampAt)
    this.ramps.push({ s: crest + 9, length: 8, width: 7.2, lip: 1.35 })
    layout.padsAt.forEach(([x, z], i) => this.pads.push({ path: 'main', s: sAt(x, z), lateral: i % 2 ? -2.5 : 2.5, length: 5, width: 4.5 }))
    this.pads.push({ path: 'short', s: this.short.length * 0.25, lateral: 0, length: 5, width: 5 })

    // Keep pickup crates on the shoulders; the centre of the racing line stays clear.
    const row = (s: number, lats = [-9.3, 9.3]) => {
      for (const lat of lats) this.itemSpots.push({ pos: this.main.pointAt(s, lat).add(new THREE.Vector3(0, 1.1, 0)), path: 'main', mainS: this.main.wrap(s) })
    }
    for (const [x, z] of layout.itemsAt) row(sAt(x, z))
    for (const lat of [-4.2, 4.2]) {
      const s = this.short.length * 0.83
      this.itemSpots.push({ pos: this.short.pointAt(s, lat).add(new THREE.Vector3(0, 1.1, 0)), path: 'short', mainS: this.mapShort(s) })
    }

    this.buildRoad()
    this.buildShortcut()
    this.buildWalls()
    this.buildRoadbed()
    this.buildPads()
    this.buildRamps()
    this.buildStartLine()
    const archS = crest - 10
    this.landmarks = { arch: this.main.pointAt(archS), archYaw: this.main.yawAt(archS), ramp: this.main.pointAt(this.ramps[0].s) }
  }

  get length(): number {
    return this.main.length
  }

  mapShort(s: number): number {
    const span = this.main.delta(this.shortMap.start, this.shortMap.end)
    return this.main.wrap(this.shortMap.start + (s / this.short.length) * span)
  }

  /** Where is `pos` on the circuit? Uses and updates the tracker's hints. */
  locate(pos: THREE.Vector3, t: Tracker): Loc {
    const cm = this.main.closest(pos, t.hintMain)
    t.hintMain = cm.index
    let loc: Loc = { path: 'main', s: cm.s, lateral: cm.lateral, mainS: cm.s, half: HALF_WIDTH, height: cm.height, distance: cm.distance }
    if (this.shortBox.containsPoint(pos)) {
      const cs = this.short.closest(pos, t.hintShort)
      t.hintShort = cs.index
      const offMain = Math.abs(cm.lateral) > WALL - 0.2
      if (offMain && Math.abs(cs.lateral) < SHORT_WALL + 1.5 && cs.s > 1 && cs.s < this.short.length - 1) {
        loc = { path: 'short', s: cs.s, lateral: cs.lateral, mainS: this.mapShort(cs.s), half: SHORT_HALF, height: cs.height, distance: cs.distance }
      }
    } else t.hintShort = -1
    t.loc = loc
    return loc
  }

  surface(loc: Loc): SurfaceInfo {
    let speedMul = 1
    let gripMul = 1
    if (Math.abs(loc.lateral) > loc.half + 0.25) {
      speedMul = CONFIG.surface.offroadSpeed
      gripMul = CONFIG.surface.offroadGrip
    }
    if (loc.path === 'short') {
      const f = loc.s / this.short.length
      if (f > this.fluff.from && f < this.fluff.to) {
        speedMul = Math.min(speedMul, CONFIG.surface.fluffSpeed)
        gripMul = 0.85
      }
    }
    let boostPad = false
    for (const p of this.pads) {
      if (p.path !== loc.path) continue
      const spline = p.path === 'main' ? this.main : this.short
      const ds = spline.delta(p.s, loc.s)
      if (ds >= -p.length / 2 && ds <= p.length / 2 && Math.abs(loc.lateral - p.lateral) < p.width / 2) boostPad = true
    }
    return { speedMul, gripMul, boostPad }
  }

  /** Safe respawn: centre of the path near the given location, facing forward. */
  respawn(loc: Loc, back = 6): { pos: THREE.Vector3; yaw: number } {
    const spline = loc.path === 'main' ? this.main : this.short
    const s = loc.path === 'main' ? loc.s - back : Math.max(2, loc.s - back)
    const pos = spline.pointAt(s, THREE.MathUtils.clamp(loc.lateral * 0.3, -2, 2))
    // Keep away from the ramp lip.
    for (const r of this.ramps) if (loc.path === 'main' && Math.abs(this.main.delta(r.s, s)) < r.length + 3) pos.copy(this.main.pointAt(r.s - r.length - 4, 4))
    return { pos, yaw: spline.yawAt(s) }
  }

  /** Grid slot `i` (0 = pole) behind the start line. */
  gridSlot(i: number): { pos: THREE.Vector3; yaw: number; s: number } {
    const row = Math.floor(i / 2)
    const col = i % 2
    const s = this.main.length - 7 - row * 7 - col * 3.2
    return { pos: this.main.pointAt(s, col === 0 ? -3.4 : 3.4), yaw: this.main.yawAt(s), s }
  }

  /** Minimap polylines in world XZ. */
  outline(step = 5): { main: [number, number][]; short: [number, number][] } {
    const main: [number, number][] = []
    for (let s = 0; s < this.main.length; s += step) {
      const p = this.main.pointAt(s)
      main.push([p.x, p.z])
    }
    const short: [number, number][] = []
    for (let s = 0; s <= this.short.length; s += step) {
      const p = this.short.pointAt(s)
      short.push([p.x, p.z])
    }
    return { main, short }
  }

  updateVisuals(time: number): void {
    this.chevron.offset.y = -time * 1.6
    for (const m of this.padMeshes) (m.material as THREE.MeshBasicMaterial).color.setScalar(0.85 + Math.sin(time * 8) * 0.15)
  }

  // ─── geometry ─────────────────────────────────────────────────────────

  private insideShortFootprint(p: THREE.Vector3, margin: number): boolean {
    if (!this.shortBox.containsPoint(p)) return false
    const c = this.short.closest(p)
    return c.distance < SHORT_HALF + margin && c.s > 0.5 && c.s < this.short.length - 0.5
  }

  private insideMainFootprint(p: THREE.Vector3, margin: number): boolean {
    return this.main.closest(p).distance < HALF_WIDTH + SHOULDER + margin
  }

  private buildRoad(): void {
    const sp = this.main
    const hw = HALF_WIDTH
    const road = new THREE.Color(this.palette.road)
    // Subtle worn tarmac & darker rubberized racing-line track along both lanes
    const road2 = new THREE.Color(this.palette.road).lerp(new THREE.Color(this.palette.roadAlt), 0.24)
    const rubberLine = new THREE.Color(this.palette.road).multiplyScalar(0.84)
    const lane = new THREE.Color(this.palette.lane)
    const edgeLine = new THREE.Color('#eceef0')
    const kerbA = new THREE.Color(this.palette.kerbA)
    const kerbB = new THREE.Color(this.palette.kerbB)
    const shoulder = new THREE.Color(this.palette.shoulder)
    const shoulderAlt = new THREE.Color(this.palette.shoulder).multiplyScalar(0.92)
    const bands: { a: number; b: number; color: (i: number, j: number) => THREE.Color; y?: number; materialIndex?: number }[] = [
      { a: -hw - SHOULDER, b: -hw, color: (i, j) => ((i + j) % 4 === 0 ? shoulderAlt : sprinkle(i, j, shoulder)) },
      { a: -hw, b: -hw + 0.9, color: i => (Math.floor(i / 2) % 2 ? kerbA : kerbB), y: 0.035 },
      { a: -hw + 0.9, b: -hw + 1.18, color: () => edgeLine, y: 0.008 },
      { a: -hw + 1.18, b: -4.9, color: (i, j) => ((i * 7 + j) % 5 === 0 ? road2 : road), materialIndex: 1 },
      { a: -4.9, b: -1.9, color: (i, j) => ((i * 3 + j) % 6 === 0 ? road : rubberLine), materialIndex: 1 },
      { a: -1.9, b: -0.16, color: (i, j) => ((i * 5 + j) % 5 === 0 ? road2 : road), materialIndex: 1 },
      { a: -0.16, b: 0.16, color: i => (Math.floor(i / 3) % 2 ? lane : road), y: 0.006 },
      { a: 0.16, b: 1.9, color: (i, j) => ((i * 5 + j) % 7 === 0 ? road2 : road), materialIndex: 1 },
      { a: 1.9, b: 4.9, color: (i, j) => ((i * 3 + j) % 6 === 0 ? road : rubberLine), materialIndex: 1 },
      { a: 4.9, b: hw - 1.18, color: (i, j) => ((i * 7 + j) % 7 === 0 ? road2 : road), materialIndex: 1 },
      { a: hw - 1.18, b: hw - 0.9, color: () => edgeLine, y: 0.008 },
      { a: hw - 0.9, b: hw, color: i => (Math.floor(i / 2) % 2 ? kerbB : kerbA), y: 0.035 },
      { a: hw, b: hw + SHOULDER, color: (i, j) => ((i + j) % 4 === 0 ? shoulderAlt : sprinkle(i + 3, j, shoulder)) },
    ]
    const geo = ribbon(sp, bands, 2, 1)
    const surface = roadTextures()
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: surface?.color,
        normalMap: surface?.normal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: surface?.roughness,
        roughness: 0.86,
        metalness: 0.03,
        envMapIntensity: 0.95,
      }),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: surface?.color,
        normalMap: surface?.normal,
        normalScale: new THREE.Vector2(0.46, 0.46),
        roughnessMap: surface?.roughness,
        roughness: 0.9,
        metalness: 0.05,
        envMapIntensity: 1.25,
      }),
    ])
    mesh.name = 'continuous-race-road'
    mesh.userData.trackRoadSurface = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.addGroundCollider(sp, WALL + 3)
  }

  private buildShortcut(): void {
    const sp = this.short
    const hw = SHORT_HALF
    const kerbA = new THREE.Color(this.palette.kerbA)
    const kerbB = new THREE.Color(this.palette.kerbB)
    const shortBase = new THREE.Color(this.trackId === 'candy-island' ? '#46683a' : this.palette.roadAlt)
    const mossAlt = new THREE.Color(this.trackId === 'candy-island' ? '#38552f' : this.palette.road)
    const mossAt = (i: number) => ((i * 3) % 7) < 2
    const bands: { a: number; b: number; color: (i: number, j: number) => THREE.Color; y?: number; materialIndex?: number }[] = [
      { a: -hw - 0.7, b: -hw, color: (i: number) => (Math.floor(i / 2) % 2 ? kerbA : kerbB), y: 0.035 },
      { a: -hw, b: 0, color: (i: number) => (mossAt(i) ? mossAlt : shortBase), materialIndex: 1 },
      { a: 0, b: hw, color: (i: number) => (mossAt(i + 2) ? mossAlt : shortBase), materialIndex: 1 },
      { a: hw, b: hw + 0.7, color: (i: number) => (Math.floor(i / 2) % 2 ? kerbB : kerbA), y: 0.035 },
    ]
    const geo = ribbon(sp, bands, 2, 2, -0.03, (p: THREE.Vector3) => this.insideMainFootprint(p, -0.4))
    const surface = roadTextures()
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: surface?.color,
        normalMap: surface?.normal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: surface?.roughness,
        roughness: 0.88,
        metalness: 0.03,
      }),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: surface?.color,
        normalMap: surface?.normal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: surface?.roughness,
        roughness: 0.92,
        metalness: 0.04,
        envMapIntensity: 1.15,
      }),
    ])
    mesh.name = 'continuous-shortcut-road'
    mesh.userData.trackRoadSurface = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.addGroundCollider(sp, SHORT_WALL + 2.5, -0.02)
  }

  private addGroundCollider(sp: TrackSpline, half: number, yOff = 0): void {
    const verts: number[] = []
    const idx: number[] = []
    const lats = [-half, -half * 0.5, 0, half * 0.5, half]
    const n = sp.samples.length
    for (const smp of sp.samples) for (const l of lats) verts.push(smp.pos.x + smp.right.x * l, smp.pos.y + yOff, smp.pos.z + smp.right.z * l)
    const rows = sp.closed ? n : n - 1
    const w = lats.length
    for (let i = 0; i < rows; i += 1) {
      const a = i * w
      const b = ((i + 1) % n) * w
      for (let j = 0; j < w - 1; j += 1) idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1)
    }
    this.physics.addStaticTrimesh(new Float32Array(verts), new Uint32Array(idx), groups(COLLISION.GROUND, COLLISION.DEBRIS))
  }

  private buildWalls(): void {
    const positions: number[] = []
    const colors: number[] = []
    const wallGroups = groups(COLLISION.WALL, COLLISION.KART | COLLISION.DEBRIS)
    const addWall = (sp: TrackSpline, offset: number, skip: (p: THREE.Vector3) => boolean) => {
      const n = sp.samples.length
      const stride = 2
      const count = sp.closed ? n : n - stride
      for (const side of [-1, 1]) {
        let k = 0
        for (let i = 0; i < count; i += stride) {
          const a = sp.samples[i]
          const b = sp.samples[(i + stride) % n]
          const pa = a.pos.clone().addScaledVector(a.right, side * offset)
          const pb = b.pos.clone().addScaledVector(b.right, side * offset)
          k += 1
          if (skip(pa) || skip(pb)) continue
          // Collider: tall invisible slab so jumps can never clear the barrier.
          const dir = pb.clone().sub(pa)
          const len = dir.length()
          dir.normalize()
          const out = new THREE.Vector3(a.right.x, 0, a.right.z).multiplyScalar(side * 0.5)
          const center = pa.clone().add(pb).multiplyScalar(0.5).add(out)
          center.y += 2
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)
          this.physics.addStaticBox(center, new THREE.Vector3(1, 6, len + 0.5), q, 0, wallGroups)
          // Realistic motorsport double-wave Armco steel guardrail atop a concrete Jersey base.
          const useSteel = this.trackId === 'pet-city' || this.trackId === 'dog-park' || this.trackId === 'cat-kingdom'
          const col = useSteel
            ? new THREE.Color(k % 4 === 0 ? '#aeb7bf' : '#8d97a1')
            : new THREE.Color(k % 2 ? this.palette.kerbA : this.palette.kerbB)
          const accentBand = useSteel && k % 6 === 0 ? new THREE.Color(this.palette.kerbA) : undefined
          rail(positions, colors, pa, pb, a.right, b.right, side, col, accentBand)
        }
      }
    }
    addWall(this.main, WALL, p => this.insideShortFootprint(p, 1.2))
    addWall(this.short, SHORT_WALL, p => this.insideMainFootprint(p, 1.6))
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.56,
      envMapIntensity: 1.25,
    }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.group.add(mesh)
  }

  /**
   * Solid outer roadbed verge/embankment aprons, viaduct underside decks, and bridge piers.
   * Seamlessly blends every circuit's guardrail base into the surrounding terrain so elevated
   * roads never float like thin paper strips and track edges never show empty side gaps.
   */
  private buildRoadbed(): void {
    const pos: number[] = []
    const col: number[] = []
    const uv: number[] = []
    const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, sa: number, sb: number, sc: number, la: number, lb: number, lc: number) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
      col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b)
      uv.push(sa, la, sb, lb, sc, lc)
    }

    const isUrban = this.trackId === 'pet-city' || this.trackId === 'cat-kingdom'
    const isNight = this.trackId === 'cat-kingdom'
    const isVolcano = this.trackId === 'volcano-rush'

    const innerVerge = new THREE.Color(
      this.trackId === 'pet-city' ? '#7a8086'
        : isNight ? '#3a4252'
          : isVolcano ? '#46312f'
            : this.trackId === 'dog-park' ? '#6e6a5c'
              : this.trackId === 'candy-island' ? '#4f5d3e'
                : '#4f4834',
    )
    const midVerge = innerVerge.clone().lerp(new THREE.Color(this.palette.ground), isUrban ? 0.28 : 0.62)
    const outerVerge = new THREE.Color(this.palette.ground).lerp(new THREE.Color(this.palette.groundAlt), 0.35)
    const deckColor = new THREE.Color(isVolcano ? '#2a2224' : isNight ? '#262d3d' : '#4a525c')
    const deckDark = deckColor.clone().multiplyScalar(0.68)

    const addEmbankment = (
      sp: TrackSpline,
      wallOff: number,
      flatW: number,
      slopeW: number,
      dropY: number,
      skip?: (p: THREE.Vector3) => boolean,
    ) => {
      const n = sp.samples.length
      const stride = 2
      const rows = sp.closed ? n : n - stride
      const v0 = new THREE.Vector3()
      const v1 = new THREE.Vector3()
      const v2 = new THREE.Vector3()
      const v3 = new THREE.Vector3()
      const d0 = new THREE.Vector3()
      const d1 = new THREE.Vector3()
      const d2 = new THREE.Vector3()
      const d3 = new THREE.Vector3()

      for (const side of [-1, 1]) {
        for (let i = 0; i < rows; i += stride) {
          const A = sp.samples[i]
          const B = sp.samples[Math.min(sp.closed ? (i + stride) % n : i + stride, n - 1)]
          const edgeA = A.pos.clone().addScaledVector(A.right, side * (wallOff - 0.15))
          const edgeB = B.pos.clone().addScaledVector(B.right, side * (wallOff - 0.15))
          if (skip && (skip(edgeA) || skip(edgeB))) continue

          const elevated = (A.pos.y + B.pos.y) * 0.5 > 2.2
          const lInner = side * (wallOff - 0.15)
          const lMid = side * (wallOff + flatW)
          const lOuter = side * (wallOff + flatW + (elevated ? 1.4 : slopeW))
          const yInner = isUrban ? 0.04 : -0.06
          const yMid = isUrban ? -0.04 : -0.24
          const yOuter = elevated ? -2.2 : -dropY

          v0.copy(A.pos).addScaledVector(A.right, lInner); v0.y += yInner
          v1.copy(A.pos).addScaledVector(A.right, lMid); v1.y += yMid
          v2.copy(B.pos).addScaledVector(B.right, lInner); v2.y += yInner
          v3.copy(B.pos).addScaledVector(B.right, lMid); v3.y += yMid

          const ua = A.s / 10
          const ub = B.s / 10
          if (side > 0) {
            pushTri(v0, v1, v2, innerVerge, midVerge, innerVerge, ua, ua, ub, 0, 0.4, 0)
            pushTri(v1, v3, v2, midVerge, midVerge, innerVerge, ua, ub, ub, 0.4, 0.4, 0)
          } else {
            pushTri(v0, v2, v1, innerVerge, innerVerge, midVerge, ua, ub, ua, 0, 0, 0.4)
            pushTri(v1, v2, v3, midVerge, innerVerge, midVerge, ua, ub, ub, 0.4, 0, 0.4)
          }

          // Outer skirt sloping smoothly down into the terrain (or sculpted concrete viaduct parapet on elevated bridges)
          const cOut = elevated ? deckDark : outerVerge
          const cMid2 = elevated ? deckColor : midVerge
          d0.copy(v1)
          d1.copy(A.pos).addScaledVector(A.right, lOuter); d1.y += yOuter
          d2.copy(v3)
          d3.copy(B.pos).addScaledVector(B.right, lOuter); d3.y += yOuter
          if (side > 0) {
            pushTri(d0, d1, d2, cMid2, cOut, cMid2, ua, ua, ub, 0.4, 1.0, 0.4)
            pushTri(d1, d3, d2, cOut, cOut, cMid2, ua, ub, ub, 1.0, 1.0, 0.4)
          } else {
            pushTri(d0, d2, d1, cMid2, cMid2, cOut, ua, ub, ua, 0.4, 0.4, 1.0)
            pushTri(d1, d2, d3, cOut, cMid2, cOut, ua, ub, ub, 1.0, 0.4, 1.0)
          }

          // Also add a lower ground-hugging slope skirt beneath elevated stretches so no steep cut opens up
          if (elevated) {
            const gA = d1.clone()
            const gB = d3.clone()
            const footA = A.pos.clone().addScaledVector(A.right, side * (wallOff + flatW + slopeW * 1.15))
            const footB = B.pos.clone().addScaledVector(B.right, side * (wallOff + flatW + slopeW * 1.15))
            footA.y = Math.min(A.pos.y - 4.5, -2.5)
            footB.y = Math.min(B.pos.y - 4.5, -2.5)
            if (isUrban) {
              // Urban elevated overpass: solid box-girder underside soffit
              const underA = A.pos.clone().addScaledVector(A.right, 0); underA.y -= 2.4
              const underB = B.pos.clone().addScaledVector(B.right, 0); underB.y -= 2.4
              if (side > 0) {
                pushTri(gA, underA, gB, deckDark, deckDark, deckDark, ua, ua, ub, 0, 1, 0)
                pushTri(underA, underB, gB, deckDark, deckDark, deckDark, ua, ub, ub, 1, 1, 0)
              } else {
                pushTri(gA, gB, underA, deckDark, deckDark, deckDark, ua, ub, ua, 0, 0, 1)
                pushTri(underA, gB, underB, deckDark, deckDark, deckDark, ua, ub, ub, 1, 0, 1)
              }
            } else {
              // Natural mountain/volcano circuit: tapered rock/earth retaining slope running deep into the hillside
              if (side > 0) {
                pushTri(gA, footA, gB, deckColor, outerVerge, deckColor, ua, ua, ub, 0.5, 1.6, 0.5)
                pushTri(footA, footB, gB, outerVerge, outerVerge, deckColor, ua, ub, ub, 1.6, 1.6, 0.5)
              } else {
                pushTri(gA, gB, footA, deckColor, deckColor, outerVerge, ua, ub, ua, 0.5, 0.5, 1.6)
                pushTri(footA, gB, footB, outerVerge, deckColor, outerVerge, ua, ub, ub, 1.6, 0.5, 1.6)
              }
            }
          }
        }
      }
    }

    addEmbankment(this.main, WALL, isUrban ? 4.2 : 2.8, isUrban ? 5.4 : 7.8, 3.2, p => this.insideShortFootprint(p, 2.2))
    addEmbankment(this.short, SHORT_WALL, 1.6, 4.6, 2.6, p => this.insideMainFootprint(p, 2.4))

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    const surface = roadTextures()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: surface?.color,
      normalMap: surface?.normal,
      normalScale: new THREE.Vector2(isUrban ? 0.24 : 0.36, isUrban ? 0.24 : 0.36),
      roughness: isUrban ? 0.88 : 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }))
    mesh.name = 'track-roadbed-apron'
    mesh.receiveShadow = true
    this.group.add(mesh)

    // Reinforced concrete/stone viaduct piers under elevated bridge segments (especially Moonview Highway & mountain ridges).
    const pierGeo = new THREE.CylinderGeometry(1.05, 1.35, 1, 10)
    const capGeo = new THREE.BoxGeometry(WALL * 1.9, 1.2, 2.6)
    const pierMat = new THREE.MeshStandardMaterial({
      color: isVolcano ? '#2f2527' : isNight ? '#343e52' : '#5e6670',
      roughness: 0.86,
      metalness: 0.08,
    })
    for (let s = 18; s < this.main.length - 18; s += 34) {
      const smp = this.main.at(s)
      if (smp.pos.y < 3.6) continue
      if (this.insideShortFootprint(smp.pos, 4.0)) continue
      const h = smp.pos.y + 6.0
      const yaw = Math.atan2(smp.tan.x, smp.tan.z)
      const cap = new THREE.Mesh(capGeo, pierMat)
      cap.position.set(smp.pos.x, smp.pos.y - 2.3, smp.pos.z)
      cap.rotation.y = yaw
      cap.castShadow = cap.receiveShadow = true
      this.group.add(cap)
      for (const side of [-1, 1]) {
        const px = smp.pos.x + smp.right.x * side * (HALF_WIDTH - 1.2)
        const pz = smp.pos.z + smp.right.z * side * (HALF_WIDTH - 1.2)
        const pier = new THREE.Mesh(pierGeo, pierMat)
        pier.scale.set(1, h, 1)
        pier.position.set(px, smp.pos.y - 2.2 - h * 0.5, pz)
        pier.castShadow = pier.receiveShadow = true
        this.group.add(pier)
      }
    }
  }

  private buildPads(): void {
    for (const p of this.pads) {
      const sp = p.path === 'main' ? this.main : this.short
      const geo = new THREE.BufferGeometry()
      const pos: number[] = []
      const uv: number[] = []
      const steps = 4
      for (let i = 0; i <= steps; i += 1) {
        const s = p.s - p.length / 2 + (p.length * i) / steps
        const l = sp.pointAt(s, p.lateral - p.width / 2)
        const r = sp.pointAt(s, p.lateral + p.width / 2)
        pos.push(l.x, l.y + 0.06, l.z, r.x, r.y + 0.06, r.z)
        uv.push(0, i / steps, 1, i / steps)
      }
      const idx: number[] = []
      for (let i = 0; i < steps; i += 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.chevron, toneMapped: false, transparent: true, side: THREE.DoubleSide }))
      mesh.renderOrder = 2
      this.padMeshes.push(mesh)
      this.group.add(mesh)
    }
  }

  private buildRamps(): void {
    for (const r of this.ramps) {
      const sp = this.main
      const steps = 8
      const verts: THREE.Vector3[][] = []
      for (let i = 0; i <= steps; i += 1) {
        const d = (r.length * i) / steps
        const h = r.lip * Math.pow(i / steps, 1.25)
        const row: THREE.Vector3[] = []
        for (const l of [-r.width / 2, r.width / 2]) {
          const p = sp.pointAt(r.s - r.length + d, l)
          row.push(p.clone().setY(p.y + h + 0.02), p.clone().setY(p.y - 0.3))
        }
        verts.push(row)
      }
      const pos: number[] = []
      const col: number[] = []
      const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) => {
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
        for (let k = 0; k < 3; k += 1) col.push(color.r, color.g, color.b)
      }
      const wafer = [new THREE.Color(this.palette.accent), new THREE.Color(this.palette.roadAlt)]
      const side = new THREE.Color(this.palette.wall)
      const ctop: number[] = []
      for (let i = 0; i < steps; i += 1) {
        const [la, lb, ra, rb] = [verts[i][0], verts[i][1], verts[i][2], verts[i][3]]
        const [la2, lb2, ra2, rb2] = [verts[i + 1][0], verts[i + 1][1], verts[i + 1][2], verts[i + 1][3]]
        const c = wafer[i % 2]
        tri(la, la2, ra, c)
        tri(ra, la2, ra2, c)
        tri(lb, la2, la, side)
        tri(lb, lb2, la2, side)
        tri(rb, ra, ra2, side)
        tri(rb, ra2, rb2, side)
        void ctop
      }
      const last = verts[steps]
      tri(last[0], last[1], last[2], side)
      tri(last[2], last[1], last[3], side)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.08, side: THREE.DoubleSide }))
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.group.add(mesh)
      // Collider: the top surface only (ground group).
      const cv: number[] = []
      const ci: number[] = []
      verts.forEach(row => cv.push(row[0].x, row[0].y, row[0].z, row[2].x, row[2].y, row[2].z))
      for (let i = 0; i < steps; i += 1) ci.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
      this.physics.addStaticTrimesh(new Float32Array(cv), new Uint32Array(ci), groups(COLLISION.GROUND, COLLISION.DEBRIS))
      // Chevron strip on the ramp face.
      const g2 = new THREE.BufferGeometry()
      const p2: number[] = []
      const uv: number[] = []
      for (let i = 0; i <= steps; i += 1) {
        const a = verts[i][0].clone().lerp(verts[i][2], 0.3)
        const b = verts[i][0].clone().lerp(verts[i][2], 0.7)
        p2.push(a.x, a.y + 0.03, a.z, b.x, b.y + 0.03, b.z)
        uv.push(0, i / steps, 1, i / steps)
      }
      const i2: number[] = []
      for (let i = 0; i < steps; i += 1) i2.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3))
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g2.setIndex(i2)
      const strip = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: this.chevron, toneMapped: false, transparent: true, side: THREE.DoubleSide }))
      this.padMeshes.push(strip)
      this.group.add(strip)
    }
  }

  private buildStartLine(): void {
    const pos: number[] = []
    const col: number[] = []
    const pushQuad = (s0: number, s1: number, l0: number, l1: number, color: THREE.Color, yOff = 0.03) => {
      const p00 = this.main.pointAt(s0, l0)
      const p01 = this.main.pointAt(s0, l1)
      const p10 = this.main.pointAt(s1, l0)
      const p11 = this.main.pointAt(s1, l1)
      for (const p of [p00, p01, p10, p01, p11, p10]) {
        pos.push(p.x, p.y + yOff, p.z)
        col.push(color.r, color.g, color.b)
      }
    }
    const white = new THREE.Color('#eef1f4')
    const charcoal = new THREE.Color('#14181f')
    const accent = new THREE.Color(this.palette.kerbA)
    const spanL = -HALF_WIDTH + 0.92
    const spanR = HALF_WIDTH - 0.92
    // Crisp FIA border timing strips fore and aft of the checkered band
    pushQuad(-1.42, -1.14, spanL, spanR, white, 0.025)
    pushQuad(1.14, 1.42, spanL, spanR, white, 0.025)
    pushQuad(-1.14, -1.0, spanL, spanR, accent, 0.026)
    pushQuad(1.0, 1.14, spanL, spanR, accent, 0.026)
    // High-contrast 3-row black-and-white checkered tarmac finish strip
    const cols = 18
    const rows = 3
    for (let r = 0; r < rows; r += 1) {
      const s0 = -1.0 + (2.0 * r) / rows
      const s1 = -1.0 + (2.0 * (r + 1)) / rows
      for (let c = 0; c < cols; c += 1) {
        const l0 = spanL + ((spanR - spanL) * c) / cols
        const l1 = spanL + ((spanR - spanL) * (c + 1)) / cols
        pushQuad(s0, s1, l0, l1, (r + c) % 2 === 0 ? white : charcoal, 0.028)
      }
    }
    // Painted FIA staggered starting grid boxes behind the line
    const gridPaint = new THREE.Color('#e4e7ec')
    const gridYellow = new THREE.Color('#f5c842')
    for (let i = 0; i < 8; i += 1) {
      const slot = this.gridSlot(i)
      const colSide = i % 2 === 0 ? -3.4 : 3.4
      const front = slot.s + 2.0
      const boxHalfW = 1.45
      const lineT = 0.16
      // Front stop bar + corner side ticks
      pushQuad(front - lineT, front, colSide - boxHalfW, colSide + boxHalfW, gridPaint, 0.024)
      pushQuad(front - 1.15, front - lineT, colSide - boxHalfW, colSide - boxHalfW + lineT, gridPaint, 0.024)
      pushQuad(front - 1.15, front - lineT, colSide + boxHalfW - lineT, colSide + boxHalfW, gridPaint, 0.024)
      // Yellow pole-side sighting marker
      pushQuad(front - 0.12, front + 0.06, colSide + (i % 2 === 0 ? -boxHalfW - 0.35 : boxHalfW + 0.05), colSide + (i % 2 === 0 ? -boxHalfW - 0.05 : boxHalfW + 0.35), gridYellow, 0.024)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }))
    mesh.receiveShadow = true
    this.group.add(mesh)
  }

}

function sprinkle(i: number, j: number, base: THREE.Color): THREE.Color {
  const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453
  const r = h - Math.floor(h)
  return r > 0.8 && base.getHexString() === 'ffe9c9' ? SPRINKLES[Math.floor(r * 50) % SPRINKLES.length] : base
}

/** Non-indexed flat-shaded ribbon along a spline with coloured lateral bands. */
function ribbon(
  sp: TrackSpline,
  bands: { a: number; b: number; color: (i: number, j: number) => THREE.Color; y?: number; materialIndex?: number }[],
  stride: number,
  subdiv: number,
  yOff = 0,
  skip?: (p: THREE.Vector3) => boolean,
): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const n = sp.samples.length
  const rows = sp.closed ? n : n - 1
  const pa = new THREE.Vector3()
  const geoGroupDefs: { start: number; count: number; materialIndex: number }[] = []
  bands.forEach((band, bi) => {
    const groupStart = pos.length / 3
    for (let i = 0; i < rows; i += stride) {
      const A = sp.samples[i]
      const B = sp.samples[Math.min(sp.closed ? (i + stride) % n : i + stride, n - 1)]
      if (skip && skip(A.pos) && skip(B.pos)) continue
      for (let j = 0; j < subdiv; j += 1) {
        const l0 = band.a + ((band.b - band.a) * j) / subdiv
        const l1 = band.a + ((band.b - band.a) * (j + 1)) / subdiv
        const y = yOff + (band.y ?? 0)
        const p00 = pa.copy(A.pos).addScaledVector(A.right, l0).clone()
        const p01 = A.pos.clone().addScaledVector(A.right, l1)
        const p10 = B.pos.clone().addScaledVector(B.right, l0)
        const p11 = B.pos.clone().addScaledVector(B.right, l1)
        const c = band.color(i / stride, bi * 10 + j)
        // Wound so the face normal points up.
        const verts: [THREE.Vector3, number, number][] = [
          [p00, A.s / 7, l0 / 7], [p01, A.s / 7, l1 / 7], [p10, B.s / 7, l0 / 7],
          [p01, A.s / 7, l1 / 7], [p11, B.s / 7, l1 / 7], [p10, B.s / 7, l0 / 7],
        ]
        for (const [p, u, v] of verts) {
          pos.push(p.x, p.y + y, p.z)
          col.push(c.r, c.g, c.b)
          uv.push(u, v)
        }
      }
    }
    const groupCount = pos.length / 3 - groupStart
    if (groupCount) geoGroupDefs.push({ start: groupStart, count: groupCount, materialIndex: band.materialIndex ?? 0 })
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  for (const group of geoGroupDefs) geo.addGroup(group.start, group.count, group.materialIndex)
  geo.computeVertexNormals()
  return geo
}

function rail(
  pos: number[],
  col: number[],
  pa: THREE.Vector3,
  pb: THREE.Vector3,
  ra: THREE.Vector3,
  rb: THREE.Vector3,
  side: number,
  color: THREE.Color,
  accent?: THREE.Color,
): void {
  const t = 0.36
  const hBase = 0.32
  const hMid = 0.64
  const hTop = 1.02
  const ia = pa.clone()
  const ib = pb.clone()
  const ma = pa.clone().addScaledVector(ra, side * 0.08)
  const mb = pb.clone().addScaledVector(rb, side * 0.08)
  const oa = pa.clone().addScaledVector(ra, side * t)
  const ob = pb.clone().addScaledVector(rb, side * t)
  const up = (v: THREE.Vector3, h: number) => v.clone().setY(v.y + h)
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, cc: THREE.Color) => {
    for (const p of [a, b, c, c, b, d]) {
      pos.push(p.x, p.y, p.z)
      col.push(cc.r, cc.g, cc.b)
    }
  }
  const beamLight = accent ?? color
  const beamCrease = beamLight.clone().multiplyScalar(0.68)
  const beamDark = color.clone().multiplyScalar(0.74)
  const concrete = new THREE.Color('#4a5058')
  const concreteFoot = new THREE.Color('#32373e')

  // Heavy beveled concrete Jersey barrier plinth anchored deep into the roadbed shoulder
  quad(up(ia, -0.85), up(ib, -0.85), up(ia, 0.08), up(ib, 0.08), concreteFoot)
  quad(up(ia, 0.08), up(ib, 0.08), up(ia, -0.85), up(ib, -0.85), concreteFoot)
  quad(up(ia, 0.08), up(ib, 0.08), up(ma, hBase), up(mb, hBase), concrete)
  quad(up(ma, hBase), up(mb, hBase), up(ia, 0.08), up(ib, 0.08), concrete)

  // Double-wave corrugated Armco steel guardrail beam (lower + recessed groove + upper)
  quad(up(ma, hBase), up(mb, hBase), up(ia, hBase + 0.14), up(ib, hBase + 0.14), beamLight)
  quad(up(ia, hBase + 0.14), up(ib, hBase + 0.14), up(ma, hBase), up(mb, hBase), beamLight)
  quad(up(ia, hBase + 0.14), up(ib, hBase + 0.14), up(ma, hMid), up(mb, hMid), beamCrease)
  quad(up(ma, hMid), up(mb, hMid), up(ia, hBase + 0.14), up(ib, hBase + 0.14), beamCrease)
  quad(up(ma, hMid), up(mb, hMid), up(ia, hTop - 0.12), up(ib, hTop - 0.12), beamLight)
  quad(up(ia, hTop - 0.12), up(ib, hTop - 0.12), up(ma, hMid), up(mb, hMid), beamLight)
  quad(up(ia, hTop - 0.12), up(ib, hTop - 0.12), up(ma, hTop), up(mb, hTop), beamDark)
  quad(up(ma, hTop), up(mb, hTop), up(ia, hTop - 0.12), up(ib, hTop - 0.12), beamDark)

  // Top cap & outer backing wall
  quad(up(ma, hTop), up(mb, hTop), up(oa, hTop), up(ob, hTop), beamLight)
  quad(up(oa, hTop), up(ob, hTop), up(ma, hTop), up(mb, hTop), beamLight)
  quad(up(oa, -0.85), up(ob, -0.85), up(oa, hTop), up(ob, hTop), beamDark)
  quad(up(oa, hTop), up(ob, hTop), up(oa, -0.85), up(ob, -0.85), beamDark)
}

function chevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  // Dark metallic carbon housing with bright recessed LED chevron tubes
  g.fillStyle = '#12161d'
  g.fillRect(0, 0, 256, 256)
  // Brushed metallic side rails
  const railGradL = g.createLinearGradient(0, 0, 22, 0)
  railGradL.addColorStop(0, '#475569')
  railGradL.addColorStop(1, '#1e293b')
  g.fillStyle = railGradL
  g.fillRect(0, 0, 22, 256)
  g.fillRect(234, 0, 22, 256)

  for (let k = 0; k < 2; k += 1) {
    const y = k * 128
    g.save()
    g.shadowColor = '#ff8a1f'
    g.shadowBlur = 22
    const grad = g.createLinearGradient(0, y + 20, 0, y + 114)
    grad.addColorStop(0, '#fff7cc')
    grad.addColorStop(0.5, '#ffb703')
    grad.addColorStop(1, '#fb5607')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(32, y + 90)
    g.lineTo(128, y + 26)
    g.lineTo(224, y + 90)
    g.lineTo(224, y + 116)
    g.lineTo(128, y + 54)
    g.lineTo(32, y + 116)
    g.closePath()
    g.fill()
    g.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
