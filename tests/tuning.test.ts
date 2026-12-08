import { afterEach, describe, expect, it } from 'vitest'
import { BASE_KART, CONFIG } from '../src/game/config'
import { tuning } from '../src/game/tuning'

const defaults = Object.fromEntries(tuning.controls.map(control => [control.id, control.default]))

afterEach(() => {
  tuning.apply(defaults)
  tuning.activate('run')
})

describe('race tuning controls', () => {
  it('exposes current kart, camera and countdown runtime settings', () => {
    const ids = new Set(tuning.controls.map(control => control.id))
    for (const id of ['kart.maxSpeed', 'kart.accel', 'kart.turnRate', 'kart.grip', 'kart.driftGrip', 'kart.boostSpeed', 'camera.fov', 'camera.distance', 'race.countdown']) {
      expect(ids.has(id)).toBe(true)
    }
    expect(tuning.controls.every(control => control.applyMode === 'LIVE' || control.applyMode === 'NEXT_RUN')).toBe(true)
  })

  it('validates a complete patch before changing requested or active values', () => {
    const before = tuning.read()
    expect(() => tuning.apply({ 'kart.maxSpeed': 30, 'camera.fov': 999 })).toThrow()
    expect(tuning.read()).toEqual(before)
    expect(() => tuning.apply({ 'kart.maxSpeed': 25.2 })).toThrow()
    expect(() => tuning.apply({ unknown: 1 })).toThrow()
  })

  it('queues kart gameplay changes until the next run and applies camera changes live', () => {
    const speed = BASE_KART.maxSpeed
    tuning.apply({ 'kart.maxSpeed': 30, 'camera.fov': 70 })
    expect(BASE_KART.maxSpeed).toBe(speed)
    expect(CONFIG.camera.fov).toBe(70)
    expect(tuning.read().requested['kart.maxSpeed']).toBe(30)
    expect(tuning.unranked).toBe(false)

    tuning.activate('run')
    expect(BASE_KART.maxSpeed).toBe(30)
    expect(tuning.unranked).toBe(true)
  })

  it('removes unranked tuning only at a clean new-run boundary', () => {
    tuning.apply({ 'kart.accel': 20 })
    tuning.activate('run')
    expect(tuning.unranked).toBe(true)
    tuning.apply(defaults)
    expect(tuning.unranked).toBe(true)
    tuning.activate('run')
    expect(tuning.unranked).toBe(false)
  })
})
