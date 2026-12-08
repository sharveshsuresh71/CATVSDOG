import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** Non-indexed copy for per-face shading/colors (skips geometries that are already flat). */
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g)
import { TOON } from './kartModel'
import { KitInstances, prepareKit, WIND_TIME, type PreparedKit } from './kit'
import { SHORT_WALL, WALL, type Track, type TrackId } from './track'

/**
 * Sugarloop Valley scenery: gradient sky, warm key light that follows the camera, a flat-shaded
 * terrain that is flattened around the circuit, soda lakes, instanced candy vegetation, distant
 * cupcake mountains, a frosted donut arch landmark, the start gantry and bouncing spectators.
 * Everything is procedural; one seeded RNG keeps the layout identical between sessions.
 */
export type Scenery = {
  sun: THREE.DirectionalLight
  startLights: THREE.Mesh[]
  update(time: number, dt: number, focus: THREE.Vector3): void
  setShadowMap(size: number): void
}

const environmentMaps = new Map<string, THREE.CanvasTexture>()
const uploadedEnvironments = new Map<TrackId, THREE.Object3D>()
const ROAD_ASSET_LABEL = /(^|[^a-z])(road|asphalt|pavement|sandtracks|raceway|racetrack|highway|tarmac|circuit|roadway|street)([^a-z]|$)/

function isRoadAsset(track: Track, object: THREE.Object3D, label: string): boolean {
  return ROAD_ASSET_LABEL.test(label) || (track.trackId === 'dog-park' && /_337_|_400_/.test(object.name))
}

export function setTrackEnvironment(trackId: TrackId, model?: THREE.Object3D): void {
  if (model) uploadedEnvironments.set(trackId, model)
  else uploadedEnvironments.delete(trackId)
}

function addUploadedEnvironment(scene: THREE.Scene, track: Track): boolean {
  const source = uploadedEnvironments.get(track.trackId)
  if (!source) return false
  const model = source.clone(true)
  model.updateMatrixWorld(true)
  const roadBounds = new THREE.Box3()
  let sourceRoadTexture: THREE.Texture | undefined
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const label = (object.name + ' ' + materials.map(material => material.name).join(' ')).toLowerCase()
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    const worldBounds = object.geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    const roadMesh = isRoadAsset(track, object, label)
    if (roadMesh && worldBounds) roadBounds.union(worldBounds)
    if (roadMesh && !sourceRoadTexture) {
      const mapped = materials.find(material => material instanceof THREE.MeshStandardMaterial && material.map)
      if (mapped instanceof THREE.MeshStandardMaterial) sourceRoadTexture = mapped.map ?? undefined
    }
    // Source sky and HDRI cards can render as glowing panels across the race
    // camera, so use the track's own clean horizon instead.
    if (label.includes('sky')) object.visible = false
  })
  const bounds = new THREE.Box3().setFromObject(model)
  if (bounds.isEmpty()) return false
  const anchorBounds = roadBounds.isEmpty() ? bounds : roadBounds
  const center = anchorBounds.getCenter(new THREE.Vector3())
  const size = anchorBounds.getSize(new THREE.Vector3())
  const modelSize = bounds.getSize(new THREE.Vector3())
  const routeBounds = new THREE.Box3()
  for (const sample of track.main.samples) routeBounds.expandByPoint(sample.pos)
  const routeCenter = routeBounds.getCenter(new THREE.Vector3())
  const routeSize = routeBounds.getSize(new THREE.Vector3())
  const footprint = Math.max(routeSize.x, routeSize.z)
  // Center scenic detail on the supplied road bounds, then fit the new course to that area.
  const scale = footprint * 0.96 / Math.max(size.x, size.z, 1)
  const yScale = Math.min(scale, Math.max(30, footprint * 0.3) / Math.max(modelSize.y, 1))
  model.scale.set(scale, yScale, scale)
  model.position.set(
    routeCenter.x - center.x * scale,
    routeBounds.min.y - center.y * yScale,
    routeCenter.z - center.z * scale,
  )
  model.updateMatrixWorld(true)
  // Use the supplied map's road texture on the continuous gameplay road while
  // retaining the game's clean lane markings and shoulder materials.
  if (sourceRoadTexture) {
    track.group.traverse(object => {
      if (!(object instanceof THREE.Mesh) || !object.userData.trackRoadSurface) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      const asphalt = materials[1]
      if (!(asphalt instanceof THREE.MeshStandardMaterial)) return
      asphalt.map = sourceRoadTexture!.clone()
      asphalt.map.wrapS = asphalt.map.wrapT = THREE.RepeatWrapping
      asphalt.map.colorSpace = THREE.SRGBColorSpace
      asphalt.map.needsUpdate = true
      asphalt.color.set('#ffffff')
      asphalt.needsUpdate = true
    })
  }
  // Keep the supplied backdrop art, but stage it beyond the course edge so a
  // flat background card never lies across the playable surface.
  const inverse = new THREE.Matrix4()
  const inverseBasis = new THREE.Matrix3()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return
    const label = (object.name + ' ' + (Array.isArray(object.material) ? object.material : [object.material]).map(material => material.name).join(' ')).toLowerCase()
    if (!label.includes('background')) return
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    const bounds = object.geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    if (!bounds || bounds.min.x >= routeBounds.max.x + 14) return
    const delta = new THREE.Vector3(routeBounds.max.x + 14 - bounds.min.x, 0, 0)
    if (object.parent) {
      inverse.copy(object.parent.matrixWorld).invert()
      inverseBasis.setFromMatrix4(inverse)
      object.position.add(delta.applyMatrix3(inverseBasis))
    } else object.position.add(delta)
    object.updateMatrix()
    object.updateMatrixWorld(true)
  })
  // Some supplied maps contain road pieces and props that cross the game's
  // playable ribbon once their scene is fitted to the course. Keep compact
  // meshes beside the lane while preserving their source geometry and textures.
  const routes = [
    { samples: track.main.samples, clearance: WALL + 1.2 },
    { samples: track.short.samples, clearance: SHORT_WALL + 1.2 },
  ]
  const worldCenter = new THREE.Vector3()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const label = (object.name + ' ' + materials.map(material => material.name).join(' ')).toLowerCase()
    // Keep one full, collision-backed road from the game. Imported roads are
    // map pieces, not the playable course, so remove them whole instead of
    // shifting fragments and leaving broken half roads beside the route.
    if (isRoadAsset(track, object, label)) {
      object.visible = false
      return
    }
    const geometry = object.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const bounds = geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    if (!bounds) return
    const size = bounds.getSize(new THREE.Vector3())
    const radius = Math.hypot(size.x, size.z) * 0.5
    // Large terrain/backdrop meshes define the supplied map and stay intact.
    if (radius > 42 || bounds.max.y < routeBounds.min.y - 1 || bounds.min.y > routeBounds.max.y + 18) return
    bounds.getCenter(worldCenter)
    let best: { distance: number; clearance: number; right: THREE.Vector3; point: THREE.Vector3 } | undefined
    for (const route of routes) {
      for (const sample of route.samples) {
        const dx = Math.max(bounds.min.x - sample.pos.x, 0, sample.pos.x - bounds.max.x)
        const dz = Math.max(bounds.min.z - sample.pos.z, 0, sample.pos.z - bounds.max.z)
        const distance = Math.hypot(dx, dz)
        if (!best || distance < best.distance) best = { distance, clearance: route.clearance, right: sample.right, point: sample.pos }
      }
    }
    if (!best || best.distance >= best.clearance) return
    const side = Math.sign((worldCenter.x - best.point.x) * best.right.x + (worldCenter.z - best.point.z) * best.right.z) || 1
    const amount = best.clearance - best.distance
    const delta = new THREE.Vector3(best.right.x * side * amount, 0, best.right.z * side * amount)
    if (object.parent) {
      inverse.copy(object.parent.matrixWorld).invert()
      inverseBasis.setFromMatrix4(inverse)
      object.position.add(delta.applyMatrix3(inverseBasis))
    } else object.position.add(delta)
    object.updateMatrix()
    object.updateMatrixWorld(true)
  })
  model.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.material = Array.isArray(object.material)
        ? object.material.map(material => material.clone())
        : object.material.clone()
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.flatShading = false
          material.roughness = Math.max(material.roughness, 0.58)
          material.metalness = Math.min(material.metalness, 0.08)
          material.needsUpdate = true
        }
      }
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  scene.add(model)
  return true
}
let cityFacadeTexture: THREE.CanvasTexture | undefined
let meadowTexture: THREE.CanvasTexture | undefined

