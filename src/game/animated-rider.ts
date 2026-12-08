import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Character } from './characters'
import { buildChibiRacer } from './chibi'

export type DriverAsset = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }
/**
 * `root` is the outer group that the kart positions (see seatRiderOnKart). The animations drive the
 * inner group, so the victory dance never moves the seat.
 */
export type AnimatedRider = {
  root: THREE.Object3D
  inner: THREE.Group
  headBone?: THREE.Object3D
  tailBone?: THREE.Object3D
  mixer: THREE.AnimationMixer
  drive: THREE.AnimationAction
  victory: THREE.AnimationAction
}
/** Loaded driver GLBs by group (`mount-cat-cute.glb` & `mount-dog-cute.glb`). */
export type DriverModels = { cat: DriverAsset; dog: DriverAsset }

/** Use the rigged cute cat/dog models in the race; procedural critters remain the fallback. */
export const USE_DRIVER_GLBS = true

/** Rider height in world units, from feet to top of head. */
export const RIDER_HEIGHT = 1.48
/**
 * How far up the kart body height the rider's seat sits. Keeps lower legs nestled naturally
 * inside the cockpit while shoulders, collar, gold tag, and head are framed cleanly above the cowl.
 */
export const SEAT_DEPTH = 0.48

let furMapsCache: { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } | undefined

/** Procedural seamless plush-fur micro-normal and roughness maps for realistic lighting on coat surfaces. */
function getFurMaps(): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  if (furMapsCache) return furMapsCache
  const size = 256
  const height = new Float32Array(size * size)
  // Anisotropic directional hair-strand relief (fine horizontal weave, soft vertical tuft streaks).
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x
      const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
      const noise = h1 - Math.floor(h1)
      const strand = Math.sin(x * 0.72 + Math.sin(y * 0.16) * 2.1) * 0.35 + Math.cos(y * 0.48 + x * 0.18) * 0.25
      height[i] = 0.5 + strand * 0.28 + (noise - 0.5) * 0.44
    }
  }
  const normalData = new Uint8Array(size * size * 4)
  const roughData = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x
      const l = height[y * size + ((x + size - 1) % size)]
      const r = height[y * size + ((x + 1) % size)]
      const d = height[((y + size - 1) % size) * size + x]
      const u = height[((y + 1) % size) * size + x]
      let nx = (l - r) * 1.4
      let ny = (d - u) * 0.9
      const inv = 1 / Math.hypot(nx, ny, 1)
      nx *= inv
      ny *= inv
      const o = i * 4
      normalData[o] = Math.round((nx * 0.5 + 0.5) * 255)
      normalData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      normalData[o + 2] = Math.round(inv * 255)
      normalData[o + 3] = 255
      const rv = Math.round(THREE.MathUtils.clamp(192 + (height[i] - 0.5) * 65, 145, 248))
      roughData[o] = roughData[o + 1] = roughData[o + 2] = rv
      roughData[o + 3] = 255
    }
  }
  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat)
  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat)
  for (const map of [normalMap, roughnessMap]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(5, 5)
    map.needsUpdate = true
  }
  furMapsCache = { normalMap, roughnessMap }
  return furMapsCache
}

/** Procedural fallback used when a cat/dog model fails to load. */
export function makeChibiRider(character: Character): AnimatedRider {
  const chibi = buildChibiRacer(character)
  chibi.armL.rotation.x = -1.2
  chibi.armR.rotation.x = -1.2
  chibi.legL.rotation.x = -1.5
  chibi.legR.rotation.x = -1.5
  const bounds = new THREE.Box3().setFromObject(chibi.root)
  const size = bounds.getSize(new THREE.Vector3())
  const scale = RIDER_HEIGHT / Math.max(0.01, size.y)
  chibi.root.scale.multiplyScalar(scale)
  chibi.root.position.y = -bounds.min.y * scale
  chibi.root.rotation.y = 0
  const inner = new THREE.Group()
  inner.add(chibi.root)
  const root = new THREE.Group()
  root.name = `${character.id}-chibi-rider`
  root.add(inner)
  const mixer = new THREE.AnimationMixer(inner)
  const drive = mixer.clipAction(new THREE.AnimationClip('seated', 1, []))
  drive.setLoop(THREE.LoopRepeat, Infinity).play()
  const victory = mixer.clipAction(victoryDance(character.id))
  victory.setLoop(THREE.LoopRepeat, Infinity)
  return { root, inner, headBone: chibi.head, mixer, drive, victory }
}

