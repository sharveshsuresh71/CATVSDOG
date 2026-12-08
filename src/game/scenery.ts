import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** Non-indexed copy for per-face shading/colors (skips geometries that are already flat). */
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g)
import { TOON } from './kartModel'
import { KitInstances, prepareKit, WIND_TIME, type PreparedKit } from './kit'
import { SHORT_WALL, WALL, type Track, type TrackId } from './track'

/**
 * Track scenery: procedural gradient/moonlit sky, camera-tracking directional light,
 * normal-mapped terrain flattened around the circuit, rippled lakes, real Nature/Racing GLB kits,
 * stepped city skylines, sculpted displaced-ridge landmarks, start gantry, and cheering fans.
 */
export type Scenery = {
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  ambient: THREE.AmbientLight
  rim: THREE.DirectionalLight
  skyMat: THREE.ShaderMaterial
  terrainMat: THREE.MeshStandardMaterial
  waters: THREE.Mesh[]
  waterMat: THREE.MeshPhysicalMaterial
  waterNormal: THREE.DataTexture
  clouds: THREE.Group
  lampBulbs: THREE.Mesh[]
  hasUploadedEnvironment: boolean
  startLights: THREE.Mesh[]
  roadFieldQuery: (x: number, z: number, reach?: number) => { d: number; y: number }
  groundHeightAt: (x: number, z: number) => number
  update(time: number, dt: number, focus: THREE.Vector3): void
  setShadowMap(size: number): void
}

const environmentMaps = new Map<string, THREE.CanvasTexture>()
const uploadedEnvironments = new Map<TrackId, THREE.Object3D>()
const ROAD_ASSET_LABEL = /(^|[^a-z])(road|asphalt|pavement|sandtracks|raceway|racetrack|highway|tarmac|circuit|roadway|street)([^a-z]|$)/

function isRoadAsset(track: Track, object: THREE.Object3D, label: string): boolean {
  return ROAD_ASSET_LABEL.test(label) || (track.trackId === 'dog-park' && /_337_|_400_|_406_/.test(object.name))
}

export function setTrackEnvironment(trackId: TrackId, model?: THREE.Object3D): void {
  if (model) uploadedEnvironments.set(trackId, model)
  else uploadedEnvironments.delete(trackId)
}

function addUploadedEnvironment(scene: THREE.Scene, track: Track, field: RoadField): boolean {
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
  // Center scenic detail on the supplied road bounds, then fit the course to that valley.
  const scale = (footprint * 0.96) / Math.max(size.x, size.z, 1)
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
    const worldBox = object.geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    if (!worldBox || worldBox.min.x >= routeBounds.max.x + 14) return
    const delta = new THREE.Vector3(routeBounds.max.x + 14 - worldBox.min.x, 0, 0)
    if (object.parent) {
      inverse.copy(object.parent.matrixWorld).invert()
      inverseBasis.setFromMatrix4(inverse)
      object.position.add(delta.applyMatrix3(inverseBasis))
    } else object.position.add(delta)
    object.updateMatrix()
    object.updateMatrixWorld(true)
  })
  // Carve smooth alpine passes into large mountain terrain meshes wherever the road passes
  // through, and keep compact meshes cleanly outside track walls without clipping into adjacent bends.
  const routes = [
    { samples: track.main.samples, clearance: WALL + 2.4 },
    { samples: track.short.samples, clearance: SHORT_WALL + 2.4 },
  ]
  const worldCenter = new THREE.Vector3()
  const vtx = new THREE.Vector3()
  const invWorld = new THREE.Matrix4()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const label = (object.name + ' ' + materials.map(material => material.name).join(' ')).toLowerCase()
    if (isRoadAsset(track, object, label)) {
      object.visible = false
      return
    }
    const geometry = object.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const worldBox = geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    if (!worldBox) return
    const boxSize = worldBox.getSize(new THREE.Vector3())
    const radius = Math.hypot(boxSize.x, boxSize.z) * 0.5
    if (radius > 42) {
      // Large mountain/terrain mesh: carve a clean roadbed corridor beneath the splines so peaks frame the road cleanly.
      const posAttr = geometry.getAttribute('position')
      if (posAttr && worldBox.max.y > routeBounds.min.y - 2 && worldBox.min.y < routeBounds.max.y + 18) {
        const cloned = geometry.clone()
        const p = cloned.getAttribute('position')
        invWorld.copy(object.matrixWorld).invert()
        let modified = false
        for (let i = 0; i < p.count; i += 1) {
          vtx.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(object.matrixWorld)
          const road = field.query(vtx.x, vtx.z, 5)
          if (road.d < 18 && vtx.y > road.y - 0.65) {
            const blend = 1 - THREE.MathUtils.smoothstep(road.d, 1.5, 18)
            vtx.y = THREE.MathUtils.lerp(vtx.y, road.y - 0.65, blend)
            vtx.applyMatrix4(invWorld)
            p.setXYZ(i, vtx.x, vtx.y, vtx.z)
            modified = true
          }
        }
        if (modified) {
          p.needsUpdate = true
          cloned.computeVertexNormals()
          cloned.computeBoundingBox()
          object.geometry = cloned
        }
      }
      return
    }
    if (worldBox.max.y < routeBounds.min.y - 1 || worldBox.min.y > routeBounds.max.y + 18) return
    worldBox.getCenter(worldCenter)
    let best: { distance: number; clearance: number; right: THREE.Vector3; point: THREE.Vector3 } | undefined
    for (const route of routes) {
      for (const sample of route.samples) {
        const dx = Math.max(worldBox.min.x - sample.pos.x, 0, sample.pos.x - worldBox.max.x)
        const dz = Math.max(worldBox.min.z - sample.pos.z, 0, sample.pos.z - worldBox.max.z)
        const distance = Math.hypot(dx, dz)
        if (!best || distance < best.distance) best = { distance, clearance: route.clearance, right: sample.right, point: sample.pos }
      }
    }
    if (!best || best.distance >= best.clearance) return
    const side = Math.sign((worldCenter.x - best.point.x) * best.right.x + (worldCenter.z - best.point.z) * best.right.z) || 1
    const amount = best.clearance - best.distance + 2
    const delta = new THREE.Vector3(best.right.x * side * amount, 0, best.right.z * side * amount)
    const shiftedX = worldCenter.x + delta.x
    const shiftedZ = worldCenter.z + delta.z
    if (field.query(shiftedX, shiftedZ, 5).d < radius + 2) {
      object.visible = false
      return
    }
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
let nightCityFacadeTexture: THREE.CanvasTexture | undefined
let meadowTexture: THREE.CanvasTexture | undefined
let terrainNormalTex: THREE.DataTexture | undefined
let waterNormalTex: THREE.DataTexture | undefined

