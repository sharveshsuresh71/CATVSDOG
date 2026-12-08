import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Character } from './characters'
import { buildChibiRacer } from './chibi'

export type DriverAsset = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }
/**
 * `root` is the outer group that the kart positions (see seatRiderOnKart). The animations drive the
 * inner group, so the victory dance never moves the seat.
 */
export type AnimatedRider = { root: THREE.Object3D; mixer: THREE.AnimationMixer; drive: THREE.AnimationAction; victory: THREE.AnimationAction }
/** Loaded driver GLBs by group. Tigers ride the cat model, tinted by their racer colour. */
export type DriverModels = { cat: DriverAsset; dog: DriverAsset }

/**
 * Cat and dog racers ride the Cartoon Mount Pets models when they are loaded. Set this to false to
 * go back to the procedural critter bodies in kartModel.ts, which are also the fallback when a
 * model cannot be fitted.
 */
export const USE_DRIVER_GLBS = true

/** Rider height in world units, from feet to top of head. The kart is scaled to match. */
export const RIDER_HEIGHT = 1.15
/**
 * Where the rider's feet sit, as a share of the kart body's height above its floor. The lower part of
 * the pet is hidden inside the body, so it reads as sitting in the kart, not standing on the roof.
 */
export const SEAT_DEPTH = 0.35

/** Markings painted over each racer's fur so the riders do not all look alike. */
type Marking = 'plain' | 'stripes' | 'spots' | 'patches' | 'mask' | 'tabby' | 'belly'
const MARKINGS: Record<string, Marking> = {
  hamster: 'plain', hedgehog: 'tabby', sloth: 'patches', redpanda: 'mask', bunny: 'belly', frog: 'spots',
  tiger: 'stripes', snowball: 'belly', shadow: 'plain', orangecat: 'tabby', ninjacat: 'mask',
  goldenretriever: 'plain', bulldog: 'patches', husky: 'mask', corgi: 'belly', dalmatian: 'spots',
}

/**
 * The chibi rider: a humanoid body with the cat or dog head of its species, sized to RIDER_HEIGHT and
 * posed sitting at the wheel. The victory dance and seat work the same way as for a GLB rider.
 */
export function makeChibiRider(character: Character): AnimatedRider {
  const chibi = buildChibiRacer(character)
  // Sitting pose: arms reach forward to the wheel, legs bend forward.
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
  return { root, mixer, drive, victory }
}

/** The driver GLB for a racer, or undefined to keep the procedural critter. */
export function driverFor(models: DriverModels | undefined, character: Character): DriverAsset | undefined {
  if (!USE_DRIVER_GLBS || !models) return undefined
  if (character.group === 'dog') return models.dog
  if (character.group === 'cat') return models.cat
  return undefined
}

