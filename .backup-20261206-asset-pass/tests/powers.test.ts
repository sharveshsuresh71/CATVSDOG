import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { ITEM_KINDS } from '../src/game/config'
import { KART_PROFILES } from '../src/game/kartModel'
import { applyKartPerk, KART_PERKS, POWERS, powerFor } from '../src/game/powers'
import { BASE_KART } from '../src/game/config'

describe('racer powers', () => {
  it('gives each of the ten cats and dogs its own named power', () => {
    const names = CAT_DOG_ROSTER.map(c => powerFor(c.id)?.name)
    expect(names.every(Boolean)).toBe(true)
    expect(new Set(names).size).toBe(CAT_DOG_ROSTER.length)
  })

  it('keeps every power on a real cooldown with a valid effect', () => {
    for (const character of CAT_DOG_ROSTER) {
      const power = POWERS[character.id]!
      expect(power.cooldown).toBeGreaterThanOrEqual(10)
      expect(power.cooldown).toBeLessThanOrEqual(20)
      if (power.effect.fire) expect(ITEM_KINDS).toContain(power.effect.fire)
      if (power.effect.boost) {
        expect(power.effect.boost[0]).toBeGreaterThan(0)
        expect(power.effect.boost[1]).toBeGreaterThan(1)
      }
      expect(['burst','frost','smoke','gold','sparkle','slam','sled','zoom','bounce']).toContain(power.vfx)
      expect(power.effect.boost || power.effect.shield || power.effect.cheese || power.effect.cancelDrift || power.effect.fire).toBeTruthy()
    }
  })
})

describe('kart perks', () => {
  it('gives each vehicle class its own perk entry', () => {
    expect(KART_PROFILES.map(p => p.id).every(id => KART_PERKS[id])).toBe(true)
  })

  it('changes only the stats its perk names', () => {
    for (const profile of KART_PROFILES) {
      const next = applyKartPerk(BASE_KART, profile.id)
      const changed = Object.keys(BASE_KART).filter(key => (next as Record<string, unknown>)[key] !== (BASE_KART as unknown as Record<string, unknown>)[key])
      expect(changed.length).toBeGreaterThan(0)
      expect(changed.length).toBeLessThanOrEqual(2)
    }
  })

  it('leaves the spec alone for an unknown kart', () => {
    expect(applyKartPerk(BASE_KART, 'mystery')).toBe(BASE_KART)
  })
})