function meadowSurface(): THREE.CanvasTexture | undefined {
  if (meadowTexture || typeof document === 'undefined') return meadowTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const image = ctx.createImageData(512, 512)
  for (let i = 0; i < image.data.length; i += 4) {
    const n = 238 + Math.random() * 17
    image.data[i] = n
    image.data[i + 1] = n
    image.data[i + 2] = n - 5
    image.data[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  for (let i = 0; i < 12000; i += 1) {
    const x = Math.random() * 512
    const y = Math.random() * 512
    const len = 1.5 + Math.random() * 6.5
    ctx.strokeStyle = `rgba(${34 + Math.random() * 44},${58 + Math.random() * 52},${26 + Math.random() * 28},${0.08 + Math.random() * 0.14})`
    ctx.lineWidth = 0.35 + Math.random() * 0.85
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

function terrainNormalSurface(): THREE.DataTexture {
  if (terrainNormalTex) return terrainNormalTex
  const size = 256
  const h = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const nx = x / size
    const ny = y / size
    h[y * size + x] =
      Math.sin(nx * Math.PI * 6) * Math.cos(ny * Math.PI * 6) * 0.45 +
      Math.sin((nx * 14 + ny * 8) * Math.PI) * 0.25 +
      hash2(x * 0.7, y * 0.7) * 0.3
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const l = h[y * size + ((x + size - 1) % size)]
    const r = h[y * size + ((x + 1) % size)]
    const d = h[((y + size - 1) % size) * size + x]
    const u = h[((y + 1) % size) * size + x]
    let vx = (l - r) * 1.4
    let vy = (d - u) * 1.4
    const inv = 1 / Math.hypot(vx, vy, 1)
    vx *= inv; vy *= inv
    const o = (y * size + x) * 4
    data[o] = Math.round((vx * 0.5 + 0.5) * 255)
    data[o + 1] = Math.round((vy * 0.5 + 0.5) * 255)
    data[o + 2] = 255
    data[o + 3] = 255
  }
  terrainNormalTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  terrainNormalTex.wrapS = terrainNormalTex.wrapT = THREE.RepeatWrapping
  terrainNormalTex.repeat.set(36, 36)
  terrainNormalTex.needsUpdate = true
  return terrainNormalTex
}

function waterNormalSurface(): THREE.DataTexture {
  if (waterNormalTex) return waterNormalTex
  const size = 256
  const h = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const u = (x / size) * Math.PI * 2
    const v = (y / size) * Math.PI * 2
    h[y * size + x] =
      Math.sin(u * 3 + v * 2) * 0.45 +
      Math.cos(u * 5 - v * 4) * 0.3 +
      Math.sin(u * 9 + v * 7) * 0.15
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const l = h[y * size + ((x + size - 1) % size)]
    const r = h[y * size + ((x + 1) % size)]
    const d = h[((y + size - 1) % size) * size + x]
    const u = h[((y + 1) % size) * size + x]
    let vx = (l - r) * 1.8
    let vy = (d - u) * 1.8
    const inv = 1 / Math.hypot(vx, vy, 1)
    vx *= inv; vy *= inv
    const o = (y * size + x) * 4
    data[o] = Math.round((vx * 0.5 + 0.5) * 255)
    data[o + 1] = Math.round((vy * 0.5 + 0.5) * 255)
    data[o + 2] = 255
    data[o + 3] = 255
  }
  waterNormalTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  waterNormalTex.wrapS = waterNormalTex.wrapT = THREE.RepeatWrapping
  waterNormalTex.repeat.set(4, 4)
  waterNormalTex.needsUpdate = true
  return waterNormalTex
}

function cityFacade(): THREE.CanvasTexture | undefined {
  if (cityFacadeTexture || typeof document === 'undefined') return cityFacadeTexture
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const grad = ctx.createLinearGradient(0, 0, 128, 0)
  grad.addColorStop(0, '#b5c1c6')
  grad.addColorStop(0.5, '#dde1da')
  grad.addColorStop(1, '#a7b5ba')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)
  for (let y = 14; y < 248; y += 26) for (let x = 10; x < 126; x += 22) {
    ctx.fillStyle = '#4c6572'
    ctx.fillRect(x, y, 14, 17)
    ctx.fillStyle = 'rgba(182,226,240,0.72)'
    ctx.fillRect(x + 2, y + 2, 5, 11)
    ctx.fillStyle = 'rgba(46,66,74,0.45)'
    ctx.fillRect(x, y + 18, 14, 2)
  }
  cityFacadeTexture = new THREE.CanvasTexture(canvas)
  cityFacadeTexture.colorSpace = THREE.SRGBColorSpace
  cityFacadeTexture.anisotropy = 4
  return cityFacadeTexture
}

function nightCityFacade(): THREE.CanvasTexture | undefined {
  if (nightCityFacadeTexture || typeof document === 'undefined') return nightCityFacadeTexture
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#1c2436'
  ctx.fillRect(0, 0, 128, 256)
  for (let y = 12; y < 246; y += 20) for (let x = 8; x < 122; x += 18) {
    const lit = hash2(x * 0.37, y * 0.71)
    ctx.fillStyle = lit > 0.62 ? '#ffe59c' : lit > 0.42 ? '#7ad8ff' : '#28334a'
    ctx.fillRect(x, y, 11, 12)
  }
  nightCityFacadeTexture = new THREE.CanvasTexture(canvas)
  nightCityFacadeTexture.colorSpace = THREE.SRGBColorSpace
  nightCityFacadeTexture.anisotropy = 4
  return nightCityFacadeTexture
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

const CANDIDATE_LAKES = [
  { x: -112, z: -108, r: 21 },
  { x: 47, z: -64, r: 10 },
  { x: 60, z: 40, r: 26 },
  { x: 0, z: 0, r: 18 },
  { x: -250, z: 185, r: 22 },
  { x: 265, z: -210, r: 24 },
  { x: -245, z: -230, r: 20 },
  { x: 260, z: 220, r: 20 },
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
  const safeLakes = CANDIDATE_LAKES.filter(l => field.query(l.x, l.z, 6).d > l.r * 1.45 + 14)
  const isNight = track.trackId === 'cat-kingdom'
  const skyTint = new THREE.Color(track.palette.sky)
  const skyTop = isNight ? new THREE.Color('#091026') : skyTint.clone().lerp(new THREE.Color('#4678be'), 0.55)
  const skyMid = isNight ? new THREE.Color('#142144') : skyTint.clone().lerp(new THREE.Color('#a7d4e7'), 0.46)
  const skyHorizon = isNight ? new THREE.Color('#2c4470') : skyTint.clone().lerp(new THREE.Color('#ffe0ae'), 0.4)
  const sunTint = isNight ? new THREE.Color('#dfeeff') : new THREE.Color(track.palette.accent).lerp(new THREE.Color('#fff0cb'), 0.72)
  const hasUploadedEnvironment = addUploadedEnvironment(scene, track, field)

  scene.fog = new THREE.Fog(isNight ? '#1b2c4e' : track.palette.sky, hasUploadedEnvironment ? 300 : 165, hasUploadedEnvironment ? 1400 : 620)
  scene.background = new THREE.Color(isNight ? '#162444' : track.palette.sky)
  const reflections = makeEnvironmentMap(track.palette.sky, track.palette.ground)
  if (reflections) {
    scene.environment = reflections
    scene.environmentIntensity = isNight ? 0.65 : 0.55
  }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSun: { value: new THREE.Vector3(0.45, isNight ? 0.42 : 0.35, -0.8).normalize() },
        uTop: { value: skyTop },
        uMid: { value: skyMid },
        uHorizon: { value: skyHorizon },
        uSunColor: { value: sunTint },
        uNight: { value: isNight ? 1.0 : 0.0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 uSun; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSunColor; uniform float uNight;
        float hash3(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
          col = mix(col, uTop, smoothstep(0.25, 0.9, h));
          float s = max(dot(normalize(vDir), uSun), 0.0);
          if (uNight > 0.5) {
            col += uSunColor * (smoothstep(0.9965, 0.998, s) * 1.15 + pow(s, 14.0) * 0.14);
            vec3 cell = floor(normalize(vDir) * 160.0);
            float star = step(0.992, hash3(cell)) * smoothstep(0.08, 0.35, h);
            col += vec3(0.85, 0.92, 1.0) * star * 0.85;
          } else {
            col += uSunColor * (pow(s, 96.0) * 0.48 + pow(s, 8.0) * 0.06);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)

  const hemi = new THREE.HemisphereLight(isNight ? '#9cc2ff' : '#dbe7ef', isNight ? '#2c384a' : '#625b4d', isNight ? 0.88 : 0.74)
  scene.add(hemi)
  const ambient = new THREE.AmbientLight(isNight ? '#7a94bd' : '#e6e8e5', isNight ? 0.36 : 0.22)
  scene.add(ambient)
  const sun = new THREE.DirectionalLight(isNight ? '#dceaff' : '#fff4e4', isNight ? 2.15 : 2.5)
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
  const rim = new THREE.DirectionalLight(isNight ? '#72b8ff' : '#c4d0da', isNight ? 0.45 : 0.32)
  rim.position.set(-0.6, 0.4, 0.8)
  scene.add(rim)

  const srSample = track.main.at(track.length - 60)
  const showroomSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const showroomGroundY = srSample.pos.y - 0.12

  const X0 = -450
  const X1 = 450
  const Z0 = -420
  const Z1 = 420
  const cell = 3.5
  const nx = Math.ceil((X1 - X0) / cell)
  const nz = Math.ceil((Z1 - Z0) / cell)
  const heights = new Float32Array((nx + 1) * (nz + 1))
  const heightAt = (x: number, z: number) => {
    let h = fbm(x * 0.012, z * 0.012) * 16 - 4 + fbm(x * 0.05 + 7, z * 0.05) * 2.5
    const rad = Math.hypot(x * 0.9, z)
    h += THREE.MathUtils.smoothstep(rad, 230, 390) * 26
    for (const l of safeLakes) {
      const d = Math.hypot(x - l.x, z - l.z)
      h = Math.min(h, THREE.MathUtils.lerp(-3.2, h, THREE.MathUtils.smoothstep(d, l.r * 0.55, l.r * 1.45)))
    }
    const road = field.query(x, z)
    if (road.d < 44) {
      // Gentle sweeping roadside verges so distant hills frame the course instead of steep berms hugging the wall.
      const k = THREE.MathUtils.smoothstep(road.d, 1.5, 34)
      h = THREE.MathUtils.lerp(road.y - 0.45, Math.max(h, road.y - 6), k)
      if (road.d > 0.5) h = Math.max(h, road.y - 0.45 - road.d * 0.55)
    }
    const srDist = Math.hypot(x - showroomSpot.x, z - showroomSpot.z)
    if (srDist < 22) {
      const sk = THREE.MathUtils.smoothstep(srDist, 10, 22)
      h = THREE.MathUtils.lerp(showroomGroundY - 0.08, h, sk)
    }
    return h
  }
  for (let j = 0; j <= nz; j += 1) for (let i = 0; i <= nx; i += 1) heights[j * (nx + 1) + i] = heightAt(X0 + i * cell, Z0 + j * cell)
  const tpos: number[] = []
  const tcol: number[] = []
  const grassA = new THREE.Color(track.palette.ground)
  const grassB = new THREE.Color(track.palette.groundAlt)
  const stoneTone = new THREE.Color(track.palette.wall).lerp(grassB, 0.35)
  const shoreTone = new THREE.Color(track.palette.shoulder)
  const crestTone = new THREE.Color(track.trackId === 'volcano-rush' ? '#583834' : track.trackId === 'dog-park' ? '#dce2e6' : track.palette.groundAlt)
  const tmpC = new THREE.Color()
  const pushTri = (ax: number, az: number, bx: number, bz: number, cx2: number, cz2: number, ha: number, hb: number, hc: number) => {
    tpos.push(ax, ha, az, bx, hb, bz, cx2, hc, cz2)
    const mx = (ax + bx + cx2) / 3
    const mz = (az + bz + cz2) / 3
    const mh = (ha + hb + hc) / 3
    const n = fbm(mx * 0.03, mz * 0.03)
    tmpC.copy(grassA).lerp(grassB, THREE.MathUtils.clamp(n * 1.55 - 0.25, 0, 1))
    if (n > 0.72) tmpC.lerp(stoneTone, 0.45)
    if (mh < -1.1) tmpC.copy(shoreTone)
    if (mh > 14) tmpC.lerp(crestTone, THREE.MathUtils.clamp((mh - 14) / 8, 0, 0.85))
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
  const terrainNormal = terrainNormalSurface()
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: meadowSurface(),
    normalMap: terrainNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.94,
    metalness: 0.02,
  })
  const terrain = new THREE.Mesh(tgeo, terrainMat)
  terrain.receiveShadow = true
  if (!hasUploadedEnvironment) scene.add(terrain)
  const underTexture = meadowSurface()
  if (underTexture) underTexture.repeat.set(36, 36)
  const under = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: track.palette.ground, map: underTexture, roughness: 1, metalness: 0 }))
  under.rotation.x = -Math.PI / 2
  under.position.y = -0.7
  under.receiveShadow = true
  under.renderOrder = -5
  const ring = new THREE.Mesh(new THREE.RingGeometry(420, 1400, 48), new THREE.MeshBasicMaterial({ color: track.palette.groundAlt }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(-30, 18, -80)
  if (!hasUploadedEnvironment) scene.add(ring)

  const waterNormal = waterNormalSurface()
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: track.palette.water,
    emissive: track.trackId === 'volcano-rush' ? '#ff4d1a' : track.palette.water,
    emissiveIntensity: track.trackId === 'volcano-rush' ? 0.65 : 0.12,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: track.trackId === 'volcano-rush' ? 0.35 : 0.08,
    metalness: 0.12,
    clearcoat: track.trackId === 'volcano-rush' ? 0.1 : 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: track.trackId === 'volcano-rush' ? 0.96 : 0.88,
    envMapIntensity: 1.45,
  })
  const waters: THREE.Mesh[] = []
  for (const l of safeLakes) {
    const g = new THREE.CircleGeometry(l.r * 1.25, 48)
    const w = new THREE.Mesh(g, waterMat)
    w.rotation.x = -Math.PI / 2
    w.position.set(l.x, -1.05, l.z)
    w.receiveShadow = true
    if (!hasUploadedEnvironment) scene.add(w)
    waters.push(w)
  }

  const pastel = ['#ff6fa8', '#ffb347', '#7fd9ff', '#b58cff', '#ffe066', '#6ff0b0', '#ff8a7a'].map(c => new THREE.Color(c))
  const clouds = new THREE.Group()
  if (!hasUploadedEnvironment) {
    const cloudMat = new THREE.MeshBasicMaterial({
      map: softParticleTexture(),
      color: track.trackId === 'volcano-rush' ? '#d8a690' : '#ffffff',
      transparent: true,
      opacity: isNight ? 0.16 : 0.36,
      depthWrite: false,
      fog: true,
    })
    for (let i = 0; i < 18; i += 1) {
      const c = new THREE.Group()
      const n = 3 + Math.floor(rand() * 3)
      for (let k = 0; k < n; k += 1) {
        const s = 18 + rand() * 20
        const sprite = new THREE.Mesh(new THREE.PlaneGeometry(s * 1.6, s * 0.7), cloudMat)
        sprite.position.set((k - n / 2) * 14 + rand() * 5, (rand() - 0.5) * 4, (rand() - 0.5) * 6)
        sprite.rotation.x = -Math.PI / 2 + 0.35
        c.add(sprite)
      }
      c.position.set(-340 + rand() * 680, 90 + rand() * 55, -360 + rand() * 500)
      c.userData.speed = 1.2 + rand() * 1.8
      clouds.add(c)
    }
    scene.add(clouds)
  }

  if (!hasUploadedEnvironment && track.trackId !== 'volcano-rush' && track.trackId !== 'candy-island') {
    buildThemeProps(scene, track, rand, heightAt, field, safeLakes)
  }
  if (!hasUploadedEnvironment) buildNatureKit(scene, track, rand, heightAt, field, safeLakes)
  const particles = buildBiomeParticles(scene, track, rand)
  if (!hasUploadedEnvironment) buildThemeLandmark(scene, track, field, heightAt)

  // Start gantry: use supplied overhead gantry asset when loaded, paired with live countdown lights.
  const gantry = new THREE.Group()
  const s0 = track.main.at(0)
  const startYaw = Math.atan2(s0.tan.x, s0.tan.z)
  const overheadKit = racingKit.get('overheadLights')
  if (overheadKit) {
    const gantryMesh = instantiateKit(overheadKit, (WALL + 2.1) * 2.2)
    gantryMesh.position.copy(s0.pos)
    gantryMesh.rotation.y = startYaw
    gantry.add(gantryMesh)
  } else {
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.58, 9.5, 16)
    const pillarMat = new THREE.MeshPhysicalMaterial({ color: '#39434f', metalness: 0.72, roughness: 0.34, clearcoat: 0.3 })
    const capGeo = new THREE.SphereGeometry(0.55, 16, 12)
    const capMat = new THREE.MeshStandardMaterial({ color: track.palette.accent, emissive: track.palette.accent, emissiveIntensity: 0.35, roughness: 0.25 })
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat)
      p.position.copy(s0.pos).addScaledVector(s0.right, side * (WALL + 1.4))
      p.position.y += 4.75
      p.castShadow = true
      gantry.add(p)
      const cap = new THREE.Mesh(capGeo, capMat)
      cap.position.copy(p.position).setY(p.position.y + 5.05)
      gantry.add(cap)
    }
    const bannerTex = bannerTexture(track.palette.accent)
    const banner = new THREE.Mesh(new THREE.BoxGeometry((WALL + 1.4) * 2, 2.6, 0.6), [
      pillarMat,
      pillarMat,
      pillarMat,
      pillarMat,
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45, metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45, metalness: 0.15 }),
    ])
    banner.position.copy(s0.pos).setY(s0.pos.y + 8.3)
    banner.rotation.y = startYaw
    banner.castShadow = true
    gantry.add(banner)
  }
  const startLights: THREE.Mesh[] = []
  const lightBarY = overheadKit ? s0.pos.y + 7.2 : s0.pos.y + 6.2
  for (let i = 0; i < 3; i += 1) {
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: '#3a2440', toneMapped: false }))
    l.position.copy(s0.pos).addScaledVector(s0.right, (i - 1) * 1.65).addScaledVector(s0.tan, -0.36)
    l.position.y = lightBarY
    l.rotation.y = startYaw + Math.PI
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), new THREE.MeshStandardMaterial({ color: '#2b1a2e' }))
    back.position.copy(l.position).addScaledVector(s0.tan, 0.02)
    back.rotation.y = l.rotation.y
    gantry.add(back, l)
    startLights.push(l)
  }
  scene.add(gantry)

  // Trackside racing set pieces (grandstands, pit garages, floodlights, banner towers, flags, barriers).
  const fans: { mesh: THREE.InstancedMesh; base: THREE.Matrix4[]; phase: number[] } = { mesh: new THREE.InstancedMesh(fanGeometry(), TOON, 60), base: [], phase: [] }
  const lampBulbs: THREE.Mesh[] = []
  buildRacingSetPieces(scene, track, rand, field, hasUploadedEnvironment, heightAt, fans, pastel, lampBulbs)

  // Shortcut signpost mounted outside the wall just ahead of the branch mouth.
  const sign = new THREE.Group()
  const sp = track.short.at(24)
  const main0 = track.main.closest(sp.pos)
  const branchSide = Math.sign(main0.lateral) || 1
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.8, 8), new THREE.MeshStandardMaterial({ color: '#fff5ea', roughness: 0.4 }))
  post.position.y = 1.9
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.35, 0.22), [
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ color: track.palette.accent }),
    new THREE.MeshStandardMaterial({ map: arrowTexture() }),
    new THREE.MeshStandardMaterial({ color: '#ffd84d' }),
  ])
  board.position.y = 3.55
  sign.add(post, board)
  const signAt = track.main.pointAt(track.shortMap.start - 16, branchSide * (WALL + 2.2))
  if (field.query(signAt.x, signAt.z, 3).d > 0.6) {
    sign.position.copy(signAt)
    sign.rotation.y = track.main.yawAt(track.shortMap.start - 16) + Math.PI
    sign.traverse(o => (o.castShadow = true))
    scene.add(sign)
  }

  const setShadowMap = (size: number) => {
    sun.shadow.mapSize.set(size, size)
    sun.shadow.map?.dispose()
    sun.shadow.map = null as unknown as THREE.WebGLRenderTarget
  }

  return {
    sun,
    hemi,
    ambient,
    rim,
    skyMat: sky.material as THREE.ShaderMaterial,
    terrainMat,
    waters,
    waterMat,
    waterNormal,
    clouds,
    lampBulbs,
    hasUploadedEnvironment,
    startLights,
    roadFieldQuery: (x: number, z: number, reach = 3) => field.query(x, z, reach),
    groundHeightAt: heightAt,
    setShadowMap,
    update(time, dt, focus) {
      void sunDir
      for (const c of clouds.children) {
        c.position.x += c.userData.speed * dt
        if (c.position.x > 340) c.position.x = -340
      }
      const tmp = new THREE.Matrix4()
      for (let i = 0; i < fans.base.length; i += 1) {
        const hop = Math.max(0, Math.sin(time * 7 + fans.phase[i])) * 0.35
        tmp.copy(fans.base[i])
        tmp.elements[13] += hop
        fans.mesh.setMatrixAt(i, tmp)
      }
      fans.mesh.instanceMatrix.needsUpdate = true
      if (particles) updateParticles(particles, time, dt, focus)
      void under
    },
  }
}

