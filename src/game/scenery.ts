import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** Non-indexed copy for per-face shading/colors (skips geometries that are already flat). */
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g)
import { TOON } from './kartModel'
import { KitInstances, prepareKit, type PreparedKit } from './kit'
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

const environmentMaps = new Map<string, THREE.Texture>()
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
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const label = (object.name + ' ' + materials.map(material => material.name).join(' ')).toLowerCase()
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    const worldBounds = object.geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    const roadMesh = isRoadAsset(track, object, label)
    if (roadMesh && worldBounds) roadBounds.union(worldBounds)
    // Source sky/HDRI cards render as harsh flat panels across the camera; use our atmospheric sky dome instead.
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
  // Frame the full mountain valley generously around the entire circuit so peaks wrap both sides cleanly.
  const scale = (footprint * 1.32) / Math.max(size.x, size.z, 1)
  const yScale = Math.min(scale * 0.92, Math.max(52, footprint * 0.28) / Math.max(modelSize.y, 1))
  model.scale.set(scale, yScale, scale)
  model.position.set(
    routeCenter.x - center.x * scale,
    routeBounds.min.y - center.y * yScale - 2.2,
    routeCenter.z - center.z * scale,
  )
  model.updateMatrixWorld(true)

  // Keep any backdrop card pushed well outside the circuit perimeter so it never crosses the track.
  const inverse = new THREE.Matrix4()
  const inverseBasis = new THREE.Matrix3()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return
    const label = (object.name + ' ' + (Array.isArray(object.material) ? object.material : [object.material]).map(material => material.name).join(' ')).toLowerCase()
    if (!label.includes('background')) return
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    const worldBox = object.geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld)
    if (!worldBox || worldBox.min.x >= routeBounds.max.x + 60) return
    const delta = new THREE.Vector3(routeBounds.max.x + 60 - worldBox.min.x, 0, 0)
    if (object.parent) {
      inverse.copy(object.parent.matrixWorld).invert()
      inverseBasis.setFromMatrix4(inverse)
      object.position.add(delta.applyMatrix3(inverseBasis))
    } else object.position.add(delta)
    object.updateMatrix()
    object.updateMatrixWorld(true)
  })

  // Carve a wide, smooth alpine valley floor under both main & shortcut splines so the uploaded 3D
  // mountains rise organically out of our sculpted terrain without ANY triangle clipping or intruding on the track.
  const routes = [
    { samples: track.main.samples, clearance: WALL + 8.0 },
    { samples: track.short.samples, clearance: SHORT_WALL + 8.0 },
  ]
  const worldCenter = new THREE.Vector3()
  const vA = new THREE.Vector3()
  const vB = new THREE.Vector3()
  const vC = new THREE.Vector3()
  const vMid = new THREE.Vector3()
  const vtx = new THREE.Vector3()
  const invWorld = new THREE.Matrix4()
  const alpineTint = new THREE.Color(track.palette.ground).lerp(new THREE.Color('#ffffff'), 0.76)

  model.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const label = (object.name + ' ' + materials.map(material => material.name).join(' ')).toLowerCase()
    // Hide baked low-res road strips from the source GLB — our continuous PBR track & continuous terrain replace them cleanly.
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
    if (radius > 36) {
      const posAttr = geometry.getAttribute('position')
      if (posAttr && worldBox.max.y > routeBounds.min.y - 8) {
        const cloned = geometry.clone()
        const p = cloned.getAttribute('position')
        invWorld.copy(object.matrixWorld).invert()
        let modified = false
        // Pass 1: Vertex-level wide smooth valley carve (flat below road corridor out to d=18, blending to d=52).
        for (let i = 0; i < p.count; i += 1) {
          vtx.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(object.matrixWorld)
          const road = field.query(vtx.x, vtx.z, 6)
          if (road.d < 52) {
            const targetY = road.y - 6.5
            if (vtx.y > targetY) {
              const blend = 1 - THREE.MathUtils.smoothstep(road.d, 18, 52)
              vtx.y = THREE.MathUtils.lerp(vtx.y, targetY, blend)
              vtx.applyMatrix4(invWorld)
              p.setXYZ(i, vtx.x, vtx.y, vtx.z)
              modified = true
            }
          }
        }
        // Pass 2: Guard against sparse wide triangles bridging across a narrow bend or elevated roadbed.
        const idxAttr = cloned.getIndex()
        const triCount = idxAttr ? idxAttr.count / 3 : p.count / 3
        const sinkVertex = (vi: number, floorY: number) => {
          vtx.set(p.getX(vi), p.getY(vi), p.getZ(vi)).applyMatrix4(object.matrixWorld)
          if (vtx.y > floorY) {
            vtx.y = floorY
            vtx.applyMatrix4(invWorld)
            p.setXYZ(vi, vtx.x, vtx.y, vtx.z)
            modified = true
          }
        }
        for (let t = 0; t < triCount; t += 1) {
          const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3
          const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1
          const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2
          vA.set(p.getX(i0), p.getY(i0), p.getZ(i0)).applyMatrix4(object.matrixWorld)
          vB.set(p.getX(i1), p.getY(i1), p.getZ(i1)).applyMatrix4(object.matrixWorld)
          vC.set(p.getX(i2), p.getY(i2), p.getZ(i2)).applyMatrix4(object.matrixWorld)
          vMid.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3)
          const rMid = field.query(vMid.x, vMid.z, 4)
          if (rMid.d < 14 && vMid.y > rMid.y - 2.2) {
            const floorY = rMid.y - 5.5
            sinkVertex(i0, floorY)
            sinkVertex(i1, floorY)
            sinkVertex(i2, floorY)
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
    if (worldBox.max.y < routeBounds.min.y - 2 || worldBox.min.y > routeBounds.max.y + 24) return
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
    const amount = best.clearance - best.distance + 4
    const delta = new THREE.Vector3(best.right.x * side * amount, 0, best.right.z * side * amount)
    const shiftedX = worldCenter.x + delta.x
    const shiftedZ = worldCenter.z + delta.z
    if (field.query(shiftedX, shiftedZ, 6).d < radius + 6) {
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
          material.roughness = Math.max(material.roughness, 0.82)
          material.metalness = Math.min(material.metalness, 0.04)
          material.color.multiply(alpineTint)
          material.envMapIntensity = 0.65
          material.fog = true
          material.needsUpdate = true
        }
      }
      object.castShadow = false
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
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const image = ctx.createImageData(size, size)
  const p = (Math.PI * 2) / size
  for (let y = 0; y < size; y += 1) {
    const ty = y * p
    for (let x = 0; x < size; x += 1) {
      const tx = x * p
      const patch =
        Math.sin(tx * 2 + ty * 3) * 0.35 +
        Math.cos(tx * 4 - ty * 2) * 0.25 +
        Math.sin(tx * 7 + ty * 6) * 0.15
      const grain = hash2(x * 0.73, y * 0.91)
      const n = 224 + patch * 22 + (grain - 0.5) * 26
      const warm = patch > 0.1 ? 6 : -4
      const o = (y * size + x) * 4
      image.data[o] = Math.max(150, Math.min(255, Math.round(n + warm)))
      image.data[o + 1] = Math.max(160, Math.min(255, Math.round(n + 5)))
      image.data[o + 2] = Math.max(135, Math.min(248, Math.round(n - 10)))
      image.data[o + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  // Soft organic soil & moss micro-dapple
  for (let i = 0; i < 650; i += 1) {
    const x = hash2(i * 3.1, 1.7) * size
    const y = hash2(i * 7.3, 4.2) * size
    const r = 6 + hash2(i, 9.1) * 24
    const soil = i % 3 === 0
    ctx.fillStyle = soil ? 'rgba(92,78,56,0.06)' : 'rgba(58,92,42,0.065)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // Fine layered grass blade tufts
  for (let i = 0; i < 36000; i += 1) {
    const x = hash2(i * 1.13, 2.71) * size
    const y = hash2(i * 2.97, 5.19) * size
    const len = 3 + hash2(i * 4.31, 8.03) * 11
    const dry = hash2(i * 6.1, 3.3) > 0.84
    const alpha = 0.08 + hash2(i * 9.7, 1.1) * 0.14
    ctx.strokeStyle = dry
      ? `rgba(${138 + Math.round(hash2(i, 2) * 32)},${128 + Math.round(hash2(i, 3) * 26)},${78},${alpha})`
      : `rgba(${34 + Math.round(hash2(i, 4) * 38)},${64 + Math.round(hash2(i, 5) * 52)},${26 + Math.round(hash2(i, 6) * 24)},${alpha})`
    ctx.lineWidth = 0.55 + hash2(i, 7) * 1.05
    const bend = (hash2(i * 3.7, 6.2) - 0.5) * 7
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + bend * 0.5, y - len * 0.5, x + bend, y - len)
    ctx.stroke()
  }
  meadowTexture = new THREE.CanvasTexture(canvas)
  meadowTexture.wrapS = meadowTexture.wrapT = THREE.RepeatWrapping
  meadowTexture.colorSpace = THREE.SRGBColorSpace
  meadowTexture.anisotropy = 16
  return meadowTexture
}

function terrainNormalSurface(): THREE.DataTexture {
  if (terrainNormalTex) return terrainNormalTex
  const size = 512
  const h = new Float32Array(size * size)
  const p = (Math.PI * 2) / size
  for (let y = 0; y < size; y += 1) {
    const v = y * p
    for (let x = 0; x < size; x += 1) {
      const u = x * p
      h[y * size + x] =
        Math.sin(u * 3) * Math.cos(v * 3) * 0.40 +
        Math.sin(u * 7 + v * 5) * 0.24 +
        Math.cos(u * 13 - v * 11) * 0.14 +
        hash2(Math.floor(x / 2), Math.floor(y / 2)) * 0.24 +
        hash2(x * 0.87, y * 0.63) * 0.16
    }
  }
  const data = new Uint8Array(size * size * 4)
  const strength = 1.9
  for (let y = 0; y < size; y += 1) {
    const ym = ((y + size - 1) % size) * size
    const yc = y * size
    const yp = ((y + 1) % size) * size
    for (let x = 0; x < size; x += 1) {
      const xm = (x + size - 1) % size
      const xp = (x + 1) % size
      const tl = h[ym + xm], t = h[ym + x], tr = h[ym + xp]
      const l = h[yc + xm], r = h[yc + xp]
      const bl = h[yp + xm], b = h[yp + x], br = h[yp + xp]
      let vx = ((tl + 2 * l + bl) - (tr + 2 * r + br)) * strength
      let vy = ((tl + 2 * t + tr) - (bl + 2 * b + br)) * strength
      const inv = 1 / Math.hypot(vx, vy, 1)
      vx *= inv; vy *= inv
      const o = (yc + x) * 4
      data[o] = Math.round((vx * 0.5 + 0.5) * 255)
      data[o + 1] = Math.round((vy * 0.5 + 0.5) * 255)
      data[o + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      data[o + 3] = 255
    }
  }
  terrainNormalTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  terrainNormalTex.wrapS = terrainNormalTex.wrapT = THREE.RepeatWrapping
  terrainNormalTex.repeat.set(36, 36)
  terrainNormalTex.anisotropy = 8
  terrainNormalTex.generateMipmaps = true
  terrainNormalTex.minFilter = THREE.LinearMipmapLinearFilter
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
      Math.sin(u * 9 + v * 7) * 0.15 +
      Math.cos(u * 14 + v * 11) * 0.08
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const l = h[y * size + ((x + size - 1) % size)]
    const r = h[y * size + ((x + 1) % size)]
    const d = h[((y + size - 1) % size) * size + x]
    const u = h[((y + 1) % size) * size + x]
    let vx = (l - r) * 1.9
    let vy = (d - u) * 1.9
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
  waterNormalTex.repeat.set(5, 5)
  waterNormalTex.needsUpdate = true
  return waterNormalTex
}

function cityFacade(): THREE.CanvasTexture | undefined {
  if (cityFacadeTexture || typeof document === 'undefined') return cityFacadeTexture
  const w = 512
  const h = 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  // Limestone / architectural concrete cladding with subtle side-to-side lighting gradient
  const cladding = ctx.createLinearGradient(0, 0, w, 0)
  cladding.addColorStop(0, '#a6b0b8')
  cladding.addColorStop(0.18, '#cfd6da')
  cladding.addColorStop(0.5, '#dde0dc')
  cladding.addColorStop(0.82, '#c8d0d5')
  cladding.addColorStop(1, '#9ca6ae')
  ctx.fillStyle = cladding
  ctx.fillRect(0, 0, w, h)

  // Subtle architectural panel joints
  ctx.fillStyle = 'rgba(40,50,60,0.08)'
  for (let y = 0; y < h; y += 64) ctx.fillRect(0, y, w, 2)
  for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 2, h)

  // Curtain-wall recessed windows with anodized aluminum mullions, sky reflections, and interior blinds
  const cols = 8
  const rows = 14
  const padX = 24
  const padY = 30
  const cellW = (w - padX * 2) / cols
  const cellH = (h - padY * 2) / rows
  for (let r = 0; r < rows; r += 1) {
    const sy = padY + r * cellH
    // Concrete floor slab spandrel band
    ctx.fillStyle = '#8b96a0'
    ctx.fillRect(0, sy - 6, w, 6)
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ctx.fillRect(0, sy - 8, w, 2)
    for (let c = 0; c < cols; c += 1) {
      const sx = padX + c * cellW + 4
      const ww = cellW - 8
      const wh = cellH - 18
      const rnd = hash2(c * 2.31, r * 4.17)
      // Recessed dark frame shadow
      ctx.fillStyle = '#1f2933'
      ctx.fillRect(sx - 2, sy + 2, ww + 4, wh + 4)
      // Sky-tinted reflective glass pane gradient
      const glass = ctx.createLinearGradient(sx, sy + 4, sx + ww, sy + 4 + wh)
      if (rnd > 0.72) {
        glass.addColorStop(0, '#5a829c')
        glass.addColorStop(0.55, '#8cb8ce')
        glass.addColorStop(1, '#3b5769')
      } else if (rnd > 0.32) {
        glass.addColorStop(0, '#3a566a')
        glass.addColorStop(0.45, '#6893ab')
        glass.addColorStop(1, '#263947')
      } else {
        glass.addColorStop(0, '#2a3d4d')
        glass.addColorStop(0.5, '#4b6c82')
        glass.addColorStop(1, '#1d2b36')
      }
      ctx.fillStyle = glass
      ctx.fillRect(sx, sy + 4, ww, wh)

      // Diagonal crisp glass sky reflection streak
      ctx.fillStyle = 'rgba(220,242,255,0.22)'
      ctx.beginPath()
      ctx.moveTo(sx, sy + 4)
      ctx.lineTo(sx + ww * 0.58, sy + 4)
      ctx.lineTo(sx + ww * 0.16, sy + 4 + wh)
      ctx.lineTo(sx, sy + 4 + wh)
      ctx.closePath()
      ctx.fill()

      // Interior blinds / partial warm room depth on select windows
      if (rnd > 0.55 && rnd < 0.85) {
        const blindH = wh * (0.25 + (rnd - 0.55) * 1.4)
        ctx.fillStyle = 'rgba(232,226,214,0.34)'
        ctx.fillRect(sx, sy + 4, ww, blindH)
      }
      // Subtle center vertical mullion + aluminum sill
      ctx.fillStyle = 'rgba(28,36,44,0.65)'
      ctx.fillRect(sx + ww * 0.5 - 1, sy + 4, 2, wh)
      ctx.fillStyle = '#d4dbe0'
      ctx.fillRect(sx - 2, sy + 5 + wh, ww + 4, 3)
    }
  }
  // Mechanical roofline penthouse band
  ctx.fillStyle = '#4b5563'
  ctx.fillRect(0, 0, w, 20)
  // Dark ground-level lobby arcade
  ctx.fillStyle = '#2b333c'
  ctx.fillRect(0, h - 38, w, 38)

  cityFacadeTexture = new THREE.CanvasTexture(canvas)
  cityFacadeTexture.colorSpace = THREE.SRGBColorSpace
  cityFacadeTexture.anisotropy = 8
  return cityFacadeTexture
}

function nightCityFacade(): THREE.CanvasTexture | undefined {
  if (nightCityFacadeTexture || typeof document === 'undefined') return nightCityFacadeTexture
  const w = 512
  const h = 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#141b29'
  ctx.fillRect(0, 0, w, h)
  const cols = 8
  const rows = 16
  const padX = 22
  const padY = 26
  const cellW = (w - padX * 2) / cols
  const cellH = (h - padY * 2) / rows
  for (let r = 0; r < rows; r += 1) {
    const sy = padY + r * cellH
    const floorLit = hash2(r * 1.7, 9.2) > 0.45
    ctx.fillStyle = '#0e1420'
    ctx.fillRect(0, sy - 4, w, 4)
    for (let c = 0; c < cols; c += 1) {
      const sx = padX + c * cellW + 4
      const ww = cellW - 8
      const wh = cellH - 14
      const lit = hash2(c * 0.73, r * 1.41) + (floorLit ? 0.14 : -0.08)
      if (lit > 0.74) {
        const g = ctx.createLinearGradient(sx, sy, sx, sy + wh)
        g.addColorStop(0, '#fff2c2')
        g.addColorStop(1, '#f4ba64')
        ctx.fillStyle = g
      } else if (lit > 0.52) {
        const g = ctx.createLinearGradient(sx, sy, sx, sy + wh)
        g.addColorStop(0, '#b5ecff')
        g.addColorStop(1, '#58a8d8')
        ctx.fillStyle = g
      } else {
        ctx.fillStyle = '#1d273b'
      }
      ctx.fillRect(sx, sy + 3, ww, wh)
      ctx.fillStyle = 'rgba(10,14,22,0.55)'
      ctx.fillRect(sx + ww * 0.5 - 1, sy + 3, 2, wh)
    }
  }
  nightCityFacadeTexture = new THREE.CanvasTexture(canvas)
  nightCityFacadeTexture.colorSpace = THREE.SRGBColorSpace
  nightCityFacadeTexture.anisotropy = 8
  return nightCityFacadeTexture
}

/**
 * Prefiltered PMREM HDR outdoor environment map baked from a procedural sky-dome scene
 * with a high-intensity emissive sun disc, warm horizon scatter, studio-crisp sky softboxes,
 * and grounded earth bounce. Runs on all devices (including software WebGL) so clearcoat paint,
 * chrome, glass, lakes, and wet asphalt match physically everywhere.
 */
function makeEnvironmentMap(
  skyHex: string,
  groundHex: string,
  isNight: boolean,
  gl?: THREE.WebGLRenderer,
): THREE.Texture | undefined {
  const key = `${skyHex}:${groundHex}:${isNight ? 'n' : 'd'}:${gl ? 'pmrem' : '2d'}`
  const cached = environmentMaps.get(key)
  if (cached) return cached

  if (gl) {
    const pmrem = new THREE.PMREMGenerator(gl)
    pmrem.compileEquirectangularShader()
    const envScene = new THREE.Scene()
    const sky = new THREE.Color(skyHex)
    const ground = new THREE.Color(groundHex)
    const zenith = isNight ? new THREE.Color('#0a1530') : sky.clone().lerp(new THREE.Color('#2c62b5'), 0.58)
    const horizon = isNight ? new THREE.Color('#243b66') : sky.clone().lerp(new THREE.Color('#ffdfc0'), 0.44)
    const earth = isNight ? new THREE.Color('#0f1622') : ground.clone().multiplyScalar(0.65)

    // Seamless spherical HDR dome
    const domeGeo = new THREE.SphereGeometry(40, 24, 16)
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: zenith },
        uHorizon: { value: horizon },
        uEarth: { value: earth },
        uSunDir: { value: new THREE.Vector3(0.45, isNight ? 0.42 : 0.48, -0.75).normalize() },
        uSunCol: { value: isNight ? new THREE.Color('#b8d8ff') : new THREE.Color('#fff1d4') },
        uSunBoost: { value: isNight ? 2.4 : 6.5 },
      },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vD;
        uniform vec3 uZenith, uHorizon, uEarth, uSunDir, uSunCol;
        uniform float uSunBoost;
        void main(){
          float y = vD.y;
          vec3 col = y >= 0.0
            ? mix(uHorizon * 1.15, uZenith * 1.05, pow(clamp(y, 0.0, 1.0), 0.55))
            : mix(uHorizon * 0.6, uEarth, pow(clamp(-y, 0.0, 1.0), 0.5));
          float sd = max(dot(vD, uSunDir), 0.0);
          col += uSunCol * (smoothstep(0.985, 0.996, sd) * uSunBoost + pow(sd, 12.0) * (uSunBoost * 0.14));
          // Subtle horizon cloud ribbon specular reflection for glossy car curves
          float band = smoothstep(0.02, 0.16, y) * (1.0 - smoothstep(0.22, 0.44, y));
          col += mix(vec3(0.0), vec3(0.9, 0.94, 1.0) * (uSunBoost * 0.055), band * (0.5 + 0.5 * sin(vD.x * 7.0 + vD.z * 5.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    const dome = new THREE.Mesh(domeGeo, domeMat)
    envScene.add(dome)

    // Crisp overhead & side automotive specular highlight cards
    const cardGeo = new THREE.PlaneGeometry(18, 5)
    const cardMat = new THREE.MeshBasicMaterial({
      color: isNight ? new THREE.Color('#66b8ff').multiplyScalar(1.6) : new THREE.Color('#fffaf0').multiplyScalar(1.9),
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    const card1 = new THREE.Mesh(cardGeo, cardMat)
    card1.position.set(14, 18, -16)
    card1.lookAt(0, 0, 0)
    const card2 = new THREE.Mesh(cardGeo, cardMat)
    card2.position.set(-18, 12, 14)
    card2.lookAt(0, 0, 0)
    envScene.add(card1, card2)

    const target = pmrem.fromScene(envScene, 0.02)
    domeGeo.dispose()
    domeMat.dispose()
    cardGeo.dispose()
    cardMat.dispose()
    pmrem.dispose()
    environmentMaps.set(key, target.texture)
    return target.texture
  }

  if (typeof document === 'undefined') return undefined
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace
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

export function buildScenery(scene: THREE.Scene, track: Track, shadowSize: number, gl?: THREE.WebGLRenderer): Scenery {
  const rand = rng(track.trackId === 'candy-island' ? 20260926 : 20260926 + track.trackId.length * 733)
  const field = new RoadField(track)
  const safeLakes = CANDIDATE_LAKES.filter(l => field.query(l.x, l.z, 6).d > l.r * 1.45 + 14)
  const isNight = track.trackId === 'cat-kingdom'
  const skyTint = new THREE.Color(track.palette.sky)
  const skyTop = isNight ? new THREE.Color('#070d20') : skyTint.clone().lerp(new THREE.Color('#285ea8'), 0.62)
  const skyMid = isNight ? new THREE.Color('#132142') : skyTint.clone().lerp(new THREE.Color('#8ec5e2'), 0.45)
  const skyHorizon = isNight ? new THREE.Color('#283f6a') : skyTint.clone().lerp(new THREE.Color('#ffe2be'), 0.48)
  const sunTint = isNight ? new THREE.Color('#d8eaff') : new THREE.Color('#fff2d4')
  const hasUploadedEnvironment = addUploadedEnvironment(scene, track, field)

  scene.fog = new THREE.Fog(isNight ? '#1b2c4e' : skyHorizon.clone().lerp(skyMid, 0.45), hasUploadedEnvironment ? 230 : 210, hasUploadedEnvironment ? 1020 : 820)
  scene.background = new THREE.Color(isNight ? '#142240' : skyMid)
  const reflections = makeEnvironmentMap(track.palette.sky, track.palette.ground, isNight, gl)
  if (reflections) {
    scene.environment = reflections
    scene.environmentIntensity = isNight ? 0.72 : 0.78
  }
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSun: { value: new THREE.Vector3(0.45, isNight ? 0.42 : 0.36, -0.8).normalize() },
      uTop: { value: skyTop },
      uMid: { value: skyMid },
      uHorizon: { value: skyHorizon },
      uSunColor: { value: sunTint },
      uNight: { value: isNight ? 1.0 : 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSun;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform float uNight;
      uniform float uTime;

      float hash3(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise2(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.25, 1.0);
        // Rayleigh-inspired vertical atmosphere gradient with crisp horizon airmass glow
        vec3 col = mix(uHorizon, uMid, pow(smoothstep(-0.02, 0.34, h), 0.78));
        col = mix(col, uTop, pow(smoothstep(0.18, 0.96, h), 0.85));
        float horizonBand = exp(-abs(h) * 11.5);
        col = mix(col, uHorizon * mix(1.12, 0.92, uNight), horizonBand * 0.42);

        // Mie forward scattering + solar disc & corona
        float s = max(dot(d, normalize(uSun)), 0.0);
        if (uNight > 0.5) {
          float moonDisc = smoothstep(0.9978, 0.9988, s);
          float moonHalo = pow(s, 18.0) * 0.22 + pow(s, 5.0) * 0.06;
          col += uSunColor * (moonDisc * 1.45 + moonHalo);
          vec3 cell = floor(d * 195.0);
          float hStar = hash3(cell);
          float twinkle = 0.78 + 0.22 * sin(uTime * 2.4 + hStar * 80.0);
          float star = step(0.9935, hStar) * smoothstep(0.08, 0.38, h) * twinkle;
          col += mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.94, 0.82), fract(hStar * 37.0)) * star * 0.95;
        } else {
          float mieWide = pow(s, 4.0) * 0.16;
          float mieTight = pow(s, 36.0) * 0.34;
          float sunCorona = pow(s, 280.0) * 0.95;
          float sunDisc = smoothstep(0.9982, 0.9992, s) * 2.4;
          float lowHorizonGlow = (1.0 - smoothstep(0.0, 0.35, h)) * pow(s, 2.2) * 0.22;
          col += uSunColor * (mieWide + mieTight + sunCorona + sunDisc + lowHorizonGlow);
        }

        // High-altitude drifting procedural cirrus & cumulus-horizon wisps
        if (d.y > 0.035) {
          vec2 skyUv = d.xz / (d.y + 0.16);
          vec2 drift = vec2(uTime * 0.008, uTime * 0.003);
          float n1 = fbm2(skyUv * 0.52 + drift);
          float n2 = fbm2(skyUv * 1.18 - drift * 1.4 + vec2(n1 * 0.65));
          float wisp = smoothstep(0.50, 0.84, n1 * 0.62 + n2 * 0.38);
          float fade = smoothstep(0.035, 0.20, d.y) * (1.0 - smoothstep(0.72, 0.98, d.y));
          vec3 cloudLit = mix(vec3(0.96, 0.97, 0.99), uSunColor * 1.15, pow(s, 3.0) * 0.65);
          vec3 cloudShade = mix(uMid * 0.92, vec3(0.16, 0.23, 0.38), uNight);
          vec3 cloudCol = mix(cloudShade, cloudLit, mix(smoothstep(0.35, 0.85, n2), 0.18, uNight));
          col = mix(col, cloudCol, wisp * fade * mix(0.42, 0.16, uNight));
        }

        // Clean earth-tinted underside below horizon so no hard dark void peeks through
        if (h < 0.0) {
          col = mix(col, uHorizon * 0.55, smoothstep(0.0, -0.18, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(950, 48, 24), skyMat)
  sky.renderOrder = -10
  scene.add(sky)

  const hemi = new THREE.HemisphereLight(isNight ? '#8fb8f5' : '#d4e6f5', isNight ? '#1f2b3d' : '#585245', isNight ? 0.82 : 0.78)
  scene.add(hemi)
  const ambient = new THREE.AmbientLight(isNight ? '#6984b0' : '#dde3e8', isNight ? 0.28 : 0.18)
  scene.add(ambient)
  const sun = new THREE.DirectionalLight(isNight ? '#d6e6ff' : '#fff2dc', isNight ? 2.1 : 2.95)
  sun.castShadow = true
  const sc = sun.shadow.camera
  sc.left = sc.bottom = -58
  sc.right = sc.top = 58
  sc.near = 8
  sc.far = 240
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.032
  sun.shadow.radius = 2.5
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  const sunDir = new THREE.Vector3(0.45, 0.72, -0.58).normalize()
  const startFocus = track.main.at(0).pos
  sun.position.copy(startFocus).addScaledVector(sunDir, 110)
  sun.target.position.copy(startFocus)
  scene.add(sun, sun.target)
  const rim = new THREE.DirectionalLight(isNight ? '#6cb6ff' : '#b8d0e8', isNight ? 0.52 : 0.42)
  rim.position.set(-0.6, 0.45, 0.8)
  scene.add(rim)

  const srSample = track.main.at(track.length - 60)
  const showroomSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const showroomGroundY = srSample.pos.y - 0.12

  const X0 = -490
  const X1 = 490
  const Z0 = -460
  const Z1 = 460
  const cell = 3.8
  const nx = Math.ceil((X1 - X0) / cell)
  const nz = Math.ceil((Z1 - Z0) / cell)
  const heights = new Float32Array((nx + 1) * (nz + 1))
  const isUrbanTrack = track.trackId === 'pet-city' || track.trackId === 'cat-kingdom'
  const heightAt = (x: number, z: number) => {
    const hillAmp = isUrbanTrack ? 8.5 : hasUploadedEnvironment ? 11.5 : 17.5
    let h = fbm(x * 0.011, z * 0.011) * hillAmp - 3.2 + fbm(x * 0.048 + 7, z * 0.048) * (isUrbanTrack ? 1.0 : 2.4)
    const rad = Math.hypot(x * 0.9, z)
    h += THREE.MathUtils.smoothstep(rad, 275, 460) * (isUrbanTrack ? 18 : 34)
    for (const l of safeLakes) {
      const d = Math.hypot(x - l.x, z - l.z)
      h = Math.min(h, THREE.MathUtils.lerp(-3.2, h, THREE.MathUtils.smoothstep(d, l.r * 0.55, l.r * 1.45)))
    }
    const road = field.query(x, z, 5)
    if (road.d <= 0.4) {
      // Always stay cleanly beneath the asphalt ribbon so terrain never pokes through the racing line.
      h = road.y - 0.65
    } else if (road.d < 46) {
      // Hug the roadbed apron closely at d=0.4..4.5, then sweep smoothly into natural surrounding terrain.
      const isOverpass = isUrbanTrack && road.y > 4.0
      if (isOverpass) {
        const k = THREE.MathUtils.smoothstep(road.d, 2.0, 26)
        h = THREE.MathUtils.lerp(Math.min(road.y - 4.8, 0.2), h, k)
      } else {
        const vergeY = road.y - 0.26
        const k = THREE.MathUtils.smoothstep(road.d, 3.2, 38)
        const target = Math.max(h, road.y - 8.5)
        h = THREE.MathUtils.lerp(vergeY, target, k)
        // Never allow terrain right outside the barrier to rise steeply higher than the top of the guardrail.
        if (road.d < 12) {
          h = Math.min(h, road.y + Math.max(0, road.d - 4.0) * 0.32)
        }
      }
    }
    const srDist = Math.hypot(x - showroomSpot.x, z - showroomSpot.z)
    if (srDist < 24) {
      const sk = THREE.MathUtils.smoothstep(srDist, 12, 24)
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
  const vergeTone = new THREE.Color(
    track.trackId === 'pet-city' ? '#6d747b'
      : track.trackId === 'cat-kingdom' ? '#303949'
        : track.trackId === 'dog-park' ? '#60614f'
          : track.trackId === 'candy-island' ? '#405d38'
            : track.trackId === 'volcano-rush' ? '#48302c'
              : '#3e5230',
  )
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
    if (mh > 14) tmpC.lerp(crestTone, THREE.MathUtils.clamp((mh - 14) / 9, 0, 0.85))
    // Blend a natural biome-matched roadside transition skirt so track aprons melt seamlessly into the world.
    const rd = field.query(mx, mz, 2).d
    if (rd < 16) {
      const vb = 1 - THREE.MathUtils.smoothstep(rd, isUrbanTrack ? 5.5 : 1.8, isUrbanTrack ? 16 : 12.5)
      tmpC.lerp(vergeTone, vb * (isUrbanTrack ? 0.88 : 0.62))
    }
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
  // Always keep our continuous valley terrain active (including beneath uploaded GLB mountain models)
  // so hiding baked GLB road strips never leaves empty void holes around the racing track.
  scene.add(terrain)

  // Deep wide world base floor so no sky underside void can ever peek through far beyond terrain edges.
  const underTexture = meadowSurface()
  if (underTexture) underTexture.repeat.set(42, 42)
  const under = new THREE.Mesh(
    new THREE.PlaneGeometry(3400, 3400),
    new THREE.MeshStandardMaterial({
      color: track.trackId === 'cat-kingdom' ? '#132234' : track.palette.ground,
      map: underTexture,
      roughness: 0.98,
      metalness: 0,
    }),
  )
  under.rotation.x = -Math.PI / 2
  under.position.y = -5.4
  under.receiveShadow = true
  scene.add(under)

  // Seamless 360-degree sculpted horizon amphitheater tailored to each circuit's biome.
  buildHorizonRing(scene, track, rand)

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
    scene.add(w)
    waters.push(w)
  }

  const pastel = ['#ff6fa8', '#ffb347', '#7fd9ff', '#b58cff', '#ffe066', '#6ff0b0', '#ff8a7a'].map(c => new THREE.Color(c))
  const clouds = new THREE.Group()
  const cloudMat = new THREE.MeshBasicMaterial({
    map: softParticleTexture(),
    color: track.trackId === 'volcano-rush' ? '#d8a690' : '#ffffff',
    transparent: true,
    opacity: isNight ? 0.16 : 0.34,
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
    c.position.set(-340 + rand() * 680, 96 + rand() * 55, -360 + rand() * 500)
    c.userData.speed = 1.2 + rand() * 1.8
    clouds.add(c)
  }
  scene.add(clouds)

  // Full world biome structures, close-in roadside flora verges, nature kits, and hero landmark on ALL 6 maps.
  buildThemeProps(scene, track, rand, heightAt, field, safeLakes)
  buildRoadsideVerge(scene, track, rand, heightAt, field, safeLakes)
  buildNatureKit(scene, track, rand, heightAt, field, safeLakes)
  const particles = buildBiomeParticles(scene, track, rand)
  buildThemeLandmark(scene, track, field, heightAt)

  // Sleek FIA-style carbon-fiber & brushed-steel start/finish gantry spanning cleanly outside both walls.
  const gantry = new THREE.Group()
  const s0 = track.main.at(0)
  const startYaw = Math.atan2(s0.tan.x, s0.tan.z)
  gantry.position.copy(s0.pos)
  gantry.rotation.y = startYaw

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: '#c4cdd6',
    metalness: 0.82,
    roughness: 0.28,
    clearcoat: 0.25,
    envMapIntensity: 1.35,
  })
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: '#181e27',
    metalness: 0.42,
    roughness: 0.32,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.25,
  })
  const footingMat = new THREE.MeshStandardMaterial({ color: '#474f59', roughness: 0.88, metalness: 0.05 })
  const accentStripMat = new THREE.MeshStandardMaterial({
    color: track.palette.kerbA,
    emissive: track.palette.kerbA,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.2,
  })

  const halfSpan = WALL + 2.35
  const gantryH = 9.4
  const chordGeo = new THREE.CylinderGeometry(0.14, 0.16, gantryH, 10)
  const braceGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.35, 6)
  for (const side of [-1, 1]) {
    const tx = side * halfSpan
    // Concrete structural plinth well outside the guardrail
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.9), footingMat)
    base.position.set(tx, 0.35, 0)
    base.castShadow = base.receiveShadow = true
    gantry.add(base)
    // Four vertical corner steel truss chords
    for (const dx of [-0.36, 0.36]) {
      for (const dz of [-0.52, 0.52]) {
        const chord = new THREE.Mesh(chordGeo, steelMat)
        chord.position.set(tx + dx, gantryH * 0.5 + 0.4, dz)
        chord.castShadow = true
        gantry.add(chord)
      }
    }
    // Horizontal collar rings & cross-bracing
    for (let y = 2.0; y <= gantryH - 0.8; y += 2.2) {
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 1.22), carbonMat)
      collar.position.set(tx, y, 0)
      gantry.add(collar)
      const diag = new THREE.Mesh(braceGeo, steelMat)
      diag.position.set(tx + side * 0.36, y - 1.1, 0)
      diag.rotation.x = 0.68
      gantry.add(diag)
    }
    // Sleek beacon cap atop each tower
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 1.45), accentStripMat)
    cap.position.set(tx, gantryH + 0.55, 0)
    gantry.add(cap)
  }

  // Main overhead truss bridge + metallic fascia board
  const fullSpan = halfSpan * 2 + 1.1
  const beamGeo = new THREE.BoxGeometry(fullSpan, 0.32, 1.38)
  const lowerBeam = new THREE.Mesh(beamGeo, steelMat)
  lowerBeam.position.set(0, gantryH - 1.55, 0)
  lowerBeam.castShadow = true
  const upperBeam = new THREE.Mesh(beamGeo, steelMat)
  upperBeam.position.set(0, gantryH + 0.38, 0)
  upperBeam.castShadow = true
  gantry.add(lowerBeam, upperBeam)

  const bannerTex = bannerTexture(track.palette.kerbA)
  const bannerFace = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.34,
    metalness: 0.22,
    envMapIntensity: 1.05,
  })
  const banner = new THREE.Mesh(new THREE.BoxGeometry(fullSpan - 0.8, 1.78, 0.92), [
    carbonMat,
    carbonMat,
    carbonMat,
    carbonMat,
    bannerFace,
    bannerFace,
  ])
  banner.position.set(0, gantryH - 0.58, 0)
  banner.castShadow = banner.receiveShadow = true
  gantry.add(banner)

  // Suspended FIA-style dark carbon start-light pod housing with recessed anti-glare hoods
  const lightBarY = gantryH - 2.38
  const podHousing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 0.72), carbonMat)
  podHousing.position.set(0, lightBarY, -0.35)
  podHousing.castShadow = true
  gantry.add(podHousing)
  for (const sx of [-2.4, 2.4]) {
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 8), steelMat)
    hanger.position.set(sx, lightBarY + 0.65, -0.35)
    gantry.add(hanger)
  }

  const startLights: THREE.Mesh[] = []
  const hoodGeo = new THREE.CylinderGeometry(0.37, 0.39, 0.26, 20, 1, true)
  hoodGeo.rotateX(Math.PI / 2)
  const hoodMat = carbonMat.clone()
  hoodMat.side = THREE.DoubleSide
  const backRimGeo = new THREE.CircleGeometry(0.35, 20)
  const lensGeo = new THREE.CircleGeometry(0.29, 20)
  for (let i = 0; i < 3; i += 1) {
    const lx = (i - 1) * 1.9
    const hood = new THREE.Mesh(hoodGeo, hoodMat)
    hood.position.set(lx, lightBarY, -0.78)
    const rim = new THREE.Mesh(backRimGeo, new THREE.MeshStandardMaterial({ color: '#0b0e14', roughness: 0.6, metalness: 0.3 }))
    rim.position.set(lx, lightBarY, -0.715)
    rim.rotation.y = Math.PI
    const lens = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: '#2b181b', toneMapped: false }))
    lens.position.set(lx, lightBarY, -0.73)
    lens.rotation.y = Math.PI
    gantry.add(hood, rim, lens)
    startLights.push(lens)
  }
  // Subtle recessed red/white safety end-markers on housing flanks
  const markerGeo = new THREE.BoxGeometry(0.28, 0.56, 0.06)
  for (const sx of [-3.1, 3.1]) {
    const mk = new THREE.Mesh(markerGeo, accentStripMat)
    mk.position.set(sx, lightBarY, -0.72)
    gantry.add(mk)
  }
  scene.add(gantry)

  // Three sleek illuminated Grand Prix sector arches (25%, 50%, 75%) seated cleanly OUTSIDE both guardrails.
  const sectorColors = ['#42f2d8', '#ffd84d', '#ff5fa2']
  const archSpan = WALL + 2.45
  for (let si = 0; si < 3; si += 1) {
    const frac = (si + 1) * 0.25
    const ss = track.main.at(track.length * frac)
    // Verify both footings stay cleanly outside the shortcut and adjacent bends.
    const leftF = ss.pos.clone().addScaledVector(ss.right, -archSpan)
    const rightF = ss.pos.clone().addScaledVector(ss.right, archSpan)
    if (field.query(leftF.x, leftF.z, 3).d < 1.1 || field.query(rightF.x, rightF.z, 3).d < 1.1) continue
    const arch = new THREE.Group()
    arch.position.copy(ss.pos)
    arch.rotation.y = Math.atan2(ss.tan.x, ss.tan.z)
    const glowMat = new THREE.MeshBasicMaterial({
      color: sectorColors[si],
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    })
    const ringArch = new THREE.Mesh(new THREE.TorusGeometry(archSpan, 0.14, 10, 36, Math.PI), glowMat)
    ringArch.position.y = 0.2
    const frameArch = new THREE.Mesh(new THREE.TorusGeometry(archSpan + 0.28, 0.22, 10, 36, Math.PI), carbonMat)
    frameArch.position.y = 0.2
    arch.add(frameArch, ringArch)
    for (const sgn of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.8, 1.45), footingMat)
      base.position.set(sgn * (archSpan + 0.22), -0.6, 0)
      base.castShadow = base.receiveShadow = true
      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 1.6), steelMat)
      collar.position.set(sgn * (archSpan + 0.22), 1.32, 0)
      arch.add(base, collar)
    }
    scene.add(arch)
  }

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

  const fanTmp = new THREE.Matrix4()

  return {
    sun,
    hemi,
    ambient,
    rim,
    skyMat,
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
      skyMat.uniforms.uTime.value = time
      for (const c of clouds.children) {
        c.position.x += c.userData.speed * dt
        if (c.position.x > 340) c.position.x = -340
      }
      if (fans.base.length > 0) {
        for (let i = 0; i < fans.base.length; i += 1) {
          const hop = Math.max(0, Math.sin(time * 7 + fans.phase[i])) * 0.35
          fanTmp.copy(fans.base[i])
          fanTmp.elements[13] += hop
          fans.mesh.setMatrixAt(i, fanTmp)
        }
        fans.mesh.instanceMatrix.needsUpdate = true
      }
      if (particles) updateParticles(particles, time, dt, focus)
    },
  }
}

