import * as THREE from 'three'
import type { Character } from './characters'
import { buildCutePetRider, triggerCuteEmote, updateCutePet, type CutePetRig, type PetEmoteState } from './cute-pets'

export type DriverAsset = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }
/**
 * `root` is the outer group that the kart positions (see seatRiderOnKart). The animations drive the
 * inner group and bespoke `cute` pet rig, so victory dances and emotes never drift off the seat.
 */
export type AnimatedRider = {
  root: THREE.Object3D
  inner: THREE.Group
  headBone?: THREE.Object3D
  tailBone?: THREE.Object3D
  cute?: CutePetRig
  mixer: THREE.AnimationMixer
  drive: THREE.AnimationAction
  victory: THREE.AnimationAction
  triggerEmote: (state: PetEmoteState, duration?: number) => void
  updateVisual: (time: number, dt: number, opts?: { steer?: number; speedRatio?: number; boosting?: boolean; stateOverride?: PetEmoteState }) => void
}
/** Loaded driver GLBs by group (kept for backwards compatibility; bespoke cute pets are now primary). */
export type DriverModels = { cat: DriverAsset; dog: DriverAsset }

/** Disabled in favor of bespoke per-breed ultra-cute 3D pet faces, eyes, markings, accessories & emotes. */
export const USE_DRIVER_GLBS = false

/** Rider height in world units, from feet to top of head. */
export const RIDER_HEIGHT = 1.54
/**
 * How far up the kart body height the rider's seat sits. Keeps lower legs nestled naturally
 * inside the cockpit while shoulders, collar, accessory, and big expressive head shine clearly above the cowl.
 */
export const SEAT_DEPTH = 0.45

function buildCuteAnimatedRider(character: Character): AnimatedRider {
  const cute = buildCutePetRider(character)
  const bounds = new THREE.Box3().setFromObject(cute.root)
  const size = bounds.getSize(new THREE.Vector3())
  const scale = RIDER_HEIGHT / Math.max(0.01, size.y)
  cute.root.scale.setScalar(scale)
  cute.root.position.y = -bounds.min.y * scale

  const inner = new THREE.Group()
  inner.add(cute.root)
  const root = new THREE.Group()
  root.name = `${character.id}-cute-rider`
  root.add(inner)

  const mixer = new THREE.AnimationMixer(inner)
  const drive = mixer.clipAction(new THREE.AnimationClip('seated', 1, []))
  drive.setLoop(THREE.LoopRepeat, Infinity).play()
  const victory = mixer.clipAction(new THREE.AnimationClip('victory', 1, []))
  victory.setLoop(THREE.LoopRepeat, Infinity)

  return {
    root,
    inner,
    headBone: cute.headGroup,
    tailBone: cute.tail,
    cute,
    mixer,
    drive,
    victory,
    triggerEmote: (state, duration = 1.9) => triggerCuteEmote(cute, state, duration),
    updateVisual: (time, dt, opts) => updateCutePet(cute, time, dt, opts),
  }
}

/** Primary bespoke cute 3D pet builder used across portraits, showroom, race karts, co-op & podium. */
export function makeChibiRider(character: Character): AnimatedRider {
  return buildCuteAnimatedRider(character)
}

/** Kept compatible with callers that pass a DriverAsset; returns the bespoke unique cute pet. */
export function makeAnimatedRider(character: Character, _asset?: DriverAsset): AnimatedRider {
  return buildCuteAnimatedRider(character)
}

/** Returns undefined so every racer uses its unique bespoke cute 3D pet model. */
export function driverFor(_models: DriverModels | undefined, _character: Character): DriverAsset | undefined {
  return undefined
}

/**
 * Sit the rider inside the kart cockpit, centered laterally and positioned just behind the steering cowl
 * so the pet's big cute face, ears, collar & paws sit naturally inside the driver bay.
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
  const depthFactor = profileId === 'monster' ? 0.46 : SEAT_DEPTH
  const zBias = -0.1
  rider.root.position.set(centre.x, floor + (roof - floor) * depthFactor, centre.z + zBias)
  rider.root.scale.setScalar(THREE.MathUtils.clamp(length / 2.95, 0.98, 1.16))
  body.add(rider.root)
}