/** Prepared nature-kit and racing-kit props by model name, filled once by main.ts before any track is built. */
const natureKit = new Map<string, PreparedKit>()
const racingKit = new Map<string, PreparedKit>()

export function setNatureKit(models: Record<string, THREE.Object3D>): void {
  natureKit.clear()
  for (const [name, root] of Object.entries(models)) natureKit.set(name, prepareKit(root))
}

export function setRacingKit(models: Record<string, THREE.Object3D>): void {
  racingKit.clear()
  for (const [name, root] of Object.entries(models)) racingKit.set(name, prepareKit(root))
}

function instantiateKit(kit: PreparedKit, size: number): THREE.Group {
  const group = new THREE.Group()
  for (const part of kit.parts) {
    const mesh = new THREE.Mesh(part.geometry, part.material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  group.scale.setScalar(size)
  return group
}

function buildRacingSetPieces(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  field: RoadField,
  hasUploadedEnvironment: boolean,
  heightAt: (x: number, z: number) => number,
  fans: { mesh: THREE.InstancedMesh; base: THREE.Matrix4[]; phase: number[] },
  pastel: THREE.Color[],
  lampBulbs: THREE.Mesh[],
): void {
  const groundY = (x: number, z: number, fallback: number) => (hasUploadedEnvironment ? fallback : Math.max(fallback - 0.5, heightAt(x, z) - 0.12))
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const nearShowroom = (x: number, z: number) => Math.hypot(x - srSpot.x, z - srSpot.z) < 20
  const standChoices = [
    racingKit.get('grandStandCovered'),
    racingKit.get('grandStandCoveredRound'),
    racingKit.get('grandStandAwning'),
    racingKit.get('grandStand'),
  ].filter((k): k is PreparedKit => !!k)
  const bleacherMat = new THREE.MeshStandardMaterial({ color: '#485158', roughness: 0.82, metalness: 0.12 })
  let fanCount = 0
  for (const [idx, [sAt, side]] of ([[-42, 1], [-88, 1], [32, 1], [track.length * 0.42, -1], [track.length * 0.72, 1]] as const).entries()) {
    const smp = track.main.at(sAt)
    const standPos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 8.5))
    if (field.query(standPos.x, standPos.z, 5).d < 5.5 || nearShowroom(standPos.x, standPos.z)) continue
    standPos.y = groundY(standPos.x, standPos.z, smp.pos.y)
    const faceYaw = Math.atan2(smp.pos.x - standPos.x, smp.pos.z - standPos.z)
    const standKit = standChoices.length ? standChoices[idx % standChoices.length] : undefined
    if (standKit) {
      const stand = instantiateKit(standKit, 21)
      stand.position.copy(standPos)
      stand.rotation.y = faceYaw
      scene.add(stand)
    } else if (!hasUploadedEnvironment) {
      const yaw = Math.atan2(smp.tan.x, smp.tan.z)
      for (let row = 0; row < 3; row += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 2.2), bleacherMat)
        step.position.copy(smp.pos).addScaledVector(smp.right, side * (WALL + 4 + row * 2.2))
        step.scale.y = 1 + row
        step.position.y = smp.pos.y + (1 + row) * 0.5
        step.rotation.y = yaw
        step.castShadow = step.receiveShadow = true
        scene.add(step)
      }
    }
    if (!hasUploadedEnvironment) {
      for (let row = 0; row < 3; row += 1) {
        for (let k = 0; k < 5 && fanCount < 60; k += 1) {
          const p = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 4.4 + row * 2.1)).addScaledVector(smp.tan, (k - 2) * 3 + (rand() - 0.5))
          if (field.query(p.x, p.z, 4).d < 1.2) continue
          p.y = smp.pos.y + (1.2 + row * 0.9)
          const mm = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, faceYaw, 0)), new THREE.Vector3(1, 1, 1))
          fans.base.push(mm)
          fans.phase.push(rand() * 10)
          fans.mesh.setMatrixAt(fanCount, mm)
          fans.mesh.setColorAt(fanCount, pastel[fanCount % pastel.length])
          fanCount += 1
        }
      }
    }
  }
  fans.mesh.count = fanCount
  fans.mesh.castShadow = true
  if (fanCount > 0) scene.add(fans.mesh)

  // Full pit-lane complex + race-control office + paddock show cars cleanly along the start/finish paddock.
  const pitKeys = ['pitsGarageCorner', 'pitsGarage', 'pitsOffice', 'pitsGarage', 'pitsOfficeRoof']
  const carKeys = ['raceCarRed', 'raceCarWhite', 'sedan-premium', 'raceCarOrange', 'raceCarGreen']
  for (let i = 0; i < pitKeys.length; i += 1) {
    const pitKit = racingKit.get(pitKeys[i]) ?? racingKit.get('pitsGarage')
    if (!pitKit) continue
    const smp = track.main.at(track.length - 145 + i * 16)
    const pos = smp.pos.clone().addScaledVector(smp.right, -(WALL + 10.5))
    if (field.query(pos.x, pos.z, 5).d < 6.5 || nearShowroom(pos.x, pos.z)) continue
    pos.y = groundY(pos.x, pos.z, smp.pos.y)
    const faceYaw = Math.atan2(smp.pos.x - pos.x, smp.pos.z - pos.z)
    const pit = instantiateKit(pitKit, 14.5)
    pit.position.copy(pos)
    pit.rotation.y = faceYaw
    scene.add(pit)
    const carKit = racingKit.get(carKeys[i % carKeys.length])
    if (carKit) {
      const carPos = smp.pos.clone().addScaledVector(smp.right, -(WALL + 4.4))
      if (field.query(carPos.x, carPos.z, 4).d >= 2.2 && !nearShowroom(carPos.x, carPos.z)) {
        carPos.y = groundY(carPos.x, carPos.z, smp.pos.y)
        const car = instantiateKit(carKit, 3.3)
        car.position.copy(carPos)
        car.rotation.y = Math.atan2(smp.tan.x, smp.tan.z) + (i % 2 ? 0.14 : -0.14)
        scene.add(car)
      }
    }
  }

  // Periodic overhead sector gantries along wide mid-course straights (purely overhead, never touching road).
  const sectorGantry = racingKit.get('overheadRoundColored') ?? racingKit.get('overhead')
  if (sectorGantry) {
    for (const frac of [0.33, 0.67]) {
      const smp = track.main.at(track.length * frac)
      const g = instantiateKit(sectorGantry, (WALL + 2.0) * 2.15)
      g.position.copy(smp.pos)
      g.rotation.y = Math.atan2(smp.tan.x, smp.tan.z)
      scene.add(g)
    }
  }

  // Trackside lighting, corner barriers, broadcast TV cameras, marshals, billboards & tents using inbuilt racing assets.
  const isHighway = track.trackId === 'cat-kingdom' || track.trackId === 'pet-city'
  const lampKey = isHighway ? 'lightPostModern' : 'lightPostLarge'
  const lampKit = racingKit.get(lampKey) ?? racingKit.get('lightPostModern')
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: track.trackId === 'cat-kingdom' ? '#8ce8ff' : '#fff0b8', toneMapped: false })
  if (lampKit) {
    const stride = isHighway ? 42 : 68
    let lampIdx = 0
    for (let s = 35; s < track.length - 45; s += stride, lampIdx += 1) {
      const smp = track.main.at(s)
      const side = lampIdx % 2 === 0 ? 1 : -1
      const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 2.8))
      if (field.query(pos.x, pos.z, 4).d < 1.6 || nearShowroom(pos.x, pos.z)) continue
      pos.y = groundY(pos.x, pos.z, smp.pos.y)
      const lamp = instantiateKit(lampKit, 11.5)
      lamp.position.copy(pos)
      lamp.rotation.y = Math.atan2(smp.pos.x - pos.x, smp.pos.z - pos.z)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lampGlowMat)
      bulb.position.copy(pos).add(new THREE.Vector3(0, 9.8, 0)).addScaledVector(smp.right, -side * 1.4)
      bulb.visible = isHighway && track.trackId === 'cat-kingdom'
      lampBulbs.push(bulb)
      scene.add(bulb)
      scene.add(lamp)
    }
  }

  // Real Tecpro / Armco corner barriers & marshal stations outside sweeping curves.
  let stepIdx = 0
  for (let s = 55; s < track.length - 75; s += 52, stepIdx += 1) {
    const smp = track.main.at(s)
    const side = stepIdx % 2 === 0 ? 1 : -1
    const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 3.4))
    if (field.query(pos.x, pos.z, 4).d < 2.2 || nearShowroom(pos.x, pos.z)) continue
    pos.y = groundY(pos.x, pos.z, smp.pos.y)
    const faceYaw = Math.atan2(smp.pos.x - pos.x, smp.pos.z - pos.z)
    const tangentYaw = Math.atan2(smp.tan.x, smp.tan.z)
    const cycle = [
      'barrierRed',
      side > 0 ? 'bannerTowerRed' : 'bannerTowerGreen',
      'camera_exclusive',
      'billboardDouble_exclusive',
      'railDouble',
      'tentRoofDouble',
      'flagCheckers',
      'radarEquipment',
      'barrierWhite',
      'fenceStraight',
    ]
    const key = cycle[stepIdx % cycle.length]
    const kit = racingKit.get(key)
    if (!kit) continue
    const isRail = key === 'barrierRed' || key === 'barrierWhite' || key === 'railDouble' || key === 'fenceStraight'
    const size = key === 'flagCheckers' ? 6.5 : key === 'camera_exclusive' ? 6.8 : key === 'radarEquipment' ? 8.5 : isRail ? 8.2 : key.includes('billboard') ? 10.5 : 12.0
    const mesh = instantiateKit(kit, size)
    mesh.position.copy(pos)
    mesh.rotation.y = isRail ? tangentYaw : faceYaw
    scene.add(mesh)
  }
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
  'candy-island': { count: 740, minRoad: 17, maxRoad: 165, items: [
    { model: 'STOak1', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STOak2', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'STWillow1', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_1', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_5', size: [6.5, 9.5], weight: 1, shadow: true, sway: true },
    { model: 'mega-Mushroom_Common', size: [5.5, 10.5], weight: 3, shadow: true },
    { model: 'mega-Mushroom_Laetiporus', size: [4.5, 8.5], weight: 2, shadow: true },
    { model: 'mega-Mushroom_Common', size: [1.1, 2.2], weight: 4 },
    { model: 'mega-Mushroom_Laetiporus', size: [1.0, 2.0], weight: 3 },
    { model: 'mushroom_redGroup', size: [1.0, 1.8], weight: 3 },
    { model: 'mushroom_tanGroup', size: [1.0, 1.8], weight: 3 },
    { model: 'mega-Fern_1', size: [1.5, 2.5], weight: 3, sway: true },
    { model: 'mega-Bush_Common', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 3, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1.1, 1.8], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_1', size: [2.2, 3.8], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_2', size: [2.2, 3.8], weight: 2, shadow: true },
    { model: 'rock_largeA', size: [3, 5.2], weight: 1, shadow: true },
    { model: 'mega-Pebble_Round_1', size: [0.9, 1.4], weight: 1 },
  ] },
  'pet-city': { count: 600, minRoad: 17, maxRoad: 160, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'STColumnar1', size: [6, 9], weight: 3, shadow: true, sway: true },
    { model: 'STColumnar2', size: [6, 9], weight: 3, shadow: true, sway: true },
    { model: 'plant_bushSmall', size: [1.4, 2.1], weight: 3, sway: true },
    { model: 'plant_bush', size: [1.7, 2.5], weight: 2, sway: true },
    { model: 'flower_redA', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'flower_yellowB', size: [0.7, 1.0], weight: 2, sway: true },
    { model: 'mega-CommonTree_1', size: [6.5, 9.5], weight: 3, shadow: true, sway: true },
    { model: 'mega-CommonTree_2', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-Bush_Common', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_2', size: [1.8, 3.0], weight: 2, shadow: true },
    { model: 'rock_largeA', size: [2.5, 4.2], weight: 1, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [0.8, 1.3], weight: 1 },
  ] },
  'dog-park': { count: 780, minRoad: 17, maxRoad: 165, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.2, 1.8], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'STOak1', size: [7.5, 11], weight: 3, shadow: true, sway: true },
    { model: 'STOak2', size: [7.5, 11], weight: 3, shadow: true, sway: true },
    { model: 'STOak3', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'STPine1', size: [8, 12], weight: 2, shadow: true, sway: true },
    { model: 'tree_oak', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'tree_detailed', size: [7, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_4', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'plant_bushLarge', size: [2, 2.8], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [2, 2.8], weight: 2, sway: true },
    { model: 'stump_round', size: [1.2, 1.7], weight: 1 },
    { model: 'mega-Rock_Medium_2', size: [2.0, 3.4], weight: 2, shadow: true },
    { model: 'rock_largeB', size: [3, 5], weight: 2, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [0.9, 1.4], weight: 1 },
  ] },
  'cat-kingdom': { count: 640, minRoad: 17, maxRoad: 165, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'STPine1', size: [7.5, 11.5], weight: 3, shadow: true, sway: true },
    { model: 'STPine2', size: [7.5, 11.5], weight: 3, shadow: true, sway: true },
    { model: 'STPine3', size: [7.5, 11.5], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineRoundA', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineTallA', size: [8.5, 12], weight: 2, shadow: true, sway: true },
    { model: 'plant_bushDetailed', size: [1.6, 2.4], weight: 2, sway: true },
    { model: 'mega-Pine_1', size: [7.5, 11], weight: 3, shadow: true, sway: true },
    { model: 'mega-Pine_2', size: [7.5, 11], weight: 3, shadow: true, sway: true },
    { model: 'mega-Pine_3', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_4', size: [6.5, 9.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-Rock_Medium_1', size: [2.2, 3.6], weight: 2, shadow: true },
    { model: 'rock_largeC', size: [3.2, 5.2], weight: 1, shadow: true },
    { model: 'mega-Pebble_Round_1', size: [0.8, 1.2], weight: 1 },
  ] },
  'jungle-chaos': { count: 840, minRoad: 17, maxRoad: 165, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.2, 1.8], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.6, 2.6], weight: 3, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'STWillow1', size: [8, 12], weight: 3, shadow: true, sway: true },
    { model: 'STWillow2', size: [8, 12], weight: 3, shadow: true, sway: true },
    { model: 'tree_palmDetailedTall', size: [9.5, 13.5], weight: 3, shadow: true, sway: true },
    { model: 'tree_palmTall', size: [8.5, 12], weight: 2, shadow: true, sway: true },
    { model: 'tree_palmBend', size: [7.5, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'plant_flatTall', size: [1.8, 2.6], weight: 3, sway: true },
    { model: 'plant_bushLargeTriangle', size: [2, 2.8], weight: 2, sway: true },
    { model: 'hanging_moss', size: [2.2, 3.2], weight: 1, sway: true },
    { model: 'mega-TwistedTree_1', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_2', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_3', size: [8.5, 12], weight: 2, shadow: true, sway: true },
    { model: 'mega-Plant_1_Big', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Plant_7_Big', size: [2, 2.8], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_2', size: [2.0, 3.4], weight: 2, shadow: true },
    { model: 'rock_largeD', size: [3, 5], weight: 1, shadow: true },
  ] },
  'volcano-rush': { count: 520, minRoad: 17, maxRoad: 165, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 1, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'rock_largeA', size: [3.2, 5.5], weight: 3, shadow: true },
    { model: 'rock_largeB', size: [3.2, 5.5], weight: 3, shadow: true },
    { model: 'rock_largeC', size: [3.2, 5.5], weight: 3, shadow: true },
    { model: 'rock_largeD', size: [3.2, 5.5], weight: 2, shadow: true },
    { model: 'rock_tallA', size: [4.5, 8], weight: 3, shadow: true },
    { model: 'rock_tallB', size: [4.5, 8], weight: 2, shadow: true },
    { model: 'stone_tallA', size: [3.5, 6], weight: 2, shadow: true },
    { model: 'stone_tallB', size: [3.5, 6], weight: 2, shadow: true },
    { model: 'mega-DeadTree_1', size: [6.5, 10], weight: 2, shadow: true },
    { model: 'mega-DeadTree_2', size: [6.5, 10], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_1', size: [2.5, 4.2], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_2', size: [2.5, 4.2], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_3', size: [2.5, 4.2], weight: 2, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [1, 1.5], weight: 2 },
    { model: 'mega-Pebble_Square_1', size: [1, 1.5], weight: 1 },
  ] },
}

