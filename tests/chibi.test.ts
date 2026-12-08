import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { animateChibi, buildChibiRacer } from '../src/game/chibi'
import { RIDER_HEIGHT, makeChibiRider } from '../src/game/animated-rider'

describe('chibi podium racer', () => {
  it('stands with its feet on the ground and its head above the body', () => {
    for (const character of CAT_DOG_ROSTER) {
      const chibi = buildChibiRacer(character)
      const box = new THREE.Box3().setFromObject(chibi.root)
      expect(box.min.y).toBeGreaterThan(-0.02)
      expect(box.max.y).toBeGreaterThan(1.2)
    }
  })

  it('raises both arms in the MVP pose and keeps the pose relative to its step', () => {
    const chibi = buildChibiRacer(CAT_DOG_ROSTER[0])
    chibi.baseY = 1.18
    animateChibi(chibi, 0.5, 'mvp')
    expect(chibi.armL.rotation.z).toBeLessThan(-2)
    expect(chibi.armR.rotation.z).toBeGreaterThan(2)
    expect(chibi.root.position.y).toBeGreaterThanOrEqual(1.18)
  })

  it('sizes the chibi rider to RIDER_HEIGHT with its lowest point on the kart floor', () => {
    const rider = makeChibiRider(CAT_DOG_ROSTER[0])
    const box = new THREE.Box3().setFromObject(rider.root)
    expect(box.max.y - box.min.y).toBeCloseTo(RIDER_HEIGHT, 1)
    expect(box.min.y).toBeCloseTo(0, 1)
  })
})