function meadowSurface(): THREE.CanvasTexture | undefined {
  if (meadowTexture || typeof document === 'undefined') return meadowTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const image = ctx.createImageData(512, 512)
  for (let i = 0; i < image.data.length; i += 4) {
    const n = 242 + Math.random() * 13
    image.data[i] = n
    image.data[i + 1] = n
    image.data[i + 2] = n - 4
    image.data[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  for (let i = 0; i < 10500; i += 1) {
    const x = Math.random() * 512
    const y = Math.random() * 512
    const len = 1.5 + Math.random() * 7
    ctx.strokeStyle = `rgba(${38 + Math.random() * 40},${65 + Math.random() * 50},${28 + Math.random() * 26},${0.08 + Math.random() * 0.14})`
    ctx.lineWidth = 0.35 + Math.random() * 0.8
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 3, y - len * 0.5, x + (Math.random() - 0.5) * 5, y - len)
    ctx.stroke()
  }
  meadowTexture = new THREE.CanvasTexture(canvas)
  meadowTexture.wrapS = meadowTexture.wrapT = THREE.RepeatWrapping
  meadowTexture.colorSpace = THREE.SRGBColorSpace
  meadowTexture.anisotropy = 8
  return meadowTexture
}

function cityFacade(): THREE.CanvasTexture | undefined {
  if (cityFacadeTexture || typeof document === 'undefined') return cityFacadeTexture
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const grad = ctx.createLinearGradient(0, 0, 128, 0)
  grad.addColorStop(0, '#b9c5c8')
  grad.addColorStop(0.5, '#e1e4dc')
  grad.addColorStop(1, '#aebcc0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)
  for (let y = 14; y < 248; y += 30) for (let x = 10; x < 126; x += 24) {
    ctx.fillStyle = '#627d87'
    ctx.fillRect(x, y, 14, 19)
    ctx.fillStyle = 'rgba(202,235,237,0.72)'
    ctx.fillRect(x + 2, y + 2, 5, 13)
    ctx.fillStyle = 'rgba(61,81,87,0.42)'
    ctx.fillRect(x, y + 20, 14, 2)
  }
  cityFacadeTexture = new THREE.CanvasTexture(canvas)
  cityFacadeTexture.colorSpace = THREE.SRGBColorSpace
  cityFacadeTexture.anisotropy = 4
  return cityFacadeTexture
}

/** Small equirectangular sky used by PBR paint, glass and metal to catch the world colours. */
function makeEnvironmentMap(skyHex: string, groundHex: string): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined
  const key = `${skyHex}:${groundHex}`
  const cached = environmentMaps.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const sky = new THREE.Color(skyHex)
  const ground = new THREE.Color(groundHex)
  const css = (colour: THREE.Color) => `#${colour.getHexString(THREE.SRGBColorSpace)}`
  const top = sky.clone().lerp(new THREE.Color('#7793c7'), 0.38)
  const horizon = sky.clone().lerp(new THREE.Color('#ffe0be'), 0.34)
  const floor = ground.clone().lerp(new THREE.Color('#56636a'), 0.25)
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
  gradient.addColorStop(0, css(top))
  gradient.addColorStop(0.37, css(horizon.clone().lerp(top, 0.5)))
  gradient.addColorStop(0.52, css(horizon))
  gradient.addColorStop(0.68, css(ground))
  gradient.addColorStop(1, css(floor))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const sun = ctx.createRadialGradient(canvas.width * 0.72, canvas.height * 0.48, 1, canvas.width * 0.72, canvas.height * 0.48, 64)
  sun.addColorStop(0, 'rgba(255,248,222,0.9)')
  sun.addColorStop(0.12, 'rgba(255,224,190,0.42)')
  sun.addColorStop(1, 'rgba(255,224,190,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 4
  environmentMaps.set(key, texture)
  return texture
}

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(x: number, z: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash2(xi, zi)
  const b = hash2(xi + 1, zi)
  const c = hash2(xi, zi + 1)
  const d = hash2(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15
}

const LAKES = [
  { x: -112, z: -108, r: 21 },
  { x: 47, z: -64, r: 10 },
  { x: 60, z: 40, r: 26 },
]

/** Spatial hash of centre-line samples for fast "distance to the road" queries. */
class RoadField {
  private cells = new Map<string, { x: number; z: number; y: number; w: number }[]>()
  constructor(track: Track, private readonly size = 12) {
    for (const [sp, w] of [[track.main, WALL], [track.short, SHORT_WALL]] as const) {
      for (let i = 0; i < sp.samples.length; i += 2) {
        const p = sp.samples[i].pos
        const k = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`
        let list = this.cells.get(k)
        if (!list) this.cells.set(k, (list = []))
        list.push({ x: p.x, z: p.z, y: p.y, w })
      }
    }
  }
  /** Distance beyond the wall line (negative = inside the road) and the road height there. */
  query(x: number, z: number, reach = 3): { d: number; y: number } {
    const cx = Math.floor(x / this.size)
    const cz = Math.floor(z / this.size)
    let best = Infinity
    let y = 0
    for (let i = -reach; i <= reach; i += 1)
      for (let j = -reach; j <= reach; j += 1) {
        const list = this.cells.get(`${cx + i},${cz + j}`)
        if (!list) continue
        for (const p of list) {
          const d = Math.hypot(p.x - x, p.z - z) - p.w
          if (d < best) {
            best = d
            y = p.y
          }
        }
      }
    return { d: best, y }
  }
}

export function buildScenery(scene: THREE.Scene, track: Track, shadowSize: number): Scenery {
  const rand = rng(track.trackId === 'candy-island' ? 20260926 : 20260926 + track.trackId.length * 733)
  const field = new RoadField(track)
  const skyTint = new THREE.Color(track.palette.sky)
  const skyTop = skyTint.clone().lerp(new THREE.Color('#4678be'), 0.55)
  const skyMid = skyTint.clone().lerp(new THREE.Color('#a7d4e7'), 0.46)
  const skyHorizon = skyTint.clone().lerp(new THREE.Color('#ffe0ae'), 0.4)
  const sunTint = new THREE.Color(track.palette.accent).lerp(new THREE.Color('#fff0cb'), 0.72)
  const hasUploadedEnvironment = addUploadedEnvironment(scene, track)

  // â”€â”€ sky & fog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  scene.fog = new THREE.Fog(track.palette.sky, hasUploadedEnvironment ? 300 : 120, hasUploadedEnvironment ? 1400 : 520)
  scene.background = new THREE.Color(track.palette.sky)
  const reflections = makeEnvironmentMap(track.palette.sky, track.palette.ground)
  if (reflections) {
    scene.environment = reflections
    scene.environmentIntensity = 0.55
  }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSun: { value: new THREE.Vector3(0.45, 0.35, -0.8).normalize() },
        uTop: { value: skyTop },
        uMid: { value: skyMid },
        uHorizon: { value: skyHorizon },
        uSunColor: { value: sunTint },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 uSun; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSunColor;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
          col = mix(col, uTop, smoothstep(0.25, 0.9, h));
          float s = max(dot(normalize(vDir), uSun), 0.0);
          col += uSunColor * (pow(s, 96.0) * 0.48 + pow(s, 8.0) * 0.06);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)

  // â”€â”€ lights â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  scene.add(new THREE.HemisphereLight('#dbe7ef', '#625b4d', 0.72))
  scene.add(new THREE.AmbientLight('#e6e8e5', 0.2))
  const sun = new THREE.DirectionalLight('#fff4e4', 2.5)
  sun.castShadow = true
  const sc = sun.shadow.camera
  sc.left = sc.bottom = -48
  sc.right = sc.top = 48
  sc.near = 10
  sc.far = 220
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  sun.shadow.radius = 4
  sun.shadow.blurSamples = 6
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  scene.add(sun, sun.target)
  const sunDir = new THREE.Vector3(0.45, 0.8, -0.55).normalize()
  const rim = new THREE.DirectionalLight('#c4d0da', 0.28)
  rim.position.set(-0.6, 0.4, 0.8)
  scene.add(rim)

  // â”€â”€ terrain â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const X0 = -380
  const X1 = 360
  const Z0 = -410
  const Z1 = 210
  const cell = 3.0
  const nx = Math.ceil((X1 - X0) / cell)
  const nz = Math.ceil((Z1 - Z0) / cell)
  const heights = new Float32Array((nx + 1) * (nz + 1))
  const heightAt = (x: number, z: number) => {
    let h = fbm(x * 0.012, z * 0.012) * 16 - 4 + fbm(x * 0.05 + 7, z * 0.05) * 2.5
    // Rise toward the valley rim so the circuit sits in a bowl.
    const cx = x + 30
    const cz = z + 80
    const rad = Math.hypot(cx * 0.85, cz)
    h += THREE.MathUtils.smoothstep(rad, 150, 260) * 26
    for (const l of LAKES) {
      const d = Math.hypot(x - l.x, z - l.z)
      h = Math.min(h, THREE.MathUtils.lerp(-3.2, h, THREE.MathUtils.smoothstep(d, l.r * 0.55, l.r * 1.45)))
    }
    const road = field.query(x, z)
    if (road.d < 40) {
      const k = THREE.MathUtils.smoothstep(road.d, 0.5, 14)
      h = THREE.MathUtils.lerp(road.y - 0.45, Math.max(h, road.y - 6), k)
      if (road.d > 0.5) h = Math.max(h, road.y - 0.45 - road.d * 0.6)
    }
    return h
  }
  for (let j = 0; j <= nz; j += 1) for (let i = 0; i <= nx; i += 1) heights[j * (nx + 1) + i] = heightAt(X0 + i * cell, Z0 + j * cell)
  const tpos: number[] = []
  const tcol: number[] = []
  const grassA = new THREE.Color(track.palette.ground)
  const grassB = new THREE.Color(track.palette.groundAlt)
  const isCandy = track.trackId === 'candy-island'
  const pinkish = new THREE.Color(isCandy ? '#ff9fc8' : track.palette.accent)
  const sand = new THREE.Color(isCandy ? '#ffe2ae' : track.palette.shoulder)
  const frost = new THREE.Color(isCandy ? '#fff4fb' : track.palette.groundAlt)
  const lilac = new THREE.Color(isCandy ? '#b196ff' : track.palette.wall)
  const tmpC = new THREE.Color()
  const pushTri = (ax: number, az: number, bx: number, bz: number, cx2: number, cz2: number, ha: number, hb: number, hc: number) => {
    tpos.push(ax, ha, az, bx, hb, bz, cx2, hc, cz2)
    const mx = (ax + bx + cx2) / 3
    const mz = (az + bz + cz2) / 3
    const mh = (ha + hb + hc) / 3
    const n = fbm(mx * 0.03, mz * 0.03)
    tmpC.copy(grassA).lerp(grassB, THREE.MathUtils.clamp(n * 1.6 - 0.3, 0, 1))
    if (n > 0.74) tmpC.lerp(pinkish, 0.55)
    if (n < 0.25) tmpC.lerp(lilac, 0.35)
    if (mh < -1.2) tmpC.copy(sand)
    if (mh > 16) tmpC.lerp(frost, THREE.MathUtils.clamp((mh - 16) / 6, 0, 1))
    const jitter = 0.94 + hash2(mx, mz) * 0.1
    tmpC.multiplyScalar(jitter)
    for (let k = 0; k < 3; k += 1) tcol.push(tmpC.r, tmpC.g, tmpC.b)
  }
  for (let j = 0; j < nz; j += 1)
    for (let i = 0; i < nx; i += 1) {
      const x0 = X0 + i * cell
      const z0 = Z0 + j * cell
      const h00 = heights[j * (nx + 1) + i]
      const h10 = heights[j * (nx + 1) + i + 1]
      const h01 = heights[(j + 1) * (nx + 1) + i]
      const h11 = heights[(j + 1) * (nx + 1) + i + 1]
      if ((i + j) % 2 === 0) {
        pushTri(x0, z0, x0, z0 + cell, x0 + cell, z0, h00, h01, h10)
        pushTri(x0 + cell, z0, x0, z0 + cell, x0 + cell, z0 + cell, h10, h01, h11)
      } else {
        pushTri(x0, z0, x0, z0 + cell, x0 + cell, z0 + cell, h00, h01, h11)
        pushTri(x0, z0, x0 + cell, z0 + cell, x0 + cell, z0, h00, h11, h10)
      }
    }
  const rawTerrain = new THREE.BufferGeometry()
  rawTerrain.setAttribute('position', new THREE.Float32BufferAttribute(tpos, 3))
  const tgeo = mergeVertices(rawTerrain, 0.001)
  rawTerrain.dispose()
  const colourSums = new Map<string, [number, number, number, number]>()
  const vertexKey = (x: number, y: number, z: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
  for (let i = 0; i < tpos.length; i += 3) {
    const key = vertexKey(tpos[i], tpos[i + 1], tpos[i + 2])
    const sum = colourSums.get(key) ?? [0, 0, 0, 0]
    sum[0] += tcol[i]; sum[1] += tcol[i + 1]; sum[2] += tcol[i + 2]; sum[3] += 1
    colourSums.set(key, sum)
  }
  const smoothPos = tgeo.getAttribute('position')
  const smoothColours = new Float32Array(smoothPos.count * 3)
  for (let i = 0; i < smoothPos.count; i += 1) {
    const sum = colourSums.get(vertexKey(smoothPos.getX(i), smoothPos.getY(i), smoothPos.getZ(i)))!
    smoothColours[i * 3] = sum[0] / sum[3]
    smoothColours[i * 3 + 1] = sum[1] / sum[3]
    smoothColours[i * 3 + 2] = sum[2] / sum[3]
  }
  tgeo.setAttribute('color', new THREE.BufferAttribute(smoothColours, 3))
  const terrainUv = new Float32Array(smoothPos.count * 2)
  for (let i = 0; i < smoothPos.count; i += 1) {
    terrainUv[i * 2] = smoothPos.getX(i) / 22
    terrainUv[i * 2 + 1] = smoothPos.getZ(i) / 22
  }
  tgeo.setAttribute('uv', new THREE.BufferAttribute(terrainUv, 2))
  tgeo.computeVertexNormals()
  const terrain = new THREE.Mesh(tgeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: meadowSurface(), roughness: 0.96, metalness: 0.0 }))
  terrain.receiveShadow = true
  if (!hasUploadedEnvironment) scene.add(terrain)
  const underTexture = meadowSurface()
  if (underTexture) underTexture.repeat.set(36, 36)
  const under = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: isCandy ? '#f7c9dc' : track.palette.ground, map: underTexture, roughness: 1, metalness: 0 }))
  under.rotation.x = -Math.PI / 2
  under.position.y = -0.7
  under.receiveShadow = true
  under.renderOrder = -5
  // Uploaded maps already include their own terrain and road surfaces. Do not
  // place a procedural filler plane over those authored textures.
  // Far ring below the rim hides the terrain edge in the fog.
  const ring = new THREE.Mesh(new THREE.RingGeometry(420, 1400, 48), new THREE.MeshBasicMaterial({ color: isCandy ? '#f0bdd6' : track.palette.groundAlt }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(-30, 18, -80)
  if (!hasUploadedEnvironment) scene.add(ring)

  // â”€â”€ soda lakes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const waterMat = new THREE.MeshStandardMaterial({ color: track.palette.water, emissive: isCandy ? '#4fb7e6' : track.palette.water, emissiveIntensity: isCandy ? 0.25 : 0.18, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88, flatShading: true })
  const waters: THREE.Mesh[] = []
  for (const l of LAKES) {
    const g = new THREE.CircleGeometry(l.r * 1.25, 28, 0, Math.PI * 2)
    const w = new THREE.Mesh(g, waterMat)
    w.rotation.x = -Math.PI / 2
    w.position.set(l.x, -1.05, l.z)
    w.receiveShadow = true
    if (!hasUploadedEnvironment) scene.add(w)
    waters.push(w)
  }

  const pastel = ['#ff6fa8', '#ffb347', '#7fd9ff', '#b58cff', '#ffe066', '#6ff0b0', '#ff8a7a'].map(c => new THREE.Color(c))
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const v = new THREE.Vector3()
  const sv = new THREE.Vector3()
  const clouds = new THREE.Group()

  if (!hasUploadedEnvironment && track.trackId === 'candy-island') {
  // â”€â”€ instanced candy flora â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const place = (count: number, minRoad: number, maxRoad: number, fn: (x: number, z: number, y: number, i: number) => void) => {
    let n = 0
    let tries = 0
    while (n < count && tries < count * 40) {
      tries += 1
      const x = X0 + 20 + rand() * (X1 - X0 - 40)
      const z = Z0 + 20 + rand() * (Z1 - Z0 - 40)
      const road = field.query(x, z, 4)
      if (road.d < minRoad || road.d > maxRoad) continue
      if (LAKES.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.2)) continue
      fn(x, z, heightAt(x, z), n)
      n += 1
    }
    return n
  }
  // Lollipop trees.
  const LOLLI = 90
  const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 1, 6), new THREE.MeshStandardMaterial({ color: '#fff5ea', flatShading: true, roughness: 0.5 }), LOLLI)
  const candy = new THREE.InstancedMesh(lollipopGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.28 }), LOLLI)
  const nLolli = place(LOLLI, 3, 90, (x, z, y, i) => {
    const h = 3.2 + rand() * 3
    const r = 1.3 + rand() * 1.1
    m4.compose(v.set(x, y + h / 2, z), q.identity(), sv.set(1, h, 1))
    sticks.setMatrixAt(i, m4)
    q.setFromEuler(new THREE.Euler(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.2))
    m4.compose(v.set(x, y + h + r * 0.7, z), q, sv.set(r, r, r))
    candy.setMatrixAt(i, m4)
    candy.setColorAt(i, pastel[i % pastel.length])
  })
  sticks.count = candy.count = nLolli
  for (const m of [sticks, candy]) {
    m.castShadow = true
    m.receiveShadow = true
    scene.add(m)
  }

  // Gumdrop bushes.
  const GUM = 220
  const gum = new THREE.InstancedMesh(gumdropGeometry(), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.3 }), GUM)
  gum.count = place(GUM, 1.2, 120, (x, z, y, i) => {
    const s = 0.8 + rand() * 1.6
    m4.compose(v.set(x, y - 0.1, z), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), sv.set(s, s * (0.8 + rand() * 0.4), s))
    gum.setMatrixAt(i, m4)
    gum.setColorAt(i, pastel[Math.floor(rand() * pastel.length)])
  })
  gum.castShadow = true
  gum.receiveShadow = true
  scene.add(gum)

  // Candy canes.
  const CANE = 28
  const cane = new THREE.InstancedMesh(caneGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.35 }), CANE)
  cane.count = place(CANE, 4, 70, (x, z, y, i) => {
    const s = 1.4 + rand() * 1.4
    m4.compose(v.set(x, y - 0.3, z), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), sv.set(s, s, s))
    cane.setMatrixAt(i, m4)
  })
  cane.castShadow = true
  scene.add(cane)

  // Marshmallow rocks.
  const MALLOW = 60
  const mallow = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1.1, 9), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), MALLOW)
  const mallowCols = ['#fff6f2', '#ffd9ea', '#ffe9c7', '#e6dcff'].map(c => new THREE.Color(c))
  mallow.count = place(MALLOW, 1.5, 60, (x, z, y, i) => {
    const s = 0.7 + rand() * 1.2
    m4.compose(v.set(x, y + 0.35 * s, z), q.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.4, rand() * 6, (rand() - 0.5) * 0.4)), sv.set(s, s, s))
    mallow.setMatrixAt(i, m4)
    mallow.setColorAt(i, mallowCols[i % mallowCols.length])
  })
  mallow.castShadow = true
  mallow.receiveShadow = true
  scene.add(mallow)

  // Distant cupcake mountains.
  const cupcakes = new THREE.Group()
  const cupCols = ['#ff9ec7', '#b6a1ff', '#9ee7ff', '#ffd27a', '#ffb3a1']
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * Math.PI * 2 + 0.3
    const R = 290 + (i % 3) * 40
    const x = -30 + Math.cos(a) * R * 1.1
    const z = -80 + Math.sin(a) * R * 0.85
    const s = 28 + (i % 4) * 9
    const cup = cupcake(cupCols[i % cupCols.length], s)
    cup.position.set(x, 8 + (i % 2) * 6, z)
    cup.rotation.y = a
    cupcakes.add(cup)
  }
  scene.add(cupcakes)

  // Cotton-candy clouds.
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#fff3fa', emissive: '#ffd9ec', emissiveIntensity: 0.35, flatShading: true, roughness: 1, fog: true })
  const puff = new THREE.IcosahedronGeometry(1, 1)
  for (let i = 0; i < 18; i += 1) {
    const c = new THREE.Group()
    const n = 4 + Math.floor(rand() * 4)
    for (let k = 0; k < n; k += 1) {
      const m = new THREE.Mesh(puff, cloudMat)
      const s = 5 + rand() * 7
      m.scale.set(s * 1.3, s * 0.8, s)
      m.position.set((k - n / 2) * 7 + rand() * 3, rand() * 3, rand() * 5)
      c.add(m)
    }
    c.position.set(-300 + rand() * 560, 70 + rand() * 50, -330 + rand() * 420)
    c.userData.speed = 1 + rand() * 2
    clouds.add(c)
  }
  scene.add(clouds)
  } else if (!hasUploadedEnvironment && track.trackId !== 'volcano-rush') {
    buildThemeProps(scene, track, rand, heightAt, field)
  }
  if (!hasUploadedEnvironment && track.trackId !== 'volcano-rush') buildNaturalDetail(scene, rand, heightAt, field, LAKES)
  if (!hasUploadedEnvironment) buildNatureKit(scene, track, rand, heightAt, field)
  const particles = buildBiomeParticles(scene, track, rand)

  // â”€â”€ landmarks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (!hasUploadedEnvironment && track.trackId === 'candy-island') {
  // Frosted donut arch over the hill crest.
  const donut = new THREE.Group()
  const R = 14
  const dough = new THREE.Mesh(new THREE.TorusGeometry(R, 2.5, 10, 36), new THREE.MeshStandardMaterial({ color: '#e9a15e', flatShading: true, roughness: 0.7 }))
  const icing = new THREE.Mesh(new THREE.TorusGeometry(R, 2.75, 10, 36, Math.PI * 1.02), new THREE.MeshStandardMaterial({ color: '#ff7eb6', flatShading: true, roughness: 0.3 }))
  icing.position.z = 0.25
  icing.rotation.z = -0.01
  donut.add(dough, icing)
  const sprGeo = new THREE.BoxGeometry(0.22, 0.22, 0.9)
  const spr = new THREE.InstancedMesh(sprGeo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.4 }), 90)
  for (let i = 0; i < 90; i += 1) {
    const a = rand() * Math.PI
    const t = (rand() - 0.5) * 2.4
    const rr = R + Math.cos(t) * 2.8
    m4.compose(v.set(Math.cos(a) * rr, Math.sin(a) * rr, 0.25 + Math.sin(t) * 2.8), q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3)), sv.set(1, 1, 1))
    spr.setMatrixAt(i, m4)
    spr.setColorAt(i, pastel[i % pastel.length])
  }
  donut.add(spr)
  donut.traverse(o => {
    o.castShadow = true
  })
  donut.position.copy(track.landmarks.arch).setY(track.landmarks.arch.y - 1.5)
  donut.rotation.y = track.landmarks.archYaw
  scene.add(donut)
  } else if (!hasUploadedEnvironment) {
    buildThemeLandmark(scene, track)
  }

  // Start gantry: two candy-cane pillars and a banner with the race lights.
  const gantry = new THREE.Group()
  const s0 = track.main.at(0)
  const pillarGeo = stripedCylinder(0.7, 9.5, 14, track.palette.accent, track.palette.kerbB)
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4 }))
    p.position.copy(s0.pos).addScaledVector(s0.right, side * (WALL + 1.1))
    p.position.y += 4.75
    p.castShadow = true
    gantry.add(p)
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), new THREE.MeshStandardMaterial({ color: '#ffe066', flatShading: true, roughness: 0.3 }))
    ball.position.copy(p.position).setY(p.position.y + 5.3)
    gantry.add(ball)
  }
  const bannerTex = bannerTexture(track.palette.accent)
  const banner = new THREE.Mesh(new THREE.BoxGeometry((WALL + 1.1) * 2, 2.6, 0.6), [
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6 }),
  ])
  banner.position.copy(s0.pos).setY(s0.pos.y + 8.3)
  banner.rotation.y = Math.atan2(s0.tan.x, s0.tan.z)
  banner.castShadow = true
  gantry.add(banner)
  const startLights: THREE.Mesh[] = []
  for (let i = 0; i < 3; i += 1) {
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: '#3a2440', toneMapped: false }))
    l.position.copy(banner.position).addScaledVector(s0.right, (i - 1) * 1.6).addScaledVector(s0.tan, -0.32)
    l.position.y -= 2.1
    l.rotation.y = banner.rotation.y + Math.PI
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), new THREE.MeshStandardMaterial({ color: '#2b1a2e' }))
    back.position.copy(l.position).addScaledVector(s0.tan, 0.02)
    back.rotation.y = l.rotation.y
    gantry.add(back, l)
    startLights.push(l)
  }
  if (!hasUploadedEnvironment) scene.add(gantry)

  // Bleachers with bouncing critter fans beside the start straight.
  const fans: { mesh: THREE.InstancedMesh; base: THREE.Matrix4[]; phase: number[] } = { mesh: new THREE.InstancedMesh(fanGeometry(), TOON, 60), base: [], phase: [] }
  const bleacher = new THREE.MeshStandardMaterial({ color: '#485158', roughness: 0.82, metalness: 0.12 })
  let fanCount = 0
  if (!hasUploadedEnvironment) for (const [sAt, side] of [[-40, 1], [-70, -1], [20, 1]] as const) {
    const smp = track.main.at(sAt)
    const yaw = Math.atan2(smp.tan.x, smp.tan.z)
    for (let row = 0; row < 3; row += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 2.2), bleacher)
      step.position.copy(smp.pos).addScaledVector(smp.right, side * (WALL + 4 + row * 2.2))
      step.position.y += 0.5 + row * 1
      step.scale.y = 1 + row
      step.position.y = smp.pos.y + (1 + row) * 0.5
      step.rotation.y = yaw
      step.castShadow = step.receiveShadow = true
      scene.add(step)
      for (let k = 0; k < 7 && fanCount < 60; k += 1) {
        const p = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 4 + row * 2.2)).addScaledVector(smp.tan, (k - 3) * 3 + (rand() - 0.5))
        p.y = smp.pos.y + (1 + row) + 0.05
        const mm = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), 0)), new THREE.Vector3(1, 1, 1))
        fans.base.push(mm)
        fans.phase.push(rand() * 10)
        fans.mesh.setMatrixAt(fanCount, mm)
        fans.mesh.setColorAt(fanCount, pastel[fanCount % pastel.length])
        fanCount += 1
      }
    }
  }
  fans.mesh.count = fanCount
  fans.mesh.castShadow = true
  if (!hasUploadedEnvironment) scene.add(fans.mesh)

  // Shortcut signpost.
  const sign = new THREE.Group()
  const sp = track.short.at(3)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 6), new THREE.MeshStandardMaterial({ color: '#fff5ea' }))
  post.position.y = 1.8
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.3, 0.2), [
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ map: arrowTexture() }),
    new THREE.MeshStandardMaterial({ color: '#ffd84d' }),
  ])
  board.position.y = 3.4
  sign.add(post, board)
  const main0 = track.main.closest(sp.pos)
  const mainS = track.main.at(main0.s)
  sign.position.copy(mainS.pos).addScaledVector(mainS.right, Math.sign(main0.lateral) * -1 * (WALL + 1.2) * -1)
  sign.position.copy(sp.pos).addScaledVector(sp.right, 0).add(new THREE.Vector3())
  sign.position.copy(track.main.pointAt(main0.s - 18, Math.sign(main0.lateral || 1) * (WALL + 1.3)))
  sign.rotation.y = track.main.yawAt(main0.s - 18) + Math.PI
  sign.traverse(o => (o.castShadow = true))
  if (!hasUploadedEnvironment) scene.add(sign)

  const setShadowMap = (size: number) => {
    sun.shadow.mapSize.set(size, size)
    sun.shadow.map?.dispose()
    sun.shadow.map = null as unknown as THREE.WebGLRenderTarget
  }

  return {
    sun,
    startLights,
    setShadowMap,
    update(time, dt, focus) {
      sun.position.copy(focus).addScaledVector(sunDir, 110)
      sun.target.position.copy(focus)
      for (const w of waters) w.position.y = -1.05 + Math.sin(time * 0.8 + w.position.x) * 0.06
      for (const c of clouds.children) {
        c.position.x += c.userData.speed * dt
        if (c.position.x > 280) c.position.x = -320
      }
      const tmp = new THREE.Matrix4()
      for (let i = 0; i < fans.base.length; i += 1) {
        const hop = Math.max(0, Math.sin(time * 7 + fans.phase[i])) * 0.35
        tmp.copy(fans.base[i])
        tmp.elements[13] += hop
        fans.mesh.setMatrixAt(i, tmp)
      }
      fans.mesh.instanceMatrix.needsUpdate = true
      WIND_TIME.value = time
      if (particles) updateParticles(particles, time, dt, focus)
      void under
    },
  }
}

// â”€â”€ Kenney nature kit (CC0) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/** Prepared nature-kit props by model name, filled once by main.ts before any track is built. */
const natureKit = new Map<string, PreparedKit>()

export function setNatureKit(models: Record<string, THREE.Object3D>): void {
  natureKit.clear()
  for (const [name, root] of Object.entries(models)) natureKit.set(name, prepareKit(root))
}

/** `size` is the prop's largest dimension in world units, as a [min, max] range. */
type NatureItem = { model: string; size: [number, number]; weight: number; shadow?: boolean; sway?: boolean }
type NatureSet = { count: number; minRoad: number; maxRoad: number; items: NatureItem[] }

/**
 * Kenney nature props per circuit. Sugarloop Valley keeps its candy flora, so it is left out.
 * Props sit beyond the barrier line so they never block the racing surface. `sway` opts a prop into
 * the wind shader (trees, bushes, grass, flowers); rocks, pebbles and paths stay planted.
 */
const NATURE_SETS: Partial<Record<TrackId, NatureSet>> = {
  'candy-island': { count: 340, minRoad: 17, maxRoad: 150, items: [
    { model: 'mega-Flower_3_Group', size: [0.9, 1.3], weight: 3, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.9, 1.3], weight: 3, sway: true },
    { model: 'mega-Flower_4_Single', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-Petal_1', size: [0.35, 0.6], weight: 2 },
    { model: 'mega-Petal_3', size: [0.35, 0.6], weight: 2 },
    { model: 'flower_redA', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'flower_yellowB', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Short', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Clover_2', size: [0.7, 1.1], weight: 2, sway: true },
    { model: 'mega-Mushroom_Common', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-Pebble_Round_1', size: [0.8, 1.2], weight: 1 },
    { model: 'mega-Pebble_Square_3', size: [0.8, 1.2], weight: 1 },
    { model: 'mega-Pebble_Square_5', size: [0.8, 1.2], weight: 1 },
    { model: 'mega-RockPath_Square_Thin', size: [1.4, 2.2], weight: 1 },
    { model: 'mega-Pebble_Round_3', size: [0.8, 1.2], weight: 1 },
  ] },
  'pet-city': { count: 520, minRoad: 17, maxRoad: 155, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Short', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Clover_2', size: [0.7, 1.1], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_4_Single', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-Petal_2', size: [0.35, 0.6], weight: 1 },
    { model: 'mega-Petal_4', size: [0.35, 0.6], weight: 1 },
    { model: 'STColumnar1', size: [5, 8], weight: 2, shadow: true, sway: true },
    { model: 'STColumnar2', size: [5, 8], weight: 2, shadow: true, sway: true },
    { model: 'plant_bushSmall', size: [1.3, 2.0], weight: 3, sway: true },
    { model: 'plant_bush', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'flower_redA', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'flower_yellowB', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'grass_leafsLarge', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-CommonTree_1', size: [6, 9], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_2', size: [6, 9], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [6, 9], weight: 1, shadow: true, sway: true },
    { model: 'mega-Bush_Common', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_2', size: [1.5, 2.5], weight: 1 },
    { model: 'mega-RockPath_Round_Wide', size: [1.8, 2.6], weight: 1 },
    { model: 'mega-Pebble_Square_2', size: [0.8, 1.2], weight: 1 },
  ] },
  'dog-park': { count: 640, minRoad: 17, maxRoad: 155, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Short', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.2, 1.8], weight: 1, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Clover_2', size: [0.7, 1.1], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_3_Single', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-Petal_1', size: [0.35, 0.6], weight: 1 },
    { model: 'mega-Petal_5', size: [0.35, 0.6], weight: 1 },
    { model: 'STOak1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STOak2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STOak3', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'tree_default', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'tree_oak', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'tree_detailed', size: [6.5, 9], weight: 2, shadow: true, sway: true },
    { model: 'tree_fat', size: [5, 7], weight: 1, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_4', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_5', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'plant_bushLarge', size: [2, 2.8], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [2, 2.8], weight: 2, sway: true },
    { model: 'flower_purpleC', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'flower_redC', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mushroom_redGroup', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-Mushroom_Common', size: [0.9, 1.3], weight: 1 },
    { model: 'stump_round', size: [1.2, 1.7], weight: 1 },
    { model: 'mega-Rock_Medium_2', size: [1.5, 2.5], weight: 1 },
    { model: 'mega-RockPath_Round_Small_1', size: [1.6, 2.4], weight: 1 },
    { model: 'mega-RockPath_Round_Small_2', size: [1.6, 2.4], weight: 1 },
    { model: 'mega-Pebble_Round_2', size: [0.8, 1.2], weight: 1 },
    { model: 'mega-Pebble_Round_4', size: [0.8, 1.2], weight: 1 },
  ] },
  'cat-kingdom': { count: 560, minRoad: 17, maxRoad: 155, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Short', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Clover_2', size: [0.7, 1.1], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Single', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-Petal_3', size: [0.35, 0.6], weight: 1 },
    { model: 'STPine1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STPine2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STPine3', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'tree_pineRoundA', size: [6, 9], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineRoundB', size: [6, 9], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineTallA', size: [8, 11], weight: 1, shadow: true, sway: true },
    { model: 'plant_bushDetailed', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'flower_purpleA', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mushroom_tanGroup', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-Pine_1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_3', size: [6.5, 9], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_4', size: [6, 8.5], weight: 1, shadow: true, sway: true },
    { model: 'mega-Pine_5', size: [6.5, 9.5], weight: 1, shadow: true, sway: true },
    { model: 'mega-Plant_1', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Plant_7', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Mushroom_Common', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-Rock_Medium_1', size: [1.8, 2.8], weight: 1 },
    { model: 'mega-RockPath_Square_Small_1', size: [1.6, 2.4], weight: 1 },
    { model: 'mega-Pebble_Round_1', size: [0.8, 1.2], weight: 1 },
    { model: 'mega-Pebble_Round_5', size: [0.8, 1.2], weight: 1 },
  ] },
  'jungle-chaos': { count: 700, minRoad: 17, maxRoad: 155, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.2, 1.8], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Clover_2', size: [0.7, 1.1], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 2, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Petal_2', size: [0.35, 0.6], weight: 1 },
    { model: 'STWillow1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STWillow2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'tree_palmDetailedTall', size: [9, 13], weight: 2, shadow: true, sway: true },
    { model: 'tree_palmTall', size: [8, 11], weight: 2, shadow: true, sway: true },
    { model: 'tree_palmBend', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'plant_flatTall', size: [1.8, 2.6], weight: 3, sway: true },
    { model: 'plant_bushLargeTriangle', size: [2, 2.8], weight: 2, sway: true },
    { model: 'hanging_moss', size: [2.2, 3.2], weight: 1, sway: true },
    { model: 'mushroom_tanGroup', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-TwistedTree_1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_3', size: [8, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_4', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'mega-TwistedTree_5', size: [7, 10], weight: 1, shadow: true, sway: true },
    { model: 'mega-Plant_1', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Plant_1_Big', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Plant_7_Big', size: [2, 2.8], weight: 2, sway: true },
    { model: 'mega-Mushroom_Laetiporus', size: [0.9, 1.3], weight: 1 },
    { model: 'mega-Rock_Medium_2', size: [1.5, 2.5], weight: 1 },
    { model: 'mega-RockPath_Round_Thin', size: [1.8, 2.6], weight: 1 },
    { model: 'mega-Pebble_Square_1', size: [0.8, 1.2], weight: 1 },
  ] },
  'volcano-rush': { count: 440, minRoad: 17, maxRoad: 155, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 1, sway: true },
    { model: 'mega-Grass_Wispy_Short', size: [0.9, 1.3], weight: 1, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'rock_largeA', size: [3, 5], weight: 2, shadow: true },
    { model: 'rock_largeB', size: [3, 5], weight: 2, shadow: true },
    { model: 'rock_largeC', size: [3, 5], weight: 2, shadow: true },
    { model: 'rock_largeD', size: [3, 5], weight: 2, shadow: true },
    { model: 'rock_tallA', size: [4, 7], weight: 2, shadow: true },
    { model: 'rock_tallB', size: [4, 7], weight: 1, shadow: true },
    { model: 'stone_tallA', size: [3, 5], weight: 1, shadow: true },
    { model: 'stone_tallB', size: [3, 5], weight: 1, shadow: true },
    { model: 'mega-DeadTree_1', size: [6, 9], weight: 2, shadow: true },
    { model: 'mega-DeadTree_2', size: [6, 9], weight: 2, shadow: true },
    { model: 'mega-DeadTree_3', size: [6, 9], weight: 2, shadow: true },
    { model: 'mega-DeadTree_4', size: [6, 9], weight: 2, shadow: true },
    { model: 'mega-DeadTree_5', size: [6, 9], weight: 1, shadow: true },
    { model: 'mega-Rock_Medium_1', size: [2.5, 4], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_2', size: [2.5, 4], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_3', size: [2.5, 4], weight: 1, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [1, 1.5], weight: 2 },
    { model: 'mega-Pebble_Round_3', size: [1, 1.5], weight: 1 },
    { model: 'mega-Pebble_Square_1', size: [1, 1.5], weight: 1 },
    { model: 'mega-Pebble_Square_4', size: [1, 1.5], weight: 1 },
    { model: 'mega-Pebble_Square_6', size: [1, 1.5], weight: 1 },
    { model: 'mega-RockPath_Square_Wide', size: [2, 3], weight: 1 },
  ] },
}

/** Scatter the circuit's nature-kit props with the same seeded RNG as the rest of the scenery. */
function buildNatureKit(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
): void {
  const set = NATURE_SETS[track.trackId]
  if (!set || natureKit.size === 0) return
  const items = set.items.filter(item => natureKit.has(item.model))
  if (!items.length) return
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  const placed = new Map<NatureItem, THREE.Matrix4[]>()
  const position = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const lean = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const matrix = new THREE.Matrix4()
  let count = 0
  let tries = 0
  while (count < set.count && tries < set.count * 40) {
    tries += 1
    const x = -325 + rand() * 620
    const z = -365 + rand() * 530
    const road = field.query(x, z, 4)
    if (road.d < set.minRoad || road.d > set.maxRoad) continue
    if (LAKES.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
    let pick = rand() * total
    let item = items[items.length - 1]
    for (const candidate of items) {
      pick -= candidate.weight
      if (pick < 0) {
        item = candidate
        break
      }
    }
    const size = THREE.MathUtils.lerp(item.size[0], item.size[1], rand())
    const s = size * (0.8 + rand() * 0.45)
    position.set(x, heightAt(x, z) - s * 0.03, z)
    quat.setFromAxisAngle(up, rand() * Math.PI * 2)
    quat.multiply(lean.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.1, 0, (rand() - 0.5) * 0.1)))
    scale.set(s, s * (0.9 + rand() * 0.2), s)
    matrix.compose(position, quat, scale)
    const list = placed.get(item) ?? []
    list.push(matrix.clone())
    placed.set(item, list)
    count += 1
  }
  for (const [item, matrices] of placed) {
    const instances = new KitInstances(scene, natureKit.get(item.model)!, matrices.length, { castShadow: item.shadow ?? false, wind: item.sway ?? false })
    matrices.forEach((m, i) => instances.set(i, m))
    for (const mesh of instances.meshes) mesh.name = item.model
    instances.commit()
  }
}

/** Extra biome-neutral terrain dressing, batched into a few draw calls. */
function buildNaturalDetail(
  scene: THREE.Scene,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
  lakes: { x: number; z: number; r: number }[],
): void {
  const rocks: PropInstance[] = []
  const grass: PropInstance[] = []
  const rockColors = ['#777b83', '#8d8175', '#6d7471', '#a49a8b'].map(c => new THREE.Color(c))
  const grassColors = ['#4b9b55', '#69ad59', '#88b85e', '#b2bd68'].map(c => new THREE.Color(c))
  let tries = 0
  while ((rocks.length < 185 || grass.length < 420) && tries < 18000) {
    tries += 1
    const x = -330 + rand() * 640
    const z = -375 + rand() * 555
    const road = field.query(x, z, 3)
    if (road.d < 17 || road.d > 145 || lakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.4)) continue
    const y = heightAt(x, z)
    if (rocks.length < 185 && rand() < 0.36) {
      const size = 0.65 + rand() * 2.1
      rocks.push({
        position: new THREE.Vector3(x, y + size * 0.28, z),
        scale: new THREE.Vector3(size * (0.8 + rand() * 0.7), size * (0.55 + rand() * 0.65), size * (0.8 + rand() * 0.7)),
        color: rockColors[Math.floor(rand() * rockColors.length)],
        yaw: rand() * Math.PI * 2,
      })
    }
    if (grass.length < 420) {
      const size = 0.45 + rand() * 0.85
      grass.push({
        position: new THREE.Vector3(x, y + size * 0.45, z),
        scale: new THREE.Vector3(size * 0.55, size, size * 0.55),
        color: grassColors[Math.floor(rand() * grassColors.length)],
        yaw: rand() * Math.PI * 2,
      })
    }
  }
  addPropBatch(scene, new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.96 }), rocks)
  addPropBatch(scene, new THREE.ConeGeometry(0.48, 1, 5), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, side: THREE.DoubleSide }), grass)
}

type PropInstance = { position: THREE.Vector3; scale: THREE.Vector3; color: THREE.Color; yaw?: number }

function addPropBatch(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, props: PropInstance[]): void {
  if (!props.length) return
  const mesh = new THREE.InstancedMesh(geometry, material, props.length)
  const matrix = new THREE.Matrix4()
  const rotation = new THREE.Quaternion()
  for (let i = 0; i < props.length; i += 1) {
    const p = props[i]
    rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw ?? 0)
    matrix.compose(p.position, rotation, p.scale)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, p.color)
  }
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
}

/** Ambient biome particles: drifting petals, pollen, leaves, spores or embers around the camera. */
type ParticleField = {
  points: THREE.Points
  positions: Float32Array
  attribute: THREE.BufferAttribute
  phase: Float32Array
  freq: Float32Array
  sway: Float32Array
  fall: Float32Array
  radius: number
  top: number
  bottom: number
}

const PARTICLE_STYLES: Record<TrackId, { colors: string[]; size: number; count: number; fall: [number, number]; sway: number; additive?: boolean }> = {
  'candy-island': { colors: ['#ffb3d9', '#ffe066', '#b6a1ff', '#9ee7ff', '#ffffff'], size: 0.5, count: 150, fall: [0.7, 1.6], sway: 1.4 },
  'pet-city': { colors: ['#fff2c4', '#d8f5ff', '#ffe3f3'], size: 0.35, count: 120, fall: [0.4, 0.9], sway: 0.9 },
  'dog-park': { colors: ['#c8e89a', '#e6f2a8', '#fff4c9', '#a8d97a'], size: 0.45, count: 150, fall: [0.5, 1.2], sway: 1.5 },
  'cat-kingdom': { colors: ['#e6f4ff', '#fff7d6', '#c9e8ff'], size: 0.4, count: 130, fall: [0.4, 1.0], sway: 1.2 },
  'jungle-chaos': { colors: ['#9fd67a', '#c8ef8e', '#e8f7b0', '#7ac46a'], size: 0.5, count: 170, fall: [0.6, 1.4], sway: 1.8 },
  'volcano-rush': { colors: ['#ffb36b', '#ff7a3d', '#ffd27a', '#9a9a9a'], size: 0.35, count: 120, fall: [-0.9, -0.4], sway: 1.0, additive: true },
}

let particleTexture: THREE.Texture | undefined
function softParticleTexture(): THREE.Texture {
  if (particleTexture) return particleTexture
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.8)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  particleTexture = texture
  return texture
}

function buildBiomeParticles(scene: THREE.Scene, track: Track, rand: () => number): ParticleField | undefined {
  const style = PARTICLE_STYLES[track.trackId]
  if (!style) return undefined
  const count = style.count
  const radius = 85
  const top = 46
  const bottom = -3
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const phase = new Float32Array(count)
  const freq = new Float32Array(count)
  const sway = new Float32Array(count)
  const fall = new Float32Array(count)
  const palette = style.colors.map(c => new THREE.Color(c))
  for (let i = 0; i < count; i += 1) {
    const j = i * 3
    positions[j] = (rand() - 0.5) * 2 * radius
    positions[j + 1] = bottom + rand() * (top - bottom)
    positions[j + 2] = (rand() - 0.5) * 2 * radius
    const c = palette[Math.floor(rand() * palette.length)]
    colors[j] = c.r
    colors[j + 1] = c.g
    colors[j + 2] = c.b
    phase[i] = rand() * Math.PI * 2
    freq[i] = 0.6 + rand() * 1.6
    sway[i] = style.sway * (0.5 + rand())
    fall[i] = THREE.MathUtils.lerp(style.fall[0], style.fall[1], rand())
  }
  const geometry = new THREE.BufferGeometry()
  const attribute = new THREE.BufferAttribute(positions, 3)
  attribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', attribute)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius + top)
  const material = new THREE.PointsMaterial({
    size: style.size,
    map: softParticleTexture(),
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    sizeAttenuation: true,
    opacity: 0.9,
    blending: style.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 3
  scene.add(points)
  return { points, positions, attribute, phase, freq, sway, fall, radius, top, bottom }
}

function updateParticles(field: ParticleField, time: number, dt: number, focus: THREE.Vector3): void {
  field.points.position.copy(focus)
  const p = field.positions
  const { radius, top, bottom } = field
  const step = Math.min(dt, 0.05)
  for (let i = 0; i < field.phase.length; i += 1) {
    const j = i * 3
    p[j + 1] -= field.fall[i] * step
    p[j] += Math.sin(time * field.freq[i] + field.phase[i]) * field.sway[i] * step
    p[j + 2] += Math.cos(time * field.freq[i] * 0.8 + field.phase[i]) * field.sway[i] * 0.6 * step
    if (p[j + 1] < bottom) {
      p[j + 1] = top
      p[j] = (Math.random() - 0.5) * 2 * radius
      p[j + 2] = (Math.random() - 0.5) * 2 * radius
    } else if (p[j + 1] > top) {
      p[j + 1] = bottom
      p[j] = (Math.random() - 0.5) * 2 * radius
      p[j + 2] = (Math.random() - 0.5) * 2 * radius
    }
    if (p[j] > radius) p[j] = -radius
    else if (p[j] < -radius) p[j] = radius
    if (p[j + 2] > radius) p[j + 2] = -radius
    else if (p[j + 2] < -radius) p[j + 2] = radius
  }
  field.attribute.needsUpdate = true
}

function buildThemeProps(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
): void {
  const groundProps = (count: number, maxRoad = 95, minRoad = 8): { x: number; z: number; y: number }[] => {
    const found: { x: number; z: number; y: number }[] = []
    let tries = 0
    while (found.length < count && tries < count * 65) {
      tries += 1
      const x = -325 + rand() * 620
      const z = -365 + rand() * 530
      const d = field.query(x, z, 4).d
      if (d < minRoad || d > maxRoad || LAKES.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
      found.push({ x, z, y: heightAt(x, z) })
    }
    return found
  }
  const accent = new THREE.Color(track.palette.accent)
  const ground = new THREE.Color(track.palette.groundAlt)
  const colors = ['#ff5f8f', '#4cb8ff', '#ffd84d', '#9b79e8', '#6ed36d', '#ff9e54'].map(c => new THREE.Color(c))

  if (track.trackId === 'pet-city' || track.trackId === 'cat-kingdom') {
    const isCat = track.trackId === 'cat-kingdom'
    const buildings: PropInstance[] = []
    const roofs: PropInstance[] = []
    // Keep the skyline safely outside the road shoulder. Earlier placements started only 8m
    // from the centreline, so city blocks spawned directly in front of the player.
    for (const p of groundProps(isCat ? 64 : 82, 150, 27)) {
      const w = 5 + rand() * 7
      const d = 5 + rand() * 8
      const h = 7 + rand() * (isCat ? 18 : 22)
      const yaw = Math.floor(rand() * 4) * Math.PI / 2
      const position = new THREE.Vector3(p.x, p.y + h / 2, p.z)
      const size = new THREE.Vector3(w, h, d)
      buildings.push({ position, scale: size, color: isCat ? colors[Math.floor(rand() * colors.length)] : ground.clone().lerp(colors[Math.floor(rand() * colors.length)], 0.65), yaw })
      if (isCat) roofs.push({ position: new THREE.Vector3(p.x, p.y + h + 1.1, p.z), scale: new THREE.Vector3(w * 0.78, 2.2, d * 0.78), color: accent, yaw: Math.floor(rand() * 4) * Math.PI / 2 })
    }
    const buildingMat = new THREE.MeshStandardMaterial({ map: isCat ? undefined : cityFacade(), roughness: 0.78, metalness: 0.04 })
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), buildingMat, buildings)
    if (isCat) addPropBatch(scene, new THREE.ConeGeometry(1, 1, 4), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.72 }), roofs)
  } else if (track.trackId === 'dog-park') {
    const trunks: PropInstance[] = []
    const crowns: PropInstance[] = []
    for (const p of groundProps(110)) {
      const h = 4 + rand() * 4
      const r = 2 + rand() * 1.5
      trunks.push({ position: new THREE.Vector3(p.x, p.y + h / 2, p.z), scale: new THREE.Vector3(0.55, h, 0.55), color: new THREE.Color('#8b5a35') })
      crowns.push({ position: new THREE.Vector3(p.x, p.y + h + r * 0.5, p.z), scale: new THREE.Vector3(r, r, r), color: new THREE.Color(rand() > 0.5 ? '#54ad52' : '#79c95b') })
    }
    addPropBatch(scene, new THREE.CylinderGeometry(0.34, 0.5, 1, 6), new THREE.MeshStandardMaterial({ flatShading: true }), trunks)
    addPropBatch(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), crowns)
  } else if (track.trackId === 'jungle-chaos') {
    const trunks: PropInstance[] = []
    const crowns: PropInstance[] = []
    for (const p of groundProps(72)) {
      const h = 7 + rand() * 7
      const r = 3 + rand() * 2
      trunks.push({ position: new THREE.Vector3(p.x, p.y + h / 2, p.z), scale: new THREE.Vector3(0.65, h, 0.65), color: new THREE.Color('#715236') })
      crowns.push({ position: new THREE.Vector3(p.x, p.y + h, p.z), scale: new THREE.Vector3(r, r * 0.75, r), color: new THREE.Color(rand() > 0.5 ? '#2d7546' : '#479253') })
    }
    addPropBatch(scene, new THREE.CylinderGeometry(0.4, 0.58, 1, 7), new THREE.MeshStandardMaterial({ flatShading: true }), trunks)
    addPropBatch(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ flatShading: true }), crowns)
  }
}

function buildThemeLandmark(scene: THREE.Scene, track: Track): void {
  const anchor = track.landmarks.arch.clone()
  const root = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: track.palette.wall, flatShading: true, roughness: 0.82 })
  const glow = new THREE.MeshStandardMaterial({ color: track.palette.accent, emissive: track.palette.accent, emissiveIntensity: 0.55, flatShading: true })
  if (track.trackId === 'pet-city') {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10, 32, 7), stone)
    tower.position.y = 16
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18, 0.6), glow)
    sign.position.set(0, 20, 3.9)
    root.add(tower, sign)
    for (let i = 0; i < 4; i += 1) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 0.5), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffe36e' : '#83ebff' }))
      window.position.set((i % 2 ? 1 : -1) * 2.2, 6 + Math.floor(i / 2) * 7, 3.8)
      root.add(window)
    }
  } else if (track.trackId === 'dog-park') {
    const bone = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 9, 8), glow)
    shaft.rotation.z = Math.PI / 2
    bone.add(shaft)
    for (const x of [-4, 4]) for (const y of [-1.2, 1.2]) {
      const end = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1), glow)
      end.position.set(x, y, 0)
      bone.add(end)
    }
    bone.position.y = 18
    root.add(bone)
  } else if (track.trackId === 'cat-kingdom') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: '#ffa64d', flatShading: true, roughness: 0.65 }))
    body.scale.set(11, 4.5, 4)
    body.position.y = 20
    const tail = new THREE.Mesh(new THREE.ConeGeometry(3.3, 6, 4), glow)
    tail.rotation.z = -Math.PI / 2
    tail.position.set(-12, 20, 0)
    const fin = new THREE.Mesh(new THREE.ConeGeometry(3, 5, 4), glow)
    fin.position.set(2, 24, 0)
    fin.rotation.z = -0.45
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: '#1f2639' }))
    eye.position.set(8.7, 21, 3.4)
    root.add(body, tail, fin, eye)
  } else if (track.trackId === 'jungle-chaos') {
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(14, 25, 7), stone)
    cliff.position.y = 12
    const fall = new THREE.Mesh(new THREE.BoxGeometry(5, 22, 1.6), new THREE.MeshStandardMaterial({ color: '#51d3d1', emissive: '#169fa6', emissiveIntensity: 0.4, transparent: true, opacity: 0.82, flatShading: true }))
    fall.position.set(0, 13, 12)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 18), new THREE.MeshStandardMaterial({ color: '#38bbc1', emissive: '#1a969f', emissiveIntensity: 0.35, transparent: true, opacity: 0.85 }))
    pool.rotation.x = -Math.PI / 2
    pool.position.set(0, 0.2, 13)
    root.add(cliff, fall, pool)
  } else if (track.trackId === 'volcano-rush') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(13, 28, 8), stone)
    cone.position.y = 14
    const crater = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 1.2, 12), glow)
    crater.position.y = 27
    const stream = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.8, 6, 20), glow)
    stream.rotation.x = Math.PI / 2
    stream.position.y = 1.2
    root.add(cone, crater, stream)
  }
  root.position.copy(anchor).addScaledVector(track.main.at(track.main.closest(anchor).s).right, track.trackId === 'jungle-chaos' ? 28 : 0)
  root.rotation.y = track.landmarks.archYaw
  root.traverse(o => { o.castShadow = true; o.receiveShadow = true })
  scene.add(root)
}

function lollipopGeometry(): THREE.BufferGeometry {
  // Flat disc with a two-tone spiral baked into vertex colours (white swirl over instance colour).
  const g = flat(new THREE.CylinderGeometry(1, 1, 0.34, 18, 1))
  g.rotateX(Math.PI / 2)
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const a = Math.atan2(cy, cx)
    const r = Math.hypot(cx, cy)
    const stripe = Math.sin(a * 2 + r * 9) > 0.2
    const c = stripe ? 1 : 0.55
    for (let k = 0; k < 3; k += 1) {
      col[(i + k) * 3] = stripe ? 1 : c
      col[(i + k) * 3 + 1] = stripe ? 1 : c
      col[(i + k) * 3 + 2] = stripe ? 1 : c
    }
  }
  // Instance colour multiplies vertex colour; white stripes stay pale, the rest takes the tint.
  for (let i = 0; i < col.length; i += 1) col[i] = col[i] > 0.9 ? 1 : 0.62
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function gumdropGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6
    pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(t * Math.PI * 0.5) * (1 - t * 0.15)), Math.sin(t * Math.PI * 0.5) * 1.15))
  }
  pts.unshift(new THREE.Vector2(0.001, 0))
  return new THREE.LatheGeometry(pts, 8)
}

function caneGeometry(): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector3>()
  path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 3.2, 0)))
  const arc = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 3.2, 0), new THREE.Vector3(0, 4.4, 0), new THREE.Vector3(1.4, 4.4, 0), new THREE.Vector3(1.4, 3.4, 0))
  path.add(arc)
  const g = flat(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 40, 0.28, 7, false))
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const red = new THREE.Color('#ff3f6e')
  const white = new THREE.Color('#fff6f8')
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    const c = Math.sin((y + x) * 4 + Math.atan2(z, x) * 1.5) > 0 ? red : white
    for (let k = 0; k < 3; k += 1) col.set([c.r, c.g, c.b], (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function stripedCylinder(r: number, h: number, bands: number, colorA = '#ff3f6e', colorB = '#fff6f8'): THREE.BufferGeometry {
  const g = flat(new THREE.CylinderGeometry(r, r, h, 10, bands * 2))
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const red = new THREE.Color(colorA)
  const white = new THREE.Color(colorB)
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    const c = Math.sin(y * 2.2 + Math.atan2(z, x)) > 0 ? red : white
    for (let k = 0; k < 3; k += 1) col.set([c.r, c.g, c.b], (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function cupcake(frosting: string, s: number): THREE.Group {
  const g = new THREE.Group()
  const liner = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.9, s * 0.7, s * 0.8, 18), new THREE.MeshStandardMaterial({ color: '#f5b7c9', flatShading: true, roughness: 0.8 }))
  liner.position.y = s * 0.4
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.95, 1), new THREE.MeshStandardMaterial({ color: frosting, flatShading: true, roughness: 0.5 }))
  top.scale.set(1, 0.62, 1)
  top.position.y = s * 0.95
  const swirl = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.55, 1), new THREE.MeshStandardMaterial({ color: frosting, flatShading: true, roughness: 0.5 }))
  swirl.scale.set(1, 0.7, 1)
  swirl.position.y = s * 1.45
  const cherry = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.2, 1), new THREE.MeshStandardMaterial({ color: '#ff3355', flatShading: true, roughness: 0.25 }))
  cherry.position.y = s * 1.9
  g.add(liner, top, swirl, cherry)
  return g
}

function fanGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const body = flat(new THREE.CapsuleGeometry(0.42, 0.5, 2, 7))
  body.translate(0, 0.72, 0)
  const earL = flat(new THREE.IcosahedronGeometry(0.17, 0))
  earL.translate(0.25, 1.38, 0)
  const earR = earL.clone()
  earR.translate(-0.5, 0, 0)
  const eyeL = flat(new THREE.IcosahedronGeometry(0.06, 0))
  eyeL.translate(0.14, 1.05, 0.38)
  const eyeR = eyeL.clone()
  eyeR.translate(-0.28, 0, 0)
  const white = (g: THREE.BufferGeometry, c: number) => {
    const n = g.getAttribute('position').count
    g.deleteAttribute('uv')
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(c), 3))
    parts.push(g)
  }
  white(body, 1)
  white(earL, 0.8)
  white(earR, 0.8)
  white(eyeL, 0.05)
  white(eyeR, 0.05)
  let merged = parts[0]
  const all = parts.map(p => p)
  const positions: number[] = []
  const colors: number[] = []
  for (const p of all) {
    positions.push(...(p.getAttribute('position').array as Float32Array))
    colors.push(...(p.getAttribute('color').array as Float32Array))
  }
  merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  merged.computeVertexNormals()
  return merged
}

function bannerTexture(accent = '#ff5f8f'): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const g = c.getContext('2d')!
  for (let i = 0; i < 32; i += 1) {
    g.fillStyle = i % 2 ? '#ffffff' : accent
    g.fillRect(i * 32, 0, 32, 16)
    g.fillStyle = i % 2 ? accent : '#ffffff'
    g.fillRect(i * 32, 112, 32, 16)
  }
  g.fillStyle = accent
  g.fillRect(0, 16, 1024, 96)
  g.font = '900 64px Sora, "Noto Sans SC", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 12
  g.strokeStyle = '#2b1a2e'
  g.lineJoin = 'round'
  g.strokeText('CAT VS DOG', 512, 66)
  g.fillStyle = '#fff4c8'
  g.fillText('CAT VS DOG', 512, 66)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function arrowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#ffd84d'
  g.fillRect(0, 0, 256, 128)
  g.strokeStyle = '#2b1a2e'
  g.lineWidth = 10
  g.strokeRect(5, 5, 246, 118)
  g.fillStyle = '#ff4f86'
  g.strokeStyle = '#2b1a2e'
  g.lineWidth = 8
  g.beginPath()
  g.moveTo(40, 50)
  g.lineTo(150, 50)
  g.lineTo(150, 22)
  g.lineTo(215, 64)
  g.lineTo(150, 106)
  g.lineTo(150, 78)
  g.lineTo(40, 78)
  g.closePath()
  g.fill()
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}