/** Select the matching authored cat or dog driver model. */
export function driverFor(models: DriverModels | undefined, character: Character): DriverAsset | undefined {
  if (!USE_DRIVER_GLBS || !models) return undefined
  if (character.group === 'dog') return models.dog
  if (character.group === 'cat') return models.cat
  return undefined
}

const VICTORY_STYLES: Record<string, { lift: number; sway: number; twist: number; side: number }> = {
  tiger: { lift: 0.2, sway: 0.28, twist: 0.48, side: 0.08 },
  snowball: { lift: 0.13, sway: 0.16, twist: 0.22, side: 0.13 },
  shadow: { lift: 0.08, sway: 0.34, twist: 0.62, side: 0.07 },
  orangecat: { lift: 0.23, sway: 0.24, twist: 0.32, side: 0.12 },
  ninjacat: { lift: 0.16, sway: 0.4, twist: 0.72, side: 0.06 },
  goldenretriever: { lift: 0.22, sway: 0.3, twist: 0.25, side: 0.1 },
  bulldog: { lift: 0.1, sway: 0.22, twist: 0.18, side: 0.05 },
  husky: { lift: 0.24, sway: 0.32, twist: 0.5, side: 0.14 },
  corgi: { lift: 0.18, sway: 0.2, twist: 0.36, side: 0.18 },
  dalmatian: { lift: 0.17, sway: 0.38, twist: 0.42, side: 0.1 },
}

function victoryDance(characterId: string): THREE.AnimationClip {
  const style = VICTORY_STYLES[characterId] ?? { lift: 0.16, sway: 0.26, twist: 0.34, side: 0.1 }
  const times = [0, 0.22, 0.46, 0.72, 1]
  return new THREE.AnimationClip(`${characterId}-victory-dance`, 1, [
    new THREE.VectorKeyframeTrack('.position', times, [
      0, 0, 0,
      0, style.lift, 0,
      style.side, style.lift * 0.35, 0,
      -style.side, style.lift * 0.8, 0,
      0, 0, 0,
    ]),
    new THREE.NumberKeyframeTrack('.rotation[y]', times, [0, style.twist, 0, -style.twist, 0]),
    new THREE.NumberKeyframeTrack('.rotation[z]', times, [0, -style.sway, 0, style.sway, 0]),
  ])
}

/**
 * Upgrade the cute cat & dog GLB materials into realistic PBR fur, wet glossy eyes/nose,
 * brushed metallic collar tags, and velvety inner-ear/blush materials — preserving their iconic look.
 */
function realisticDriverMaterial(source: THREE.Material, character: Character): THREE.Material {
  const src = source as THREE.MeshStandardMaterial
  const name = (src.name || '').toLowerCase()
  const { normalMap, roughnessMap } = getFurMaps()

  if (name.includes('eye_glints') || name.includes('glint')) {
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.38,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
    })
  }
  if (name.includes('eyes_nose') || name.includes('eye') || name.includes('nose')) {
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: '#18151d',
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      ior: 1.48,
      reflectivity: 0.9,
      envMapIntensity: 1.7,
    })
  }
  if (name.includes('tag')) {
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: '#f5c44c',
      metalness: 0.9,
      roughness: 0.18,
      clearcoat: 0.6,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.4,
    })
  }
  if (name.includes('collar')) {
    const collarCol = new THREE.Color(character.kartAccent).lerp(src.color ?? new THREE.Color('#ff6e61'), 0.35)
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: collarCol,
      roughness: 0.42,
      metalness: 0.06,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.0,
    })
  }
  if (name.includes('ear_inner') || name.includes('blush')) {
    const softBase = src.color ? src.color.clone() : new THREE.Color('#ffa8b8')
    return new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: softBase,
      roughness: 0.72,
      metalness: 0,
      sheen: 0.45,
      sheenRoughness: 0.68,
      sheenColor: softBase.clone().lerp(new THREE.Color('#ffffff'), 0.4),
    })
  }
  // Fur zones: warm_coat, cream, markings — get realistic plush hair micro-detail + soft sheen!
  let furColor: THREE.Color
  if (name.includes('cream')) {
    furColor = new THREE.Color(character.belly).lerp(src.color ?? new THREE.Color('#fff1dc'), 0.25)
  } else if (name.includes('markings')) {
    furColor = new THREE.Color(character.furDark).lerp(src.color ?? new THREE.Color(character.furDark), 0.18)
  } else {
    furColor = new THREE.Color(character.fur).lerp(src.color ?? new THREE.Color(character.fur), 0.18)
  }
  const sheenHighlight = furColor.clone().lerp(new THREE.Color('#ffffff'), 0.45)
  return new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: furColor,
    map: src.map ?? null,
    normalMap,
    normalScale: new THREE.Vector2(name.includes('cream') ? 0.22 : 0.3, name.includes('cream') ? 0.22 : 0.3),
    roughnessMap,
    roughness: 0.84,
    metalness: 0,
    sheen: 0.82,
    sheenRoughness: 0.62,
    sheenColor: sheenHighlight,
    envMapIntensity: 0.85,
  })
}