/** Prepared nature-kit and racing-kit props by model name, filled once by main.ts before any track is built. */
const natureKit = new Map<string, PreparedKit>()
const racingKit = new Map<string, PreparedKit>()

export function setNatureKit(models: Record<string, THREE.Object3D>): void {
  natureKit.clear()
  for (const [name, root] of Object.entries(models)) natureKit.set(name, prepareKit(root, name))
}

export function setRacingKit(models: Record<string, THREE.Object3D>): void {
  racingKit.clear()
  for (const [name, root] of Object.entries(models)) racingKit.set(name, prepareKit(root, name))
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

/** Checks center, 4 rotated corners & 4 edge midpoints so zero 3D props ever clip over the guardrail or shortcut. */
function canPlaceFootprint(
  field: RoadField,
  srSpot: THREE.Vector3,
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  yaw: number,
  margin: number,
): boolean {
  if (Math.hypot(x - srSpot.x, z - srSpot.z) < Math.max(halfX, halfZ) + 18) return false
  if (field.query(x, z, 5).d < margin) return false
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const checks: [number, number][] = [
    [-halfX, -halfZ], [halfX, -halfZ], [-halfX, halfZ], [halfX, halfZ],
    [0, -halfZ], [0, halfZ], [-halfX, 0], [halfX, 0],
  ]
  for (const [lx, lz] of checks) {
    const wx = x + lx * c + lz * s
    const wz = z - lx * s + lz * c
    if (field.query(wx, wz, 4).d < margin) return false
  }
  return true
}

function buildRacingSetPieces(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  field: RoadField,
  _hasUploadedEnvironment: boolean,
  heightAt: (x: number, z: number) => number,
  fans: { mesh: THREE.InstancedMesh; base: THREE.Matrix4[]; phase: number[] },
  pastel: THREE.Color[],
  lampBulbs: THREE.Mesh[],
): void {
  const groundY = (x: number, z: number, fallback: number) => Math.max(fallback - 0.85, heightAt(x, z) - 0.08)
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const padMat = new THREE.MeshStandardMaterial({
    color: track.trackId === 'cat-kingdom' ? '#2c3444' : track.trackId === 'volcano-rush' ? '#33292b' : '#586069',
    roughness: 0.9,
    metalness: 0.04,
  })
  const addFoundationPad = (x: number, y: number, z: number, w: number, d: number, yaw: number) => {
    const padH = 4.4
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, padH, d + 1.8), padMat)
    pad.position.set(x, y - padH * 0.5 + 0.06, z)
    pad.rotation.y = yaw
    pad.receiveShadow = true
    scene.add(pad)
  }

  const standChoices = [
    racingKit.get('grandStandCovered'),
    racingKit.get('grandStandAwning'),
    racingKit.get('grandStand'),
    racingKit.get('grandStandCoveredRound'),
  ].filter((k): k is PreparedKit => !!k)
  const bleacherMat = new THREE.MeshStandardMaterial({ color: '#485158', roughness: 0.82, metalness: 0.12 })
  let fanCount = 0
  const standSlots: readonly [number, number][] = [
    [-42, 1], [-88, 1], [36, 1], [86, 1],
    [track.length * 0.2, -1], [track.length * 0.42, -1],
    [track.length * 0.6, 1], [track.length * 0.78, 1],
  ]
  for (const [idx, [sAt, side]] of standSlots.entries()) {
    const smp = track.main.at(sAt)
    const standKit = standChoices.length ? standChoices[idx % standChoices.length] : undefined
    const standScale = 19.5
    const halfX = standKit ? (standKit.size.x * standScale) * 0.5 : 11
    const halfZ = standKit ? (standKit.size.z * standScale) * 0.5 : 4.2
    const offset = WALL + Math.max(halfX, halfZ) * 0.92 + 3.6
    const standPos = smp.pos.clone().addScaledVector(smp.right, side * offset)
    const faceYaw = Math.atan2(smp.pos.x - standPos.x, smp.pos.z - standPos.z)
    if (!canPlaceFootprint(field, srSpot, standPos.x, standPos.z, halfX, halfZ, faceYaw, 2.2)) continue
    standPos.y = groundY(standPos.x, standPos.z, smp.pos.y)
    if (standKit) {
      addFoundationPad(standPos.x, standPos.y, standPos.z, halfX * 2, halfZ * 2, faceYaw)
      const stand = instantiateKit(standKit, standScale)
      stand.position.copy(standPos)
      stand.rotation.y = faceYaw
      scene.add(stand)
    } else {
      const yaw = Math.atan2(smp.tan.x, smp.tan.z)
      for (let row = 0; row < 3; row += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 2.2), bleacherMat)
        step.position.copy(smp.pos).addScaledVector(smp.right, side * (WALL + 5.2 + row * 2.2))
        step.scale.y = 1 + row
        step.position.y = smp.pos.y + (1 + row) * 0.5
        step.rotation.y = yaw
        step.castShadow = step.receiveShadow = true
        scene.add(step)
      }
    }
    for (let row = 0; row < 3; row += 1) {
      for (let k = 0; k < 5 && fanCount < 60; k += 1) {
        const p = smp.pos.clone()
          .addScaledVector(smp.right, side * (offset - halfZ * 0.35 + row * 1.9))
          .addScaledVector(smp.tan, (k - 2) * 2.8 + (rand() - 0.5) * 0.6)
        if (field.query(p.x, p.z, 3).d < 2.2) continue
        p.y = standPos.y + (1.4 + row * 0.9)
        const mm = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, faceYaw, 0)), new THREE.Vector3(1, 1, 1))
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
  if (fanCount > 0) scene.add(fans.mesh)

  // Full pit-lane complex + race-control office + paddock show cars cleanly along the start/finish paddock.
  const pitKeys = ['pitsGarageCorner', 'pitsGarage', 'pitsOffice', 'pitsGarage', 'pitsOfficeRoof']
  const carKeys = ['raceCarRed', 'raceCarWhite', 'sedan-premium', 'raceCarOrange', 'raceCarGreen']
  for (let i = 0; i < pitKeys.length; i += 1) {
    const pitKit = racingKit.get(pitKeys[i]) ?? racingKit.get('pitsGarage')
    if (!pitKit) continue
    const pitScale = 14.0
    const halfX = pitKit.size.x * pitScale * 0.5
    const halfZ = pitKit.size.z * pitScale * 0.5
    const smp = track.main.at(track.length - 152 + i * 16.5)
    const offset = WALL + Math.max(halfX, halfZ) + 4.8
    const pos = smp.pos.clone().addScaledVector(smp.right, -offset)
    const faceYaw = Math.atan2(smp.pos.x - pos.x, smp.pos.z - pos.z)
    if (!canPlaceFootprint(field, srSpot, pos.x, pos.z, halfX, halfZ, faceYaw, 2.4)) continue
    pos.y = groundY(pos.x, pos.z, smp.pos.y)
    addFoundationPad(pos.x, pos.y, pos.z, halfX * 2 + 1.5, halfZ * 2 + 4.0, faceYaw)
    const pit = instantiateKit(pitKit, pitScale)
    pit.position.copy(pos)
    pit.rotation.y = faceYaw
    scene.add(pit)
    const carKit = racingKit.get(carKeys[i % carKeys.length])
    if (carKit) {
      const carScale = 3.2
      const carPos = smp.pos.clone().addScaledVector(smp.right, -(WALL + 3.8))
      const carYaw = Math.atan2(smp.tan.x, smp.tan.z) + (i % 2 ? 0.1 : -0.1)
      if (canPlaceFootprint(field, srSpot, carPos.x, carPos.z, carKit.size.x * carScale * 0.5, carKit.size.z * carScale * 0.5, carYaw, 1.8)) {
        carPos.y = groundY(carPos.x, carPos.z, smp.pos.y)
        const car = instantiateKit(carKit, carScale)
        car.position.copy(carPos)
        car.rotation.y = carYaw
        scene.add(car)
      }
    }
  }

  // Periodic overhead sector gantries ONLY on straight, low-curvature segments with legs guaranteed outside both walls.
  const sectorGantry = racingKit.get('overheadRoundColored') ?? racingKit.get('overhead')
  if (sectorGantry) {
    const legSpanX = Math.max(0.75, sectorGantry.size.x)
    const gantryScale = ((WALL + 3.2) * 2) / legSpanX
    const halfSpan = (sectorGantry.size.x * gantryScale) * 0.48
    for (const frac of [0.36, 0.64]) {
      const s = track.length * frac
      const smp = track.main.at(s)
      const prev = track.main.at(s - 12)
      const next = track.main.at(s + 12)
      if (prev.tan.dot(next.tan) < 0.92) continue
      const pL = smp.pos.clone().addScaledVector(smp.right, -halfSpan)
      const pR = smp.pos.clone().addScaledVector(smp.right, halfSpan)
      if (field.query(pL.x, pL.z, 3).d < 1.6 || field.query(pR.x, pR.z, 3).d < 1.6) continue
      const g = instantiateKit(sectorGantry, gantryScale)
      g.position.copy(smp.pos)
      g.position.y -= 0.35
      g.rotation.y = Math.atan2(smp.tan.x, smp.tan.z)
      scene.add(g)
    }
  }

  // Trackside lighting poles cleanly outside the guardrail.
  const isHighway = track.trackId === 'cat-kingdom' || track.trackId === 'pet-city'
  const lampKey = isHighway ? 'lightPostModern' : 'lightPostLarge'
  const lampKit = racingKit.get(lampKey) ?? racingKit.get('lightPostModern')
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: track.trackId === 'cat-kingdom' ? '#8ce8ff' : '#fff0b8', toneMapped: false })
  if (lampKit) {
    const stride = isHighway ? 38 : 62
    let lampIdx = 0
    for (let s = 32; s < track.length - 42; s += stride, lampIdx += 1) {
      const smp = track.main.at(s)
      const side = lampIdx % 2 === 0 ? 1 : -1
      const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 2.6))
      if (field.query(pos.x, pos.z, 4).d < 1.9 || Math.hypot(pos.x - srSpot.x, pos.z - srSpot.z) < 20) continue
      pos.y = groundY(pos.x, pos.z, smp.pos.y)
      const lamp = instantiateKit(lampKit, 11.2)
      lamp.position.copy(pos)
      lamp.rotation.y = Math.atan2(smp.pos.x - pos.x, smp.pos.z - pos.z)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lampGlowMat)
      bulb.position.copy(pos).add(new THREE.Vector3(0, 9.6, 0)).addScaledVector(smp.right, -side * 1.1)
      bulb.visible = isHighway && track.trackId === 'cat-kingdom'
      lampBulbs.push(bulb)
      scene.add(bulb)
      scene.add(lamp)
    }
  }

  // Trackside safety barriers (auto-oriented parallel to track!), broadcast cameras, banners, billboards & hospitality tents.
  let stepIdx = 0
  const cycle = [
    'barrierRed',
    'bannerTowerRed',
    'camera_exclusive',
    'billboardDouble_exclusive',
    'railDouble',
    'tentRoofDouble',
    'flagCheckers',
    'radarEquipment',
    'barrierWhite',
    'fenceStraight',
    'bannerTowerGreen',
    'billboardLow',
  ]
  for (let s = 48; s < track.length - 68; s += 46, stepIdx += 1) {
    const smp = track.main.at(s)
    const side = stepIdx % 2 === 0 ? 1 : -1
    const key = cycle[stepIdx % cycle.length]
    const kit = racingKit.get(key)
    if (!kit) continue
    const isRail = key === 'barrierRed' || key === 'barrierWhite' || key === 'railDouble' || key === 'fenceStraight'
    const size =
      key === 'flagCheckers' ? 6.4
        : key === 'camera_exclusive' ? 6.2
          : key === 'radarEquipment' ? 7.4
            : key === 'tentRoofDouble' ? 9.8
              : isRail ? 7.6
                : key.includes('billboard') ? 9.6
                  : 10.8
    const tangentYaw = Math.atan2(smp.tan.x, smp.tan.z)
    // Auto-detect each GLB's long horizontal axis so barriers & fences ALWAYS run parallel to the track wall (never poking into it!).
    const longAlongX = kit.size.x >= kit.size.z
    const yaw = isRail
      ? (longAlongX ? tangentYaw + Math.PI / 2 : tangentYaw)
      : Math.atan2(-smp.right.x * side, -smp.right.z * side)
    const halfX = (kit.size.x * size) * 0.5
    const halfZ = (kit.size.z * size) * 0.5
    // Depth perpendicular to the guardrail in world space after rotation.
    const perpHalf = isRail
      ? Math.min(halfX, halfZ)
      : (key.includes('billboard') ? Math.min(halfX, halfZ) : Math.max(halfX, halfZ))
    const extraGap = isRail ? 1.8 : key === 'tentRoofDouble' ? 4.4 : key.includes('billboard') ? 3.2 : 2.8
    const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + perpHalf + extraGap))
    if (!canPlaceFootprint(field, srSpot, pos.x, pos.z, halfX, halfZ, yaw, isRail ? 1.2 : 2.1)) continue
    pos.y = groundY(pos.x, pos.z, smp.pos.y)
    if (key === 'tentRoofDouble') addFoundationPad(pos.x, pos.y, pos.z, halfX * 2, halfZ * 2, yaw)
    const mesh = instantiateKit(kit, size)
    mesh.position.copy(pos)
    mesh.rotation.y = yaw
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
  'candy-island': { count: 960, minRoad: 10, maxRoad: 220, items: [
    { model: 'STOak1', size: [7.5, 11.5], weight: 2, shadow: true, sway: true },
    { model: 'STOak2', size: [7.5, 11.5], weight: 2, shadow: true, sway: true },
    { model: 'STWillow1', size: [8, 12], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_1', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_5', size: [7, 10.5], weight: 1, shadow: true, sway: true },
    { model: 'mega-Mushroom_Common', size: [5.5, 11], weight: 3, shadow: true },
    { model: 'mega-Mushroom_Laetiporus', size: [4.5, 9], weight: 2, shadow: true },
    { model: 'mega-Mushroom_Common', size: [1.3, 2.5], weight: 4 },
    { model: 'mega-Mushroom_Laetiporus', size: [1.2, 2.2], weight: 3 },
    { model: 'mushroom_redGroup', size: [1.2, 2.1], weight: 3 },
    { model: 'mushroom_tanGroup', size: [1.2, 2.0], weight: 3 },
    { model: 'mega-Fern_1', size: [1.6, 2.8], weight: 3, sway: true },
    { model: 'mega-Bush_Common', size: [2.0, 3.0], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [2.0, 3.0], weight: 2, sway: true },
    { model: 'mega-Flower_3_Group', size: [1.0, 1.5], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [1.0, 1.5], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Short', size: [1.0, 1.6], weight: 3, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1.2, 2.0], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [1.0, 1.5], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_1', size: [2.4, 4.2], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_2', size: [2.4, 4.2], weight: 2, shadow: true },
    { model: 'rock_largeA', size: [3.4, 5.8], weight: 1, shadow: true },
    { model: 'mega-Pebble_Round_1', size: [1.0, 1.6], weight: 1 },
  ] },
  'pet-city': { count: 760, minRoad: 10, maxRoad: 210, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 1, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.9, 1.3], weight: 2, sway: true },
    { model: 'STColumnar1', size: [7, 10.5], weight: 4, shadow: true, sway: true },
    { model: 'STColumnar2', size: [7, 10.5], weight: 4, shadow: true, sway: true },
    { model: 'plant_bushSmall', size: [1.6, 2.3], weight: 3, sway: true },
    { model: 'plant_bush', size: [1.9, 2.7], weight: 2, sway: true },
    { model: 'flower_redA', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'flower_yellowB', size: [0.8, 1.2], weight: 2, sway: true },
    { model: 'mega-CommonTree_1', size: [7, 10.5], weight: 3, shadow: true, sway: true },
    { model: 'mega-CommonTree_2', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-Bush_Common', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_2', size: [1.8, 3.2], weight: 1, shadow: true },
  ] },
  'dog-park': { count: 980, minRoad: 10, maxRoad: 220, items: [
    { model: 'mega-Grass_Common_Short', size: [1.0, 1.5], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1.2, 1.8], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.3, 2.0], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.5, 2.5], weight: 2, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'STPine1', size: [8.5, 13.5], weight: 4, shadow: true, sway: true },
    { model: 'STPine2', size: [8.5, 13.5], weight: 3, shadow: true, sway: true },
    { model: 'STOak1', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_1', size: [8, 13], weight: 3, shadow: true, sway: true },
    { model: 'mega-Pine_2', size: [8, 12.5], weight: 3, shadow: true, sway: true },
    { model: 'tree_pineTallA', size: [8.5, 13], weight: 2, shadow: true, sway: true },
    { model: 'tree_oak', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'mega-CommonTree_3', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'plant_bushLarge', size: [2.2, 3.2], weight: 2, sway: true },
    { model: 'mega-Bush_Common_Flowers', size: [2.2, 3.2], weight: 2, sway: true },
    { model: 'stump_round', size: [1.3, 1.9], weight: 1 },
    { model: 'mega-Rock_Medium_2', size: [2.4, 4.2], weight: 3, shadow: true },
    { model: 'rock_largeB', size: [3.5, 6.2], weight: 2, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [1.0, 1.6], weight: 1 },
  ] },
  'cat-kingdom': { count: 780, minRoad: 10, maxRoad: 220, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Grass_Common_Tall', size: [1, 1.6], weight: 1, sway: true },
    { model: 'mega-Clover_1', size: [0.8, 1.2], weight: 1, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'STPine1', size: [8, 12.5], weight: 3, shadow: true, sway: true },
    { model: 'STPine2', size: [8, 12.5], weight: 3, shadow: true, sway: true },
    { model: 'STPine3', size: [8, 12.5], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineRoundA', size: [7, 10], weight: 2, shadow: true, sway: true },
    { model: 'tree_pineTallA', size: [9, 13], weight: 2, shadow: true, sway: true },
    { model: 'plant_bushDetailed', size: [1.8, 2.6], weight: 2, sway: true },
    { model: 'mega-Pine_1', size: [8, 12], weight: 3, shadow: true, sway: true },
    { model: 'mega-Pine_2', size: [8, 12], weight: 3, shadow: true, sway: true },
    { model: 'mega-Pine_3', size: [7.5, 11], weight: 2, shadow: true, sway: true },
    { model: 'mega-Pine_4', size: [7, 10.5], weight: 2, shadow: true, sway: true },
    { model: 'mega-Rock_Medium_1', size: [2.4, 4.0], weight: 2, shadow: true },
    { model: 'rock_largeC', size: [3.4, 5.6], weight: 1, shadow: true },
  ] },
  'jungle-chaos': { count: 1040, minRoad: 10, maxRoad: 220, items: [
    { model: 'mega-Grass_Common_Short', size: [1.0, 1.6], weight: 2, sway: true },
    { model: 'mega-Grass_Wispy_Tall', size: [1.3, 2.1], weight: 2, sway: true },
    { model: 'mega-Clover_1', size: [0.9, 1.4], weight: 2, sway: true },
    { model: 'mega-Fern_1', size: [1.8, 3.0], weight: 3, sway: true },
    { model: 'mega-Flower_3_Group', size: [0.9, 1.4], weight: 1, sway: true },
    { model: 'mega-Flower_4_Group', size: [0.9, 1.4], weight: 1, sway: true },
    { model: 'STWillow1', size: [8.5, 13], weight: 3, shadow: true, sway: true },
    { model: 'STWillow2', size: [8.5, 13], weight: 3, shadow: true, sway: true },
    { model: 'tree_palmDetailedTall', size: [10, 14.5], weight: 3, shadow: true, sway: true },
    { model: 'tree_palmTall', size: [9, 13], weight: 2, shadow: true, sway: true },
    { model: 'tree_palmBend', size: [8, 11.5], weight: 2, shadow: true, sway: true },
    { model: 'plant_flatTall', size: [2.0, 3.0], weight: 3, sway: true },
    { model: 'plant_bushLargeTriangle', size: [2.2, 3.2], weight: 2, sway: true },
    { model: 'hanging_moss', size: [2.4, 3.4], weight: 1, sway: true },
    { model: 'mega-TwistedTree_1', size: [8, 12], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_2', size: [8, 12], weight: 2, shadow: true, sway: true },
    { model: 'mega-TwistedTree_3', size: [9, 13], weight: 2, shadow: true, sway: true },
    { model: 'mega-Plant_1_Big', size: [2.0, 3.0], weight: 2, sway: true },
    { model: 'mega-Plant_7_Big', size: [2.2, 3.2], weight: 2, sway: true },
    { model: 'mega-Rock_Medium_2', size: [2.4, 4.0], weight: 2, shadow: true },
    { model: 'rock_largeD', size: [3.5, 6.0], weight: 2, shadow: true },
  ] },
  'volcano-rush': { count: 720, minRoad: 10, maxRoad: 220, items: [
    { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], weight: 1, sway: true },
    { model: 'mega-Fern_1', size: [1.4, 2.2], weight: 1, sway: true },
    { model: 'rock_largeA', size: [3.6, 6.5], weight: 3, shadow: true },
    { model: 'rock_largeB', size: [3.6, 6.5], weight: 3, shadow: true },
    { model: 'rock_largeC', size: [3.6, 6.5], weight: 3, shadow: true },
    { model: 'rock_largeD', size: [3.6, 6.5], weight: 2, shadow: true },
    { model: 'rock_tallA', size: [5.5, 10.5], weight: 3, shadow: true },
    { model: 'rock_tallB', size: [5.5, 10.5], weight: 3, shadow: true },
    { model: 'stone_tallA', size: [4.2, 7.5], weight: 2, shadow: true },
    { model: 'stone_tallB', size: [4.2, 7.5], weight: 2, shadow: true },
    { model: 'mega-DeadTree_1', size: [7, 11], weight: 2, shadow: true },
    { model: 'mega-DeadTree_2', size: [7, 11], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_1', size: [2.8, 4.8], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_2', size: [2.8, 4.8], weight: 2, shadow: true },
    { model: 'mega-Rock_Medium_3', size: [2.8, 4.8], weight: 2, shadow: true },
    { model: 'mega-Pebble_Round_2', size: [1.2, 1.9], weight: 2 },
    { model: 'mega-Pebble_Square_1', size: [1.2, 1.9], weight: 1 },
  ] },
}