/** Scatter the circuit's nature-kit props with the same seeded RNG as the rest of the scenery. */
function buildNatureKit(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
  safeLakes: { x: number; z: number; r: number }[],
): void {
  const set = NATURE_SETS[track.trackId]
  if (!set || natureKit.size === 0) return
  const items = set.items.filter(item => natureKit.has(item.model))
  if (!items.length) return
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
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
    const x = -410 + rand() * 820
    const z = -380 + rand() * 760
    const road = field.query(x, z, 4)
    if (road.d < set.minRoad || road.d > set.maxRoad) continue
    if (Math.hypot(x - srSpot.x, z - srSpot.z) < 22) continue
    if (safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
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
  safeLakes: { x: number; z: number; r: number }[],
): void {
  if (track.trackId !== 'pet-city' && track.trackId !== 'cat-kingdom') return
  const isNight = track.trackId === 'cat-kingdom'
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const buildings: PropInstance[] = []
  const crowns: PropInstance[] = []
  let tries = 0
  let placed = 0
  const target = isNight ? 56 : 74
  const cityPalette = isNight
    ? ['#8eb8ff', '#a8b5d0', '#7098c9', '#9ba8bd'].map(c => new THREE.Color(c))
    : ['#d2d9de', '#c9bfb5', '#b8c4cc', '#dcd5c8'].map(c => new THREE.Color(c))
  while (placed < target && tries < target * 70) {
    tries += 1
    const x = -400 + rand() * 800
    const z = -370 + rand() * 740
    const d = field.query(x, z, 5).d
    if (d < 30 || d > 165 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28 || safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
    const y = heightAt(x, z)
    const w = 6 + rand() * 7.5
    const depth = 6 + rand() * 8.5
    const h = 11 + rand() * (isNight ? 24 : 26)
    const yaw = Math.floor(rand() * 4) * (Math.PI / 2)
    const tint = cityPalette[Math.floor(rand() * cityPalette.length)]
    // Lower podium + upper tower setback for realistic stepped skyscraper silhouettes.
    buildings.push({ position: new THREE.Vector3(x, y + h * 0.3, z), scale: new THREE.Vector3(w, h * 0.6, depth), color: tint, yaw })
    buildings.push({ position: new THREE.Vector3(x, y + h * 0.8, z), scale: new THREE.Vector3(w * 0.72, h * 0.4, depth * 0.72), color: tint.clone().multiplyScalar(0.92), yaw })
    crowns.push({ position: new THREE.Vector3(x, y + h + 0.35, z), scale: new THREE.Vector3(w * 0.45, 0.7, depth * 0.45), color: new THREE.Color(isNight ? '#5fd4ff' : '#58646e'), yaw })
    placed += 1
  }
  const facadeTex = isNight ? nightCityFacade() : cityFacade()
  const buildingMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    emissiveMap: isNight ? facadeTex : undefined,
    emissive: new THREE.Color(isNight ? '#ffdca0' : '#000000'),
    emissiveIntensity: isNight ? 0.52 : 0,
    roughness: isNight ? 0.48 : 0.72,
    metalness: 0.14,
  })
  addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), buildingMat, buildings)
  addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.45 }), crowns)
}

