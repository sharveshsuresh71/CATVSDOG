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

function roadTextures(): typeof asphaltTextures {
  if (asphaltTextures || typeof document === 'undefined') return asphaltTextures
  const canvas = document.createElement('canvas')
  const size = 512
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#f6f5f1'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 12000; i += 1) {
    const shade = 105 + Math.random() * 130
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.025 + Math.random() * 0.09})`
    const grain = 0.35 + Math.random() * 1.2
    ctx.fillRect(Math.random() * size, Math.random() * size, grain, grain)
  }
  const height = new Uint8Array(size * size)
  for (let i = 0; i < height.length; i += 1) height[i] = 96 + Math.floor(Math.random() * 64)
  const normal = new Uint8Array(size * size * 4)
  const roughness = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const i = y * size + x
    const left = height[y * size + ((x + size - 1) % size)]
    const right = height[y * size + ((x + 1) % size)]
    const down = height[((y + size - 1) % size) * size + x]
    const up = height[((y + 1) % size) * size + x]
    let nx = (left - right) * 0.014
    let ny = (down - up) * 0.014
    const inv = 1 / Math.hypot(nx, ny, 1)
    nx *= inv; ny *= inv
    const o = i * 4
    normal[o] = Math.round((nx * 0.5 + 0.5) * 255)
    normal[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
    normal[o + 2] = 255
    normal[o + 3] = 255
    const r = 176 + Math.floor(Math.random() * 70)
    roughness[o] = roughness[o + 1] = roughness[o + 2] = r
    roughness[o + 3] = 255
  }
  const color = new THREE.CanvasTexture(canvas)
  color.wrapS = color.wrapT = THREE.RepeatWrapping
  color.colorSpace = THREE.SRGBColorSpace
  color.anisotropy = 8
  const normalMap = new THREE.DataTexture(normal, size, size, THREE.RGBAFormat)
  const roughnessMap = new THREE.DataTexture(roughness, size, size, THREE.RGBAFormat)
  for (const map of [normalMap, roughnessMap]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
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
    // Keep surface breakup at aggregate scale; high-contrast 2m tiles looked like giant slabs.
    const road2 = new THREE.Color(this.palette.road).lerp(new THREE.Color(this.palette.roadAlt), 0.14)
    const lane = new THREE.Color(this.palette.lane)
    const kerbA = new THREE.Color(this.palette.kerbA)
    const kerbB = new THREE.Color(this.palette.kerbB)
    const shoulder = new THREE.Color(this.palette.shoulder)
    const bands: { a: number; b: number; color: (i: number, j: number) => THREE.Color; y?: number; materialIndex?: number }[] = [
      { a: -hw - SHOULDER, b: -hw, color: (i, j) => sprinkle(i, j, shoulder) },
      { a: -hw, b: -hw + 0.9, color: i => (Math.floor(i / 2) % 2 ? kerbA : kerbB), y: 0.03 },
      { a: -hw + 0.9, b: -0.18, color: (i, j) => ((i * 7 + j) % 5 === 0 ? road2 : road), materialIndex: 1 },
      { a: -0.18, b: 0.18, color: i => (Math.floor(i / 3) % 2 ? lane : road) },
      { a: 0.18, b: hw - 0.9, color: (i, j) => ((i * 5 + j) % 7 === 0 ? road2 : road), materialIndex: 1 },
      { a: hw - 0.9, b: hw, color: i => (Math.floor(i / 2) % 2 ? kerbB : kerbA), y: 0.03 },
      { a: hw, b: hw + SHOULDER, color: (i, j) => sprinkle(i + 3, j, shoulder) },
    ]
    const geo = ribbon(sp, bands, 2, 2)
    const surface = roadTextures()
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshStandardMaterial({ vertexColors: true, map: surface?.color, normalMap: surface?.normal, normalScale: new THREE.Vector2(0.07, 0.07), roughnessMap: surface?.roughness, roughness: 0.88, metalness: 0.02 }),
      new THREE.MeshStandardMaterial({ map: surface?.color, normalMap: surface?.normal, normalScale: new THREE.Vector2(0.07, 0.07), roughnessMap: surface?.roughness, roughness: 0.88, metalness: 0.02 }),
    ])
    mesh.name = 'continuous-race-road'
    mesh.userData.trackRoadSurface = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.addGroundCollider(sp, WALL + 3)
  }

  private buildShortcut(): void {
    const sp = this.short
    const L = sp.length
    const hw = SHORT_HALF
    const kerbA = new THREE.Color(this.palette.kerbA)
    const kerbB = new THREE.Color(this.palette.kerbB)
    const shortBase = new THREE.Color(this.trackId === 'candy-island' ? '#c98652' : this.palette.roadAlt)
    const fluff = new THREE.Color('#ffc9ea')
    const fluffAlt = new THREE.Color('#ffe0f3')
    const fluffAt = (i: number) => {
      const f = (i * 2) / L
      return f > this.fluff.from && f < this.fluff.to
    }
    const bands: { a: number; b: number; color: (i: number, j: number) => THREE.Color; y?: number; materialIndex?: number }[] = [
      { a: -hw - 0.7, b: -hw, color: (i: number) => (Math.floor(i / 2) % 2 ? kerbA : kerbB), y: 0.03 },
      { a: -hw, b: 0, color: (i: number, j: number) => (fluffAt(i) ? (j % 2 ? fluff : fluffAlt) : shortBase), materialIndex: 1 },
      { a: 0, b: hw, color: (i: number, j: number) => (fluffAt(i) ? (j % 2 ? fluffAlt : fluff) : shortBase), materialIndex: 1 },
      { a: hw, b: hw + 0.7, color: (i: number) => (Math.floor(i / 2) % 2 ? kerbB : kerbA), y: 0.03 },
    ]
    const geo = ribbon(sp, bands, 2, 2, -0.03, (p: THREE.Vector3) => this.insideMainFootprint(p, -0.4))
    const surface = roadTextures()
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshStandardMaterial({ vertexColors: true, map: surface?.color, normalMap: surface?.normal, normalScale: new THREE.Vector2(0.06, 0.06), roughnessMap: surface?.roughness, roughness: 0.94 }),
      new THREE.MeshStandardMaterial({ map: surface?.color, normalMap: surface?.normal, normalScale: new THREE.Vector2(0.06, 0.06), roughnessMap: surface?.roughness, roughness: 0.94 }),
    ])
    mesh.name = 'continuous-shortcut-road'
    mesh.userData.trackRoadSurface = true
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.addGroundCollider(sp, SHORT_WALL + 2.5, -0.02)

    if (this.trackId !== 'candy-island') return
    // Cotton-candy puffs along the fluff patch (visual only).
    const puffGeo = new THREE.IcosahedronGeometry(0.6, 0)
    const puffs = new THREE.InstancedMesh(puffGeo, new THREE.MeshStandardMaterial({ color: '#ffd3ee', flatShading: true, roughness: 1 }), 80)
    const m = new THREE.Matrix4()
    let n = 0
    for (let s = L * this.fluff.from; s < L * this.fluff.to && n < 80; s += 1.3) {
      for (const side of [-1, 1]) {
        const p = sp.pointAt(s, side * (hw - 0.4 + Math.sin(s * 3.1) * 0.3))
        const k = 0.6 + ((s * 13.7) % 1) * 0.6
        m.compose(p.setY(p.y + 0.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(s, s * 2, 0)), new THREE.Vector3(k * 1.3, k * 0.7, k))
        if (n < 80) puffs.setMatrixAt(n++, m)
      }
    }
    puffs.count = n
    puffs.receiveShadow = true
    this.group.add(puffs)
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
          // Visual candy-cane rail.
          const col = this.trackId === 'pet-city' || this.trackId === 'dog-park'
            ? new THREE.Color(k % 2 ? '#9ba4a6' : '#70797d')
            : new THREE.Color(k % 2 ? this.palette.kerbA : this.palette.kerbB)
          rail(positions, colors, pa, pb, a.right, b.right, side, col)
        }
      }
    }
    addWall(this.main, WALL, p => this.insideShortFootprint(p, 1.2))
    addWall(this.short, SHORT_WALL, p => this.insideMainFootprint(p, 1.6))
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55 }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.group.add(mesh)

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
      const wafer = this.trackId === 'candy-island'
        ? [new THREE.Color('#f2c27b'), new THREE.Color('#d99a52')]
        : [new THREE.Color(this.palette.accent), new THREE.Color(this.palette.roadAlt)]
      const side = new THREE.Color(this.trackId === 'candy-island' ? '#c07a3c' : this.palette.wall)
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
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide }))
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
    const cells = 16
    const a = new THREE.Color('#ffffff')
    const b = new THREE.Color(this.palette.accent)
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        const l0 = -HALF_WIDTH + (2 * HALF_WIDTH * c) / cells
        const l1 = -HALF_WIDTH + (2 * HALF_WIDTH * (c + 1)) / cells
        const s0 = -1 + r
        const s1 = s0 + 1
        const p00 = this.main.pointAt(s0, l0)
        const p01 = this.main.pointAt(s0, l1)
        const p10 = this.main.pointAt(s1, l0)
        const p11 = this.main.pointAt(s1, l1)
        const color = (r + c) % 2 ? a : b
        for (const p of [p00, p01, p10, p01, p11, p10]) {
          pos.push(p.x, p.y + 0.05, p.z)
          col.push(color.r, color.g, color.b)
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }))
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

function rail(pos: number[], col: number[], pa: THREE.Vector3, pb: THREE.Vector3, ra: THREE.Vector3, rb: THREE.Vector3, side: number, color: THREE.Color): void {
  const t = 0.34
  const h0 = 0.25
  const h1 = 0.95
  const ia = pa.clone()
  const ib = pb.clone()
  const oa = pa.clone().addScaledVector(ra, side * t)
  const ob = pb.clone().addScaledVector(rb, side * t)
  const up = (v: THREE.Vector3, h: number) => v.clone().setY(v.y + h)
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, cc: THREE.Color) => {
    for (const p of [a, b, c, c, b, d]) {
      pos.push(p.x, p.y, p.z)
      col.push(cc.r, cc.g, cc.b)
    }
  }
  const dark = color.clone().multiplyScalar(0.8)
  // Inner face, top, outer face (both windings so either side is lit).
  quad(up(ia, h0), up(ib, h0), up(ia, h1), up(ib, h1), color)
  quad(up(ia, h1), up(ib, h1), up(ia, h0), up(ib, h0), color)
  quad(up(ia, h1), up(ib, h1), up(oa, h1), up(ob, h1), color)
  quad(up(oa, h1), up(ob, h1), up(ia, h1), up(ib, h1), color)
  quad(up(oa, 0), up(ob, 0), up(oa, h1), up(ob, h1), dark)
  quad(up(oa, h1), up(ob, h1), up(oa, 0), up(ob, 0), dark)
  // Low base plinth.
  quad(up(ia, -0.3), up(ib, -0.3), up(ia, h0), up(ib, h0), new THREE.Color('#f7e3ef'))
  quad(up(ia, h0), up(ib, h0), up(ia, -0.3), up(ib, -0.3), new THREE.Color('#f7e3ef'))
}

function chevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#ff9a2e'
  g.fillRect(0, 0, 64, 128)
  const grad = g.createLinearGradient(0, 0, 64, 0)
  grad.addColorStop(0, '#ff6a3d')
  grad.addColorStop(0.5, '#ffd84d')
  grad.addColorStop(1, '#ff6a3d')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 128)
  g.fillStyle = '#fff8e0'
  for (let k = 0; k < 2; k += 1) {
    const y = k * 64
    g.beginPath()
    g.moveTo(6, y + 44)
    g.lineTo(32, y + 16)
    g.lineTo(58, y + 44)
    g.lineTo(58, y + 58)
    g.lineTo(32, y + 30)
    g.lineTo(6, y + 58)
    g.closePath()
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