/**
 * Dense, track-hugging roadside verge pass (d = 2.4..19m beyond the guardrail) eliminating bald empty
 * sides on all 6 maps. Strict RoadField checks ensure zero foliage or rocks ever touch the track.
 */
function buildRoadsideVerge(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
  safeLakes: { x: number; z: number; r: number }[],
): void {
  if (natureKit.size === 0) return
  const lowModelsByTrack: Record<TrackId, { model: string; size: [number, number]; sway?: boolean }[]> = {
    'pet-city': [
      { model: 'plant_bushSmall', size: [1.3, 2.0], sway: true },
      { model: 'mega-Bush_Common_Flowers', size: [1.4, 2.1], sway: true },
      { model: 'mega-Flower_3_Group', size: [0.9, 1.3], sway: true },
      { model: 'mega-Flower_4_Group', size: [0.9, 1.3], sway: true },
      { model: 'mega-Grass_Common_Short', size: [0.9, 1.3], sway: true },
    ],
    'dog-park': [
      { model: 'mega-Grass_Common_Tall', size: [1.1, 1.8], sway: true },
      { model: 'mega-Grass_Wispy_Tall', size: [1.2, 1.9], sway: true },
      { model: 'mega-Fern_1', size: [1.4, 2.3], sway: true },
      { model: 'mega-Flower_3_Group', size: [0.9, 1.4], sway: true },
      { model: 'mega-Bush_Common_Flowers', size: [1.6, 2.5], sway: true },
      { model: 'mega-Pebble_Round_2', size: [0.9, 1.6] },
    ],
    'cat-kingdom': [
      { model: 'plant_bushDetailed', size: [1.4, 2.1], sway: true },
      { model: 'mega-Grass_Common_Short', size: [0.9, 1.4], sway: true },
      { model: 'mega-Fern_1', size: [1.2, 2.0], sway: true },
      { model: 'mega-Pebble_Round_1', size: [0.9, 1.4] },
    ],
    'candy-island': [
      { model: 'mushroom_redGroup', size: [1.1, 2.0] },
      { model: 'mushroom_tanGroup', size: [1.1, 1.9] },
      { model: 'mega-Mushroom_Common', size: [1.2, 2.4] },
      { model: 'mega-Flower_3_Group', size: [1.0, 1.5], sway: true },
      { model: 'mega-Bush_Common_Flowers', size: [1.6, 2.5], sway: true },
      { model: 'mega-Fern_1', size: [1.4, 2.4], sway: true },
      { model: 'mega-Clover_1', size: [1.0, 1.5], sway: true },
    ],
    'jungle-chaos': [
      { model: 'mega-Fern_1', size: [1.6, 2.8], sway: true },
      { model: 'plant_flatTall', size: [1.8, 2.7], sway: true },
      { model: 'mega-Grass_Wispy_Tall', size: [1.3, 2.1], sway: true },
      { model: 'mega-Plant_1_Big', size: [1.6, 2.6], sway: true },
      { model: 'plant_bushLargeTriangle', size: [1.8, 2.8], sway: true },
    ],
    'volcano-rush': [
      { model: 'mega-Pebble_Round_2', size: [1.1, 2.0] },
      { model: 'mega-Pebble_Square_1', size: [1.2, 2.1] },
      { model: 'mega-Rock_Medium_1', size: [1.8, 3.0] },
      { model: 'mega-Rock_Medium_2', size: [1.8, 3.0] },
      { model: 'mega-Rock_Medium_3', size: [1.8, 3.0] },
    ],
  }
  const treeModelsByTrack: Record<TrackId, { model: string; size: [number, number]; sway?: boolean }[]> = {
    'pet-city': [
      { model: 'STColumnar1', size: [7.2, 9.8], sway: true },
      { model: 'STColumnar2', size: [7.2, 9.8], sway: true },
      { model: 'mega-CommonTree_1', size: [6.8, 9.2], sway: true },
    ],
    'dog-park': [
      { model: 'STPine1', size: [8.5, 13.0], sway: true },
      { model: 'STPine2', size: [8.5, 12.5], sway: true },
      { model: 'mega-Pine_1', size: [8.0, 12.0], sway: true },
      { model: 'STOak1', size: [7.5, 10.5], sway: true },
    ],
    'cat-kingdom': [
      { model: 'STPine1', size: [8.0, 11.8], sway: true },
      { model: 'STPine2', size: [8.0, 11.8], sway: true },
      { model: 'mega-Pine_2', size: [7.5, 11.0], sway: true },
    ],
    'candy-island': [
      { model: 'STOak1', size: [7.5, 10.8], sway: true },
      { model: 'STWillow1', size: [8.0, 11.5], sway: true },
      { model: 'mega-Mushroom_Common', size: [5.5, 9.5] },
      { model: 'mega-Mushroom_Laetiporus', size: [4.8, 8.2] },
    ],
    'jungle-chaos': [
      { model: 'tree_palmDetailedTall', size: [9.5, 13.5], sway: true },
      { model: 'STWillow1', size: [8.5, 12.2], sway: true },
      { model: 'mega-TwistedTree_1', size: [8.0, 11.5], sway: true },
    ],
    'volcano-rush': [
      { model: 'rock_tallA', size: [4.8, 8.8] },
      { model: 'rock_tallB', size: [4.8, 8.8] },
      { model: 'stone_tallA', size: [4.2, 7.2] },
      { model: 'mega-DeadTree_1', size: [6.8, 10.0] },
    ],
  }

  const lowPool = lowModelsByTrack[track.trackId].filter(i => natureKit.has(i.model))
  const treePool = treeModelsByTrack[track.trackId].filter(i => natureKit.has(i.model))
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))
  const placed = new Map<string, { sway: boolean; shadow: boolean; matrices: THREE.Matrix4[] }>()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const add = (model: string, sway: boolean, shadow: boolean, x: number, y: number, z: number, s: number) => {
    const entry = placed.get(model) ?? { sway, shadow, matrices: [] }
    pos.set(x, y - s * 0.05, z)
    quat.setFromAxisAngle(up, rand() * Math.PI * 2)
    scale.set(s, s * (0.9 + rand() * 0.22), s)
    const m = new THREE.Matrix4().compose(pos, quat, scale)
    entry.matrices.push(m)
    placed.set(model, entry)
  }

  const isUrban = track.trackId === 'pet-city' || track.trackId === 'cat-kingdom'
  // 1. Low ground-cover cluster bands right outside both guardrails (skips start/finish paddock side & high viaducts).
  if (lowPool.length) {
    const stride = isUrban ? 12 : 7.5
    for (let s = 0; s < track.length; s += stride) {
      const smp = track.main.at(s)
      if (isUrban && smp.pos.y > 4.0) continue
      const inPaddock = s > track.length - 165 || s < 105
      for (const side of [-1, 1]) {
        if (inPaddock && side < 0 && s > track.length - 165) continue
        const countHere = isUrban ? 1 : (rand() > 0.35 ? 2 : 1)
        for (let k = 0; k < countHere; k += 1) {
          const item = lowPool[Math.floor(rand() * lowPool.length)]
          const sz = THREE.MathUtils.lerp(item.size[0], item.size[1], rand())
          const lat = WALL + (isUrban ? 4.6 : 2.6) + rand() * 8.2
          const along = (rand() - 0.5) * stride * 0.85
          const x = smp.pos.x + smp.right.x * side * lat + smp.tan.x * along
          const z = smp.pos.z + smp.right.z * side * lat + smp.tan.z * along
          const r = field.query(x, z, 3)
          if (r.d < Math.max(2.1, sz * 0.72)) continue
          if (Math.hypot(x - srSpot.x, z - srSpot.z) < 20) continue
          if (safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.25)) continue
          add(item.model, !!item.sway, false, x, heightAt(x, z), z, sz)
        }
      }
    }
    // Also dress both sides of the shortcut path so it blends into the landscape.
    for (let s = 14; s < track.short.length - 14; s += 11) {
      const smp = track.short.at(s)
      for (const side of [-1, 1]) {
        const item = lowPool[Math.floor(rand() * lowPool.length)]
        const sz = THREE.MathUtils.lerp(item.size[0], item.size[1], rand())
        const lat = SHORT_WALL + 2.4 + rand() * 5.0
        const x = smp.pos.x + smp.right.x * side * lat
        const z = smp.pos.z + smp.right.z * side * lat
        if (field.query(x, z, 3).d < Math.max(2.0, sz * 0.7)) continue
        add(item.model, !!item.sway, false, x, heightAt(x, z), z, sz)
      }
    }
  }

  // 2. Rhythmic avenue / corridor framing trees & tall rocks along outer & inner verges (gives exhilarating speed sense!).
  if (treePool.length) {
    const stride = isUrban ? 24 : 18
    let ti = 0
    for (let s = 26; s < track.length - 30; s += stride, ti += 1) {
      const smp = track.main.at(s)
      if (isUrban && smp.pos.y > 4.2) continue
      const inPaddock = s > track.length - 165 || s < 95
      for (const side of [-1, 1]) {
        if (inPaddock && (side < 0 ? s > track.length - 165 : s < 95)) continue
        if (rand() < 0.22) continue
        const item = treePool[(ti + (side > 0 ? 1 : 0)) % treePool.length]
        const sz = THREE.MathUtils.lerp(item.size[0], item.size[1], rand())
        const lat = WALL + (isUrban ? 7.8 : 7.2) + rand() * 11.0
        const x = smp.pos.x + smp.right.x * side * lat + smp.tan.x * (rand() - 0.5) * 6
        const z = smp.pos.z + smp.right.z * side * lat + smp.tan.z * (rand() - 0.5) * 6
        if (field.query(x, z, 4).d < 6.4) continue
        if (Math.hypot(x - srSpot.x, z - srSpot.z) < 23) continue
        if (safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
        add(item.model, !!item.sway, true, x, heightAt(x, z), z, sz)
      }
    }
  }

  const tint = new THREE.Color()
  for (const [model, entry] of placed) {
    const kit = natureKit.get(model)
    if (!kit || entry.matrices.length === 0) continue
    const instances = new KitInstances(scene, kit, entry.matrices.length, { castShadow: entry.shadow, wind: entry.sway })
    entry.matrices.forEach((m, i) => {
      instances.set(i, m)
      const shade = 0.87 + rand() * 0.22
      const warm = (rand() - 0.5) * 0.08
      tint.setRGB(
        THREE.MathUtils.clamp(shade + warm, 0.72, 1.12),
        THREE.MathUtils.clamp(shade + (entry.sway ? 0.025 : 0), 0.72, 1.12),
        THREE.MathUtils.clamp(shade - warm * 0.85, 0.72, 1.12),
      )
      instances.setColor(i, tint)
    })
    instances.commit()
  }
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
  const tint = new THREE.Color()
  for (const [item, matrices] of placed) {
    const instances = new KitInstances(scene, natureKit.get(item.model)!, matrices.length, { castShadow: item.shadow ?? false, wind: item.sway ?? false })
    matrices.forEach((m, i) => {
      instances.set(i, m)
      // Subtle organic brightness & warmth variation so instanced foliage never looks cloned
      const shade = 0.88 + rand() * 0.2
      const warm = (rand() - 0.5) * 0.08
      tint.setRGB(
        THREE.MathUtils.clamp(shade + warm, 0.72, 1.12),
        THREE.MathUtils.clamp(shade + (item.sway ? 0.02 : 0), 0.72, 1.12),
        THREE.MathUtils.clamp(shade - warm * 0.9, 0.72, 1.12),
      )
      instances.setColor(i, tint)
    })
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

/** 360-degree distant sculpted mountain/ridge/skyline amphitheater dissolving softly into atmospheric fog. */
function buildHorizonRing(scene: THREE.Scene, track: Track, rand: () => number): void {
  const isNight = track.trackId === 'cat-kingdom'
  const isVolcano = track.trackId === 'volcano-rush'
  const isAlpine = track.trackId === 'dog-park' || track.trackId === 'jungle-chaos'
  const ridgeColor = new THREE.Color(
    isVolcano ? '#362324'
      : isNight ? '#1b2844'
        : track.trackId === 'dog-park' ? '#4a5a52'
          : track.trackId === 'candy-island' ? '#2f563d'
            : track.trackId === 'jungle-chaos' ? '#254c36'
              : '#536773',
  )
  const capColor = new THREE.Color(
    isVolcano ? '#5c3128'
      : track.trackId === 'dog-park' ? '#d8e3ec'
        : isNight ? '#2a3e66'
          : ridgeColor.clone().lerp(new THREE.Color(track.palette.sky), 0.35),
  )

  const makeBand = (radius: number, segs: number, baseH: number, peakH: number, seed: number, colA: THREE.Color, colB: THREE.Color) => {
    const pos: number[] = []
    const col: number[] = []
    const bottomY = -16
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2
      const a1 = ((i + 1) / segs) * Math.PI * 2
      const r0 = radius + Math.sin(a0 * 5 + seed) * 32 + Math.cos(a0 * 11 - seed) * 18
      const r1 = radius + Math.sin(a1 * 5 + seed) * 32 + Math.cos(a1 * 11 - seed) * 18
      const h0 = baseH + Math.pow(Math.max(0, fbm(Math.cos(a0) * 2.4 + seed, Math.sin(a0) * 2.4 + seed)), 1.25) * peakH
      const h1 = baseH + Math.pow(Math.max(0, fbm(Math.cos(a1) * 2.4 + seed, Math.sin(a1) * 2.4 + seed)), 1.25) * peakH
      const x0 = Math.cos(a0) * r0, z0 = Math.sin(a0) * r0
      const x1 = Math.cos(a1) * r1, z1 = Math.sin(a1) * r1
      // Outward-tilted peak & inner skirt so silhouette looks sculpted from inside the circuit.
      const xi0 = Math.cos(a0) * (r0 - 65), zi0 = Math.sin(a0) * (r0 - 65)
      const xi1 = Math.cos(a1) * (r1 - 65), zi1 = Math.sin(a1) * (r1 - 65)
      const cTop0 = colA.clone().lerp(colB, THREE.MathUtils.clamp((h0 - baseH) / Math.max(1, peakH), 0, 1))
      const cTop1 = colA.clone().lerp(colB, THREE.MathUtils.clamp((h1 - baseH) / Math.max(1, peakH), 0, 1))
      // Inner facing slope
      pos.push(xi0, bottomY, zi0, x0, h0, z0, xi1, bottomY, zi1)
      col.push(colA.r, colA.g, colA.b, cTop0.r, cTop0.g, cTop0.b, colA.r, colA.g, colA.b)
      pos.push(x0, h0, z0, x1, h1, z1, xi1, bottomY, zi1)
      col.push(cTop0.r, cTop0.g, cTop0.b, cTop1.r, cTop1.g, cTop1.b, colA.r, colA.g, colA.b)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }))
    m.receiveShadow = false
    scene.add(m)
  }

  makeBand(485, 84, isAlpine ? 34 : 24, isAlpine ? 82 : isVolcano ? 74 : 52, 1.7 + track.trackId.length, ridgeColor, capColor)
  makeBand(640, 72, isAlpine ? 58 : 38, isAlpine ? 115 : isVolcano ? 98 : 68, 6.4 + track.trackId.length, ridgeColor.clone().lerp(new THREE.Color(track.palette.sky), 0.25), capColor)

  // Add subtle distant skyline towers around the outer horizon for urban circuits.
  if (track.trackId === 'pet-city' || track.trackId === 'cat-kingdom') {
    const skyTowers: PropInstance[] = []
    const baseTone = new THREE.Color(isNight ? '#223357' : '#8da0ad')
    for (let i = 0; i < 42; i += 1) {
      const a = (i / 42) * Math.PI * 2 + (rand() - 0.5) * 0.08
      const r = 415 + rand() * 75
      const h = 42 + rand() * 72
      const w = 14 + rand() * 18
      skyTowers.push({
        position: new THREE.Vector3(Math.cos(a) * r, h * 0.5 - 4, Math.sin(a) * r),
        scale: new THREE.Vector3(w, h, 14 + rand() * 16),
        color: baseTone.clone().multiplyScalar(0.84 + rand() * 0.28),
        yaw: -a,
      })
    }
    const facade = isNight ? nightCityFacade() : cityFacade()
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({
      map: facade,
      emissiveMap: isNight ? facade : undefined,
      emissive: new THREE.Color(isNight ? '#ffd28c' : '#000000'),
      emissiveIntensity: isNight ? 0.45 : 0,
      roughness: 0.65,
      metalness: 0.2,
    }), skyTowers)
  }
}