function findSafeLandmarkSpot(track: Track, field: RoadField, minClearance: number, heightAt: (x: number, z: number) => number): THREE.Vector3 {
  const s = track.main.closest(track.landmarks.arch).s
  for (const dist of [38, 48, 60, 72, 86]) {
    for (const side of [1, -1]) {
      const smp = track.main.at(s)
      const pt = smp.pos.clone().addScaledVector(smp.right, side * dist)
      if (field.query(pt.x, pt.z, 6).d >= minClearance) {
        pt.y = heightAt(pt.x, pt.z) - 0.5
        return pt
      }
    }
  }
  const fallback = track.main.at(0)
  const out = fallback.pos.clone().addScaledVector(fallback.right, WALL + minClearance + 8)
  out.y = heightAt(out.x, out.z) - 0.5
  return out
}

function displacedMountainGeometry(radius: number, height: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, 36, 18, true)
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    if (r > 0.1) {
      const a = Math.atan2(z, x)
      const t = (y + height / 2) / height
      const ridge = Math.sin(a * 5 + seed) * 0.16 + Math.cos(a * 9 + t * 4) * 0.08 + (fbm(x * 0.08 + seed, z * 0.08) - 0.5) * 0.28
      const factor = 1 + ridge * (1 - t * 0.4)
      pos.setXYZ(i, x * factor, y, z * factor)
    }
  }
  geo.computeVertexNormals()
  return geo
}

