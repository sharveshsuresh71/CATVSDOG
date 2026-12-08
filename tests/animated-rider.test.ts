import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { RIDER_HEIGHT, SEAT_DEPTH, makeAnimatedRider, seatRiderOnKart } from '../src/game/animated-rider'

describe('rider seating on a kart', () => {
  it('sits the rider inside the kart, centred over the body, with its head above the roof', () => {
    const rider = makeAnimatedRider(CAT_DOG_ROSTER[0], {
      scene: new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.6), new THREE.MeshStandardMaterial()),
      animations: [],
    })!
    // Kart body: a 2 x 1 x 3 block whose roof is at y = 1, centred on x = 0.5 (not on the origin).
    const body = new THREE.Group()
    const block = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 3), new THREE.MeshStandardMaterial())
    block.position.set(0.5, 0.5, 0)
    body.add(block)

    seatRiderOnKart(rider, body)

    expect(rider.root.parent).toBe(body)
    // Block floor at y = 0 and roof at y = 1, so the feet sit SEAT_DEPTH up the body and the head clears the roof.
    expect(rider.root.position.y).toBeCloseTo(SEAT_DEPTH, 3)
    expect(rider.root.position.y).toBeGreaterThan(0)
    expect(rider.root.position.y).toBeLessThan(1)
    expect(rider.root.position.y + RIDER_HEIGHT).toBeGreaterThan(1)
    expect(rider.root.position.x).toBeCloseTo(0.5, 3)
    expect(rider.root.position.z).toBeCloseTo(0, 3)
  })
})

describe('animated rider celebrations', () => {
  it('creates a dedicated character victory dance when the asset only provides a drive clip', () => {
    const scene = new THREE.Group()
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.6), new THREE.MeshStandardMaterial({ color: '#ffffff' })))
    const driveClip = new THREE.AnimationClip('Drive', 1, [])
    const rider = makeAnimatedRider(CAT_DOG_ROSTER[0], { scene, animations: [driveClip] })

    expect(rider).toBeDefined()
    expect(rider!.victory.getClip()).not.toBe(rider!.drive.getClip())
    expect(rider!.victory.getClip().name).toBe('tiger-victory-dance')
    expect(rider!.victory.getClip().tracks.map(track => track.name)).toEqual(expect.arrayContaining([
      '.position', '.rotation[y]', '.rotation[z]',
    ]))

    const signatures = CAT_DOG_ROSTER.map(character => {
      const dancer = makeAnimatedRider(character, { scene, animations: [driveClip] })!
      return JSON.stringify(dancer.victory.getClip().tracks.map(track => Array.from(track.values)))
    })
    expect(new Set(signatures).size).toBe(10)
  })
})
