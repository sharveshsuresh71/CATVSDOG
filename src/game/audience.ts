import * as THREE from 'three'
import type { Track } from './track'
import { KitInstances, prepareKit, type PreparedKit } from './kit'

const SHIRTS = ['#ff5f8f', '#4cb8ff', '#ffd84d', '#9b79e8', '#6ed36d', '#ff9e54', '#ffffff', '#2b2f45']
const SKIN = ['#ffd9b8', '#e8b48a', '#c98b5e', '#8d5a3b']

/** Cube Pets animals that cheer from the stands. Filled by main.ts; empty means the capsule crowd. */
let crowdKit: { name: string; kit: PreparedKit }[] = []

export function setCrowdKit(models: Record<string, THREE.Object3D>): void {
  crowdKit = Object.entries(models).map(([name, root]) => ({ name, kit: prepareKit(root) }))
}

/** Pet size in world units (its largest dimension) and the yaw offset that turns it toward the track. */
const PET_SIZE = 1.25
const PET_FACING = Math.PI
/** Seats sit on the step surface; a pet's base is this far below the seat. */
const SEAT_DROP = 0.45

/** Small deterministic PRNG so the crowd looks the same on every visit to a track. */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

type Seat = {
  base: THREE.Vector3
  yaw: number
  phase: number
  shirt: THREE.Color
  skin: THREE.Color
  /** Index into `crowdKit`, and a per-pet size multiplier. */
  species: number
  scale: number
}

/**
 * Tiered grandstands along the start/finish straight with a cheering crowd. Spectators bob with a
 * wave that grows with excitement. The crowd is instanced: one draw per model part and species.
 */
export class Audience {
  private readonly bodies?: THREE.InstancedMesh
  private readonly heads?: THREE.InstancedMesh
  private readonly pets: { seats: Seat[]; instances: KitInstances }[] = []
  private readonly seats: Seat[] = []
  private readonly matrix = new THREE.Matrix4()
  private readonly quat = new THREE.Quaternion()
  private readonly position = new THREE.Vector3()
  private readonly scale3 = new THREE.Vector3()
  private readonly scale1 = new THREE.Vector3(1, 1, 1)
  private readonly up = new THREE.Vector3(0, 1, 0)

  constructor(scene: THREE.Scene, track: Track) {
    const rand = seeded(7 + Math.round(track.length))
    const sStart = Math.max(10, track.length - 92)
    const sEnd = Math.max(sStart + 4, track.length - 8)
    const stands: { pos: THREE.Vector3; yaw: number; h: number; color: THREE.Color }[] = []
    const rows = 4
    for (const side of [1, -1]) {
      for (let s = sStart; s < sEnd; s += 4) {
        const yaw = track.main.yawAt(s)
        for (let row = 0; row < rows; row += 1) {
          const lateral = side * (11 + row * 1.4)
          const base = track.main.pointAt(s, lateral)
          const h = 0.7 * (row + 1)
          stands.push({ pos: new THREE.Vector3(base.x, base.y + h / 2, base.z), yaw, h, color: new THREE.Color(row % 2 ? '#8a7aa8' : '#6d5d8f') })
          for (let k = 0; k < 3; k += 1) {
            const along = track.main.pointAt(s + 0.8 + k * 1.1, side * (11 + row * 1.4 + 0.1))
            this.seats.push({
              base: new THREE.Vector3(along.x, along.y + h + 0.45, along.z),
              yaw,
              phase: rand() * Math.PI * 2,
              shirt: new THREE.Color(SHIRTS[Math.floor(rand() * SHIRTS.length)]),
              skin: new THREE.Color(SKIN[Math.floor(rand() * SKIN.length)]),
              species: 0,
              scale: 1,
            })
          }
        }
      }
    }

    const standMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 1, 3.9), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), Math.max(1, stands.length))
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    stands.forEach((st, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.yaw)
      m.compose(st.pos, q, new THREE.Vector3(1, st.h, 1))
      standMesh.setMatrixAt(i, m)
      standMesh.setColorAt(i, st.color)
    })
    standMesh.castShadow = true
    standMesh.receiveShadow = true
    scene.add(standMesh)

    if (crowdKit.length) {
      // Each seat gets one animal species; the per-species seat lists drive one KitInstances each.
      for (const seat of this.seats) {
        seat.species = Math.floor(rand() * crowdKit.length)
        seat.scale = 0.92 + rand() * 0.16
      }
      crowdKit.forEach(({ kit }, species) => {
        const seats = this.seats.filter(seat => seat.species === species)
        this.pets.push({ seats, instances: new KitInstances(scene, kit, seats.length, { frustumCulled: false }) })
      })
    } else {
      const n = Math.max(1, this.seats.length)
      this.bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16, 0.34, 3, 6), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), n)
      this.heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 1), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 }), n)
      this.seats.forEach((seat, i) => {
        this.bodies?.setColorAt(i, seat.shirt)
        this.heads?.setColorAt(i, seat.skin)
      })
      this.bodies.castShadow = false
      this.heads.castShadow = false
      scene.add(this.bodies, this.heads)
    }
    this.update(0, 0, 0.4)
  }

  /** excitement 0..1: how hard the crowd cheers. The wave is taller and faster when it is high. */
  update(_dt: number, time: number, excitement: number): void {
    const amp = 0.04 + excitement * 0.16
    const speed = 3 + excitement * 5
    if (this.pets.length) {
      for (const group of this.pets) {
        group.seats.forEach((seat, i) => {
          const wave = Math.max(0, Math.sin(time * speed + seat.phase)) * amp
          this.quat.setFromAxisAngle(this.up, seat.yaw + PET_FACING)
          this.position.set(seat.base.x, seat.base.y - SEAT_DROP + wave, seat.base.z)
          this.scale3.setScalar(PET_SIZE * seat.scale)
          this.matrix.compose(this.position, this.quat, this.scale3)
          group.instances.set(i, this.matrix)
        })
        group.instances.commit()
      }
      return
    }
    if (!this.bodies || !this.heads) return
    this.seats.forEach((seat, i) => {
      const wave = Math.max(0, Math.sin(time * speed + seat.phase)) * amp
      this.quat.setFromAxisAngle(this.up, seat.yaw)
      this.matrix.compose(new THREE.Vector3(seat.base.x, seat.base.y + wave, seat.base.z), this.quat, this.scale1)
      this.bodies?.setMatrixAt(i, this.matrix)
      this.matrix.compose(new THREE.Vector3(seat.base.x, seat.base.y + 0.34 + wave, seat.base.z), this.quat, this.scale1)
      this.heads?.setMatrixAt(i, this.matrix)
    })
    this.bodies.instanceMatrix.needsUpdate = true
    this.heads.instanceMatrix.needsUpdate = true
  }
}