/**
 * Clone the rig per kart, scale it to RIDER_HEIGHT with its feet on y = 0, face it forward (+z, the
 * kart's nose), and apply realistic breed-matched fur, eye, nose & collar materials.
 */
export function makeAnimatedRider(character: Character, asset: DriverAsset): AnimatedRider | undefined {
  const model = cloneSkinned(asset.scene)
  model.name = `${character.id}-animated-driver-model`
  const bounds = new THREE.Box3().setFromObject(model)
  const size = bounds.getSize(new THREE.Vector3())
  if (size.y < 0.01 || !Number.isFinite(size.y)) return undefined
  const scale = RIDER_HEIGHT / size.y
  model.scale.setScalar(scale)
  model.position.y = -bounds.min.y * scale
  model.rotation.y = 0

  let headBone: THREE.Object3D | undefined
  let tailBone: THREE.Object3D | undefined
  model.traverse(object => {
    if (object.name === 'head') headBone = object
    else if (object.name === 'tail') tailBone = object
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.material = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(material =>
      realisticDriverMaterial(material, character),
    )
    if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0]
  })
  const inner = new THREE.Group()
  inner.add(model)
  const root = new THREE.Group()
  root.name = `${character.id}-animated-driver`
  root.add(inner)
  const clips = asset.animations.length ? asset.animations : [new THREE.AnimationClip('drive', 1, [])]
  const mixer = new THREE.AnimationMixer(inner)
  const driveClip = clips.find(clip => /idle|sit/i.test(clip.name)) ?? clips.find(clip => /walk|run|hop|drive/i.test(clip.name)) ?? clips[0]
  const drive = mixer.clipAction(driveClip)
  drive.setLoop(THREE.LoopRepeat, Infinity).play()
  const victoryClip = clips.find(clip => /victory|celebrat|dance|cheer|win/i.test(clip.name)) ?? victoryDance(character.id)
  const victory = mixer.clipAction(victoryClip)
  victory.setLoop(THREE.LoopRepeat, Infinity)
  return { root, inner, headBone, tailBone, mixer, drive, victory }
}

/**
 * Sit the rider inside the kart cockpit, centered laterally and positioned just behind the steering cowl
 * so the cat/dog's face, ears, collar & front paws sit authentically inside the driver bay.
 */
export function seatRiderOnKart(rider: AnimatedRider, body: THREE.Object3D, profileId?: string): void {
  body.updateMatrixWorld(true)
  const bodyBox = new THREE.Box3().setFromObject(body)
  if (bodyBox.isEmpty()) return
  const worldCentre = bodyBox.getCenter(new THREE.Vector3())
  const centre = body.worldToLocal(worldCentre.clone())
  const floor = body.worldToLocal(new THREE.Vector3(worldCentre.x, bodyBox.min.y, worldCentre.z)).y
  const roof = body.worldToLocal(new THREE.Vector3(worldCentre.x, bodyBox.max.y, worldCentre.z)).y
  const length = bodyBox.max.z - bodyBox.min.z
  const depthFactor = profileId === 'monster' ? 0.48 : SEAT_DEPTH
  const zBias = -0.1
  rider.root.position.set(centre.x, floor + (roof - floor) * depthFactor, centre.z + zBias)
  rider.root.scale.setScalar(THREE.MathUtils.clamp(length / 3.05, 0.94, 1.12))
  body.add(rider.root)
}