/** Small seeded generator, so each racer's spots and patches are the same every race. */
function seededRandom(seed: string): () => number {
  let state = 2166136261
  for (let i = 0; i < seed.length; i += 1) state = Math.imul(state ^ seed.charCodeAt(i), 16777619) >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function paintMarkings(ctx: CanvasRenderingContext2D, size: number, character: Character): void {
  const rand = seededRandom(character.id)
  const kind = MARKINGS[character.id] ?? 'plain'
  ctx.globalAlpha = 0.75
  ctx.fillStyle = character.furDark
  if (kind === 'stripes') {
    for (let i = 0; i < 9; i += 1) ctx.fillRect((i * size) / 8 - 8 + rand() * 6, 0, 14 + rand() * 8, size)
  } else if (kind === 'spots') {
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath()
      ctx.arc(rand() * size, rand() * size, 10 + rand() * 14, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (kind === 'patches') {
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath()
      ctx.ellipse(rand() * size, rand() * size, 50 + rand() * 60, 40 + rand() * 50, rand() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (kind === 'mask') {
    ctx.fillRect(0, size * 0.42, size, size * 0.16)
  } else if (kind === 'tabby') {
    for (let y = 0; y < size; y += 26) ctx.fillRect(0, y, size, 9)
  } else if (kind === 'belly') {
    ctx.globalAlpha = 0.85
    ctx.fillStyle = character.belly
    ctx.beginPath()
    ctx.ellipse(size / 2, size * 0.7, size * 0.35, size * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/**
 * A racer's own skin: the model's texture multiplied by its fur colour, with its markings painted on
 * top. Returns undefined outside a browser (tests), where the racer tint is used instead.
 */
function skinTexture(source: THREE.Texture | null, character: Character): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = character.fur
  ctx.fillRect(0, 0, size, size)
  const image = source?.image as CanvasImageSource | undefined
  if (image) {
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(image, 0, 0, size, size)
    ctx.globalCompositeOperation = 'source-over'
  }
  paintMarkings(ctx, size, character)
  const texture = new THREE.CanvasTexture(canvas)
  // GLTF textures are not flipped, so the canvas must not be either or the markings would not match the UVs.
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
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
 * Clone the rig per kart, scale it to RIDER_HEIGHT with its feet on y = 0, face it forward (+z, the
 * kart's nose), and tint it by racer. Call seatRiderOnKart to place it on a kart.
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
  model.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const tint = new THREE.Color(character.fur)
    mesh.material = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(material => {
      const copy = material.clone() as THREE.MeshStandardMaterial
      const skin = skinTexture(copy.map, character)
      if (skin) {
        copy.map = skin
        copy.color.set('#ffffff')
      } else if (copy.color) {
        copy.color.lerp(tint, 0.24)
      }
      copy.needsUpdate = true
      return copy
    })
    if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0]
  })
  const inner = new THREE.Group()
  inner.add(model)
  const root = new THREE.Group()
  root.name = `${character.id}-animated-driver`
  root.add(inner)
  const clips = asset.animations.length ? asset.animations : [new THREE.AnimationClip('drive', 1, [])]
  const mixer = new THREE.AnimationMixer(inner)
  // A seated pet uses its idle clip, so its legs do not churn in the air. Fall back to a walk or whatever exists.
  const driveClip = clips.find(clip => /idle/i.test(clip.name)) ?? clips.find(clip => /walk|run|hop|drive/i.test(clip.name)) ?? clips[0]
  const drive = mixer.clipAction(driveClip)
  drive.setLoop(THREE.LoopRepeat, Infinity).play()
  const victoryClip = clips.find(clip => /victory|celebrat|dance|cheer|win/i.test(clip.name)) ?? victoryDance(character.id)
  const victory = mixer.clipAction(victoryClip)
  victory.setLoop(THREE.LoopRepeat, Infinity)
  return { root, mixer, drive, victory }
}

/**
 * Sit the rider in the kart. It is centred over the body, and its feet sit SEAT_DEPTH of the way up
 * the body from the floor. The feet therefore never go below the kart, and the lower part of the pet
 * is hidden inside the body while the head and shoulders show above the roof. `body` is the kart's
 * body group, and the rider root becomes its child.
 */
export function seatRiderOnKart(rider: AnimatedRider, body: THREE.Object3D): void {
  body.updateMatrixWorld(true)
  const bodyBox = new THREE.Box3().setFromObject(body)
  if (bodyBox.isEmpty()) return
  const worldCentre = bodyBox.getCenter(new THREE.Vector3())
  const centre = body.worldToLocal(worldCentre.clone())
  const floor = body.worldToLocal(new THREE.Vector3(worldCentre.x, bodyBox.min.y, worldCentre.z)).y
  const roof = body.worldToLocal(new THREE.Vector3(worldCentre.x, bodyBox.max.y, worldCentre.z)).y
  rider.root.position.set(centre.x, floor + (roof - floor) * SEAT_DEPTH, centre.z)
  // Pets scale down with the kart, so a small car does not carry a giant pet. Physics is unchanged.
  rider.root.scale.setScalar(THREE.MathUtils.clamp(bodyBox.getSize(new THREE.Vector3()).z / 2.6, 0.55, 1))
  body.add(rider.root)
}
