import * as THREE from 'three'
import type { Character } from './characters'

/**
 * A chibi racer for the podium: a humanoid body with round limbs and a big head, wearing the cat or
 * dog head of its species. The root stands on y = baseY, facing +z.
 */
export type ChibiRacer = {
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  /** Height of the step or ground the character stands on. The caller sets this with the position. */
  baseY: number
}

const HIP_Y = 0.5
const SHOULDER_Y = 1.02
const HEAD_Y = 1.42
const CHIBI_SCALE = 0.8

/** Dog racers get a dog head, everyone else a cat head. */
export function buildChibiRacer(character: Character): ChibiRacer {
  const dog = character.group === 'dog'
  const fur = new THREE.MeshStandardMaterial({ color: character.fur, roughness: 0.6 })
  const furDark = new THREE.MeshStandardMaterial({ color: character.furDark, roughness: 0.65 })
  const belly = new THREE.MeshStandardMaterial({ color: character.belly, roughness: 0.6 })
  const ink = new THREE.MeshStandardMaterial({ color: '#1b1420', roughness: 0.35 })
  const shine = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 })
  const pink = new THREE.MeshStandardMaterial({ color: '#ff8fb3', roughness: 0.5 })

  const root = new THREE.Group()
  root.scale.setScalar(CHIBI_SCALE)
  const body = new THREE.Group()
  root.add(body)

  // Torso with a lighter belly.
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), fur)
  torso.scale.set(1, 1.05, 0.92)
  torso.position.y = 0.92
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), belly)
  tummy.scale.set(1, 1.1, 0.45)
  tummy.position.set(0, 0.9, 0.34)
  body.add(torso, tummy)

  // Stubby legs with round feet, pivoting at the hips.
  const legL = new THREE.Group()
  legL.position.set(-0.18, HIP_Y, 0)
  const legR = new THREE.Group()
  legR.position.set(0.18, HIP_Y, 0)
  for (const leg of [legL, legR]) {
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.2, 4, 10), furDark)
    shin.position.y = -0.2
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), furDark)
    foot.scale.set(1, 0.55, 1.35)
    foot.position.set(0, -0.4, 0.06)
    leg.add(shin, foot)
    body.add(leg)
  }

  // Arms, pivoting at the shoulders so they can be raised in a cheer.
  const armL = new THREE.Group()
  armL.position.set(-0.4, SHOULDER_Y, 0)
  const armR = new THREE.Group()
  armR.position.set(0.4, SHOULDER_Y, 0)
  for (const arm of [armL, armR]) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 8), fur)
    upper.position.y = -0.2
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), fur)
    hand.position.y = -0.44
    arm.add(upper, hand)
    body.add(arm)
  }

  // Head: big round skull, eyes and cheeks.
  const head = new THREE.Group()
  head.position.set(0, HEAD_Y, 0)
  body.add(head)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), fur)
  skull.scale.set(1, 0.92, 0.95)
  head.add(skull)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), ink)
    eye.scale.set(1, 1.2, 0.6)
    eye.position.set(side * 0.18, 0.04, 0.44)
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), shine)
    glint.position.set(side * 0.2, 0.08, 0.53)
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pink)
    cheek.scale.set(1, 0.6, 0.5)
    cheek.position.set(side * 0.3, -0.12, 0.4)
    head.add(eye, glint, cheek)
  }

  if (dog) {
    // Dog: floppy ears, a light muzzle and a black nose.
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), furDark)
      ear.scale.set(0.32, 0.72, 0.24)
      ear.position.set(side * 0.44, -0.08, 0.02)
      ear.rotation.z = side * 0.2
      head.add(ear)
    }
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), belly)
    muzzle.scale.set(1, 0.8, 0.9)
    muzzle.position.set(0, -0.14, 0.36)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), ink)
    nose.position.set(0, -0.02, 0.52)
    head.add(muzzle, nose)
  } else {
    // Cat: pointed ears with pink insides, a pink nose and whiskers.
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 3), fur)
      ear.position.set(side * 0.28, 0.48, 0)
      ear.rotation.z = -side * 0.28
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 3), pink)
      inner.position.set(side * 0.28, 0.46, 0.06)
      inner.rotation.z = -side * 0.28
      head.add(ear, inner)
      for (const tilt of [-0.12, 0, 0.12]) {
        const whisker = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.012), ink)
        whisker.position.set(side * 0.36, -0.08 + tilt, 0.46)
        whisker.rotation.z = side * tilt * 2
        head.add(whisker)
      }
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.05, 3), pink)
    nose.rotation.z = Math.PI
    nose.position.set(0, -0.06, 0.5)
    head.add(nose)
  }

  // Tail: a cat's tail curls up, a dog's sticks out and wags.
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(dog ? 0.09 : 0.07, 0.5, 4, 8), dog ? fur : furDark)
  tail.position.set(0, 0.72, -0.42)
  tail.rotation.x = dog ? -0.5 : -0.9
  body.add(tail)

  return { root, body, head, armL, armR, legL, legR, baseY: 0 }
}

/**
 * The podium pose. `mvp` is the winner's dance: a big hop, a slow spin, both arms up and the head
 * bobbing. `cheer` is the smaller one for second and third: a short hop and alternate arm waves.
 */
export function animateChibi(chibi: ChibiRacer, t: number, mode: 'mvp' | 'cheer'): void {
  const big = mode === 'mvp'
  const hop = Math.abs(Math.sin(t * (big ? 4.2 : 3))) * (big ? 0.28 : 0.12)
  chibi.root.position.y = chibi.baseY + hop
  chibi.body.rotation.y = big ? t * 1.4 : Math.sin(t * 2) * 0.35
  const wave = Math.sin(t * (big ? 8 : 5))
  const base = big ? 2.7 : 2.3
  const amp = big ? 0.12 : 0.35
  chibi.armL.rotation.z = -(base + amp * wave)
  chibi.armR.rotation.z = base - amp * wave
  chibi.head.rotation.z = Math.sin(t * 6) * (big ? 0.12 : 0.05)
  chibi.legL.rotation.x = big ? 0 : Math.sin(t * 6) * 0.2
  chibi.legR.rotation.x = big ? 0 : -Math.sin(t * 6) * 0.2
}