function buildThemeLandmark(scene: THREE.Scene, track: Track, field: RoadField, heightAt: (x: number, z: number) => number): void {
  const anchor = track.landmarks.arch.clone()
  const root = new THREE.Group()
  const steelMat = new THREE.MeshPhysicalMaterial({ color: '#39434f', metalness: 0.72, roughness: 0.34, clearcoat: 0.3 })
  const rockMat = new THREE.MeshStandardMaterial({
    color: track.trackId === 'volcano-rush' ? '#3a2d2e' : '#5e655c',
    normalMap: terrainNormalSurface(),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.92,
    metalness: 0.04,
  })
  let overheadArch = false
  if (track.trackId === 'pet-city') {
    // Modern Grand Prix Race Control & Glass Media Tower.
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#9ed2ec', roughness: 0.12, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.4 })
    const podium = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 12), steelMat)
    podium.position.y = 5
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(10.5, 28, 9), new THREE.MeshStandardMaterial({ map: cityFacade(), roughness: 0.55, metalness: 0.25 }))
    shaft.position.y = 18
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.4, 5.5, 24), glassMat)
    pod.position.y = 33
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 9, 12), steelMat)
    spire.position.y = 40
    root.add(podium, shaft, pod, spire)
  } else if (track.trackId === 'dog-park') {
    // Timber & Stone Alpine Lodge Arch spanning the mountain road cleanly.
    overheadArch = true
    const timber = new THREE.MeshStandardMaterial({ color: '#6b4528', roughness: 0.85, normalMap: terrainNormalSurface(), normalScale: new THREE.Vector2(0.3, 0.3) })
    const span = (WALL + 2.2) * 2
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.5, 2.8), rockMat)
      pier.position.set(side * (WALL + 1.8), 4.75, 0)
      root.add(pier)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 4, 1.8, 2.6), timber)
    beam.position.set(0, 9.8, 0)
    const gable = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, span + 5.4, 3), timber)
    gable.rotation.z = Math.PI / 2
    gable.position.set(0, 11.4, 0)
    root.add(beam, gable)
  } else if (track.trackId === 'cat-kingdom') {
    // Moonview Highway: Twin cable-stayed steel bridge pylons spanning the elevated roadway.
    overheadArch = true
    const cableMat = new THREE.MeshStandardMaterial({ color: '#c8d6e8', metalness: 0.8, roughness: 0.25 })
    const lightMat = new THREE.MeshBasicMaterial({ color: '#6ee2ff', toneMapped: false })
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 2.0), steelMat)
      pylon.position.set(side * (WALL + 2.2), 11, 0)
      const capLight = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lightMat)
      capLight.position.set(side * (WALL + 2.2), 23.3, 0)
      root.add(pylon, capLight)
      for (const zOff of [-14, -7, 7, 14]) {
        const len = Math.hypot(20, zOff)
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 6), cableMat)
        cable.position.set(side * (WALL + 2.0), 12, zOff * 0.5)
        cable.rotation.x = Math.atan2(zOff, 20)
        root.add(cable)
      }
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry((WALL + 2.4) * 2, 1.1, 1.8), steelMat)
    cross.position.set(0, 17, 0)
    const strip = new THREE.Mesh(new THREE.BoxGeometry((WALL + 1.5) * 2, 0.22, 1.9), lightMat)
    strip.position.set(0, 16.4, 0)
    root.add(cross, strip)
  } else if (track.trackId === 'candy-island') {
    // Mushroom Grotto: Mossy stone boulder cliff + glowing giant mushroom canopy cluster.
    const rock1 = new THREE.Mesh(displacedMountainGeometry(12, 18, 2.1), rockMat)
    rock1.position.y = 8
    root.add(rock1)
    const capColors = ['#d9534f', '#e88b3d', '#9b5de5']
    const mushSpec = [
      { x: -6, z: 5, h: 9.5, r: 5.2, c: 0 },
      { x: 5, z: 6, h: 7.2, r: 4.0, c: 1 },
      { x: 1, z: -7, h: 11.5, r: 6.2, c: 2 },
    ]
    const stemMat = new THREE.MeshStandardMaterial({ color: '#f0e6d2', roughness: 0.78 })
    for (const m of mushSpec) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.22, m.r * 0.34, m.h, 14), stemMat)
      stem.position.set(m.x, m.h * 0.5, m.z)
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(m.r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: capColors[m.c], emissive: capColors[m.c], emissiveIntensity: 0.16, roughness: 0.55 }),
      )
      cap.position.set(m.x, m.h * 0.92, m.z)
      root.add(stem, cap)
    }
  } else if (track.trackId === 'jungle-chaos') {
    // Sculpted layered cliff wall with smooth cascading waterfall & pool.
    const cliff = new THREE.Mesh(displacedMountainGeometry(17, 29, 4.7), rockMat)
    cliff.position.y = 13.5
    const fallMat = new THREE.MeshPhysicalMaterial({
      color: '#5ad8db',
      emissive: '#148f9c',
      emissiveIntensity: 0.35,
      normalMap: waterNormalSurface(),
      roughness: 0.12,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1,
    })
    const fall = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 24, 16, 1, true, -0.5, 1.0), fallMat)
    fall.position.set(0, 12.5, 10.5)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9.5, 32), fallMat)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(0, 0.25, 13.5)
    root.add(cliff, fall, pool)
  } else if (track.trackId === 'volcano-rush') {
    // Dramatic central Volcanic Caldera Mountain rising inside the wasteland circuit.
    const volcanoPos = new THREE.Vector3(0, heightAt(0, 0) - 2, 0)
    if (field.query(0, 0, 8).d > 38) {
      const cone = new THREE.Mesh(displacedMountainGeometry(46, 56, 8.3), rockMat)
      cone.position.y = 26
      const lavaMat = new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false })
      const crater = new THREE.Mesh(new THREE.CircleGeometry(11.5, 28), lavaMat)
      crater.rotation.x = -Math.PI / 2
      crater.position.y = 51.5
      root.add(cone, crater)
      root.position.copy(volcanoPos)
      root.traverse(o => { o.castShadow = true; o.receiveShadow = true })
      scene.add(root)
      return
    }
    const cone = new THREE.Mesh(displacedMountainGeometry(16, 30, 8.3), rockMat)
    cone.position.y = 14
    const crater = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false }))
    crater.rotation.x = -Math.PI / 2
    crater.position.y = 28.2
    root.add(cone, crater)
  }
  if (overheadArch) {
    root.position.copy(anchor)
    root.rotation.y = track.landmarks.archYaw
  } else {
    const safeSpot = findSafeLandmarkSpot(track, field, 22, heightAt)
    root.position.copy(safeSpot)
    root.rotation.y = Math.atan2(anchor.x - safeSpot.x, anchor.z - safeSpot.z)
  }
  root.traverse(o => { o.castShadow = true; o.receiveShadow = true })
  scene.add(root)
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