function buildThemeProps(
  scene: THREE.Scene,
  track: Track,
  rand: () => number,
  heightAt: (x: number, z: number) => number,
  field: RoadField,
  safeLakes: { x: number; z: number; r: number }[],
): void {
  const srSample = track.main.at(track.length - 60)
  const srSpot = srSample.pos.clone().addScaledVector(srSample.right, -(WALL + 16))

  if (track.trackId === 'pet-city' || track.trackId === 'cat-kingdom') {
    const isNight = track.trackId === 'cat-kingdom'
    const buildings: PropInstance[] = []
    const crowns: PropInstance[] = []
    const plazas: PropInstance[] = []
    const cityPalette = isNight
      ? ['#8eb8ff', '#a8b5d0', '#7098c9', '#9ba8bd', '#7ea6dc'].map(c => new THREE.Color(c))
      : ['#d8dde2', '#d2c4b6', '#bcc8d0', '#e2d9c9', '#c9d2d8'].map(c => new THREE.Color(c))
    const plazaCol = new THREE.Color(isNight ? '#2c3547' : '#80878f')

    // Pass 1: Close-in avenue-aligned boulevard buildings right beside the track sidewalks (eliminates empty street sides!).
    const stride = isNight ? 38 : 30
    for (let s = 20; s < track.length - 20; s += stride) {
      const smp = track.main.at(s)
      const inPaddock = s > track.length - 165 || s < 105
      const tangentYaw = Math.atan2(smp.tan.x, smp.tan.z)
      for (const side of [-1, 1]) {
        if (inPaddock && (side < 0 ? s > track.length - 165 : s < 105)) continue
        if (rand() < 0.24) continue
        const w = 9 + rand() * 8
        const depth = 8 + rand() * 7
        const offset = WALL + depth * 0.5 + 11.5 + rand() * 8.5
        const x = smp.pos.x + smp.right.x * side * offset
        const z = smp.pos.z + smp.right.z * side * offset
        if (!canPlaceFootprint(field, srSpot, x, z, depth * 0.5, w * 0.5, tangentYaw, 9.0)) continue
        if (safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.4)) continue
        const y = heightAt(x, z)
        const h = 14 + rand() * (isNight ? 28 : 22)
        const tint = cityPalette[Math.floor(rand() * cityPalette.length)]
        plazas.push({ position: new THREE.Vector3(x, y - 1.4, z), scale: new THREE.Vector3(depth + 3.2, 3.2, w + 3.2), color: plazaCol, yaw: tangentYaw })
        buildings.push({ position: new THREE.Vector3(x, y + h * 0.3, z), scale: new THREE.Vector3(depth, h * 0.6, w), color: tint, yaw: tangentYaw })
        buildings.push({ position: new THREE.Vector3(x, y + h * 0.8, z), scale: new THREE.Vector3(depth * 0.74, h * 0.4, w * 0.74), color: tint.clone().multiplyScalar(0.92), yaw: tangentYaw })
        crowns.push({ position: new THREE.Vector3(x, y + h + 0.45, z), scale: new THREE.Vector3(depth * 0.48, 0.9, w * 0.48), color: new THREE.Color(isNight ? '#5fd4ff' : '#58646e'), yaw: tangentYaw })
      }
    }

    // Pass 2: Deep metropolitan skyline blocks filling both infield and outfield cleanly.
    let tries = 0
    let placed = 0
    const target = isNight ? 88 : 108
    while (placed < target && tries < target * 60) {
      tries += 1
      const x = -430 + rand() * 860
      const z = -400 + rand() * 800
      const d = field.query(x, z, 5).d
      if (d < 26 || d > 215 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28 || safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.35)) continue
      const y = heightAt(x, z)
      const w = 7 + rand() * 9.5
      const depth = 7 + rand() * 9.5
      const h = 15 + rand() * (isNight ? 36 : 32)
      const yaw = Math.floor(rand() * 4) * (Math.PI / 2)
      const tint = cityPalette[Math.floor(rand() * cityPalette.length)]
      plazas.push({ position: new THREE.Vector3(x, y - 1.5, z), scale: new THREE.Vector3(w + 2.4, 3.2, depth + 2.4), color: plazaCol, yaw })
      buildings.push({ position: new THREE.Vector3(x, y + h * 0.3, z), scale: new THREE.Vector3(w, h * 0.6, depth), color: tint, yaw })
      buildings.push({ position: new THREE.Vector3(x, y + h * 0.8, z), scale: new THREE.Vector3(w * 0.72, h * 0.4, depth * 0.72), color: tint.clone().multiplyScalar(0.92), yaw })
      crowns.push({ position: new THREE.Vector3(x, y + h + 0.4, z), scale: new THREE.Vector3(w * 0.45, 0.85, depth * 0.45), color: new THREE.Color(isNight ? '#5fd4ff' : '#58646e'), yaw })
      placed += 1
    }

    const facadeTex = isNight ? nightCityFacade() : cityFacade()
    const buildingMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissiveMap: isNight ? facadeTex : undefined,
      emissive: new THREE.Color(isNight ? '#ffdca0' : '#000000'),
      emissiveIntensity: isNight ? 0.72 : 0,
      roughness: isNight ? 0.34 : 0.42,
      metalness: 0.38,
      envMapIntensity: 1.35,
    })
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.04 }), plazas)
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), buildingMat, buildings)
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({
      roughness: 0.32,
      metalness: 0.62,
      emissive: new THREE.Color(isNight ? '#38bdf8' : '#000000'),
      emissiveIntensity: isNight ? 0.65 : 0,
      envMapIntensity: 1.25,
    }), crowns)
    return
  }

  // Non-urban biomes: rich sculpted geological formations, glowing mushrooms, volcanic spires, or Nordic alpine cabins.
  const rockMat = new THREE.MeshStandardMaterial({
    normalMap: terrainNormalSurface(),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.92,
    metalness: 0.04,
  })

  if (track.trackId === 'dog-park') {
    // Cozy Nordic timber cabins & granite crags bridging the track into scandinavia-mountains.glb!
    const cabinWalls: PropInstance[] = []
    const cabinRoofs: PropInstance[] = []
    const crags: PropInstance[] = []
    const woodTones = ['#7c4d2d', '#8e3b2e', '#6d503a', '#a34832'].map(c => new THREE.Color(c))
    const roofCol = new THREE.Color('#2d353c')
    const stoneCol = new THREE.Color('#6b736f')
    for (let s = 45; s < track.length - 55; s += 78) {
      const smp = track.main.at(s)
      const side = (Math.floor(s / 78) % 2) ? 1 : -1
      const x = smp.pos.x + smp.right.x * side * (WALL + 21 + rand() * 14)
      const z = smp.pos.z + smp.right.z * side * (WALL + 21 + rand() * 14)
      if (field.query(x, z, 5).d < 16 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28) continue
      const y = heightAt(x, z)
      const yaw = Math.atan2(smp.pos.x - x, smp.pos.z - z) + (rand() - 0.5) * 0.4
      const w = 6.5 + rand() * 3.5
      const d = 5.2 + rand() * 2.5
      const h = 4.2 + rand() * 1.6
      cabinWalls.push({ position: new THREE.Vector3(x, y + h * 0.5 - 0.8, z), scale: new THREE.Vector3(w, h + 1.6, d), color: woodTones[Math.floor(rand() * woodTones.length)], yaw })
      cabinRoofs.push({ position: new THREE.Vector3(x, y + h + 1.4, z), scale: new THREE.Vector3(w * 0.88, 3.2, d * 0.88), color: roofCol, yaw: yaw + Math.PI / 4 })
    }
    for (let i = 0; i < 42; i += 1) {
      const x = -390 + rand() * 780
      const z = -360 + rand() * 720
      const d = field.query(x, z, 5).d
      if (d < 19 || d > 170 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28) continue
      const r = 6 + rand() * 11
      const h = 8 + rand() * 18
      crags.push({ position: new THREE.Vector3(x, heightAt(x, z) + h * 0.32 - 2, z), scale: new THREE.Vector3(r, h, r * (0.75 + rand() * 0.4)), color: stoneCol.clone().multiplyScalar(0.85 + rand() * 0.28), yaw: rand() * Math.PI * 2 })
    }
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.86 }), cabinWalls)
    addPropBatch(scene, new THREE.ConeGeometry(1, 1, 4), new THREE.MeshStandardMaterial({ roughness: 0.78 }), cabinRoofs)
    addPropBatch(scene, displacedMountainGeometry(1, 1, 3.1), rockMat, crags)
    return
  }

  if (track.trackId === 'candy-island') {
    // Giant luminous storybook toadstool clusters & mossy cliff boulders framing curves.
    const stems: PropInstance[] = []
    const caps: PropInstance[] = []
    const boulders: PropInstance[] = []
    const capPalette = ['#e05263', '#f08c3a', '#9b5de5', '#ff6fa8', '#2ec4b6'].map(c => new THREE.Color(c))
    const stemCol = new THREE.Color('#f3e8d2')
    const mossRock = new THREE.Color('#4d6448')
    for (let i = 0; i < 58; i += 1) {
      const x = -380 + rand() * 760
      const z = -350 + rand() * 700
      const d = field.query(x, z, 5).d
      if (d < 16 || d > 155 || Math.hypot(x - srSpot.x, z - srSpot.z) < 26 || safeLakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r * 1.3)) continue
      const y = heightAt(x, z)
      const h = 7 + rand() * 11
      const r = 3.2 + rand() * 4.5
      stems.push({ position: new THREE.Vector3(x, y + h * 0.45 - 1, z), scale: new THREE.Vector3(r * 0.3, h + 2, r * 0.3), color: stemCol, yaw: rand() * 6 })
      caps.push({ position: new THREE.Vector3(x, y + h * 0.88, z), scale: new THREE.Vector3(r, r * 0.58, r), color: capPalette[i % capPalette.length], yaw: rand() * 6 })
    }
    for (let i = 0; i < 36; i += 1) {
      const x = -390 + rand() * 780
      const z = -360 + rand() * 720
      const d = field.query(x, z, 5).d
      if (d < 20 || d > 180) continue
      const r = 7 + rand() * 12
      const h = 9 + rand() * 18
      boulders.push({ position: new THREE.Vector3(x, heightAt(x, z) + h * 0.32 - 2, z), scale: new THREE.Vector3(r, h, r * 0.85), color: mossRock.clone().multiplyScalar(0.84 + rand() * 0.28), yaw: rand() * 6 })
    }
    addPropBatch(scene, new THREE.CylinderGeometry(0.75, 1.15, 1, 12), new THREE.MeshStandardMaterial({ roughness: 0.78 }), stems)
    addPropBatch(scene, new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), new THREE.MeshStandardMaterial({ roughness: 0.52, emissive: '#351c2e', emissiveIntensity: 0.22 }), caps)
    addPropBatch(scene, displacedMountainGeometry(1, 1, 5.2), rockMat, boulders)
    return
  }

  if (track.trackId === 'jungle-chaos') {
    // Tiered emerald/slate canyon outcrops & weathered ancient temple stone monoliths along the serpentine ridge.
    const cliffs: PropInstance[] = []
    const ruins: PropInstance[] = []
    const cliffTone = new THREE.Color('#425644')
    const ruinTone = new THREE.Color('#7f7a64')
    for (let i = 0; i < 52; i += 1) {
      const x = -400 + rand() * 800
      const z = -370 + rand() * 740
      const d = field.query(x, z, 5).d
      if (d < 19 || d > 185 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28) continue
      const r = 7 + rand() * 14
      const h = 11 + rand() * 26
      cliffs.push({ position: new THREE.Vector3(x, heightAt(x, z) + h * 0.34 - 2.5, z), scale: new THREE.Vector3(r, h, r * (0.7 + rand() * 0.5)), color: cliffTone.clone().multiplyScalar(0.82 + rand() * 0.32), yaw: rand() * 6 })
    }
    for (let s = 60; s < track.length - 60; s += 85) {
      const smp = track.main.at(s)
      const side = (Math.floor(s / 85) % 2) ? 1 : -1
      const x = smp.pos.x + smp.right.x * side * (WALL + 14 + rand() * 10)
      const z = smp.pos.z + smp.right.z * side * (WALL + 14 + rand() * 10)
      if (field.query(x, z, 4).d < 11) continue
      const h = 6 + rand() * 6
      ruins.push({ position: new THREE.Vector3(x, heightAt(x, z) + h * 0.42 - 1, z), scale: new THREE.Vector3(2.2, h, 2.2), color: ruinTone, yaw: rand() * 6 })
    }
    addPropBatch(scene, displacedMountainGeometry(1, 1, 7.1), rockMat, cliffs)
    addPropBatch(scene, new THREE.BoxGeometry(1, 1, 1), rockMat, ruins)
    return
  }

  if (track.trackId === 'volcano-rush') {
    // Dramatic obsidian basalt spires & glowing magma vents surrounding the volcanic caldera.
    const spires: PropInstance[] = []
    const vents: PropInstance[] = []
    const obsidian = new THREE.Color('#2c2224')
    const magma = new THREE.Color('#ff5a1f')
    for (let i = 0; i < 64; i += 1) {
      const x = -410 + rand() * 820
      const z = -380 + rand() * 760
      const d = field.query(x, z, 5).d
      if (d < 16 || d > 195 || Math.hypot(x - srSpot.x, z - srSpot.z) < 28) continue
      const r = 5 + rand() * 13
      const h = 11 + rand() * 32
      spires.push({ position: new THREE.Vector3(x, heightAt(x, z) + h * 0.36 - 2, z), scale: new THREE.Vector3(r, h, r * (0.7 + rand() * 0.45)), color: obsidian.clone().multiplyScalar(0.8 + rand() * 0.4), yaw: rand() * 6 })
    }
    for (let i = 0; i < 22; i += 1) {
      const x = -340 + rand() * 680
      const z = -310 + rand() * 620
      const d = field.query(x, z, 5).d
      if (d < 16 || d > 120) continue
      const r = 3.5 + rand() * 6.5
      vents.push({ position: new THREE.Vector3(x, heightAt(x, z) + 0.14, z), scale: new THREE.Vector3(r, 0.25, r * (0.7 + rand() * 0.6)), color: magma, yaw: rand() * 6 })
    }
    addPropBatch(scene, displacedMountainGeometry(1, 1, 9.4), rockMat, spires)
    addPropBatch(scene, new THREE.CylinderGeometry(1, 1.15, 1, 14), new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false }), vents)
  }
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

function bannerTexture(accent = '#c42b2b'): THREE.CanvasTexture {
  const w = 1024
  const h = 256
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  // Carbon-slate FIA timing bridge fascia
  const bg = g.createLinearGradient(0, 0, w, 0)
  bg.addColorStop(0, '#0f141c')
  bg.addColorStop(0.5, '#1b2230')
  bg.addColorStop(1, '#0f141c')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  // Subtle micro-weave horizontal lines
  g.fillStyle = 'rgba(255,255,255,0.03)'
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1)
  // Top & bottom FIA checkered border ribbons
  for (let i = 0; i < 32; i += 1) {
    g.fillStyle = i % 2 ? '#eef1f4' : '#11161f'
    g.fillRect(i * 32, 0, 32, 20)
    g.fillStyle = i % 2 ? '#11161f' : '#eef1f4'
    g.fillRect(i * 32, h - 20, 32, 20)
  }
  // Crisp crimson & gold flank stripes
  g.fillStyle = accent
  g.fillRect(0, 20, w, 8)
  g.fillRect(0, h - 28, w, 8)
  for (const s of [-1, 1]) {
    g.save()
    g.fillStyle = accent
    g.beginPath()
    if (s < 0) {
      g.moveTo(0, 28); g.lineTo(148, 28); g.lineTo(96, h - 28); g.lineTo(0, h - 28)
    } else {
      g.moveTo(w, 28); g.lineTo(w - 148, 28); g.lineTo(w - 96, h - 28); g.lineTo(w, h - 28)
    }
    g.closePath()
    g.fill()
    g.restore()
  }
  // Bold broadcast typography
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowColor = 'rgba(0,0,0,0.65)'
  g.shadowBlur = 12
  g.shadowOffsetY = 3
  g.font = '900 84px Sora, "Noto Sans SC", system-ui, sans-serif'
  g.fillStyle = '#f8fafc'
  g.fillText('CAT VS DOG', w * 0.5, h * 0.44)
  g.shadowBlur = 0
  g.shadowOffsetY = 0
  g.fillStyle = '#f59e0b'
  g.font = '800 30px Figtree, system-ui, sans-serif'
  g.fillText('WORLD  GRAND  PRIX  CIRCUIT', w * 0.5, h * 0.76)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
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





