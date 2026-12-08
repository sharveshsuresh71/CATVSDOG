import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { BASE_KART } from '../src/game/config'
import { ANIMAL_TRAITS, applyAnimalTrait } from '../src/game/powers'

describe('animal traits', () => {
  it('gives every cat and dog a trait', () => {
    for (const c of CAT_DOG_ROSTER) expect(ANIMAL_TRAITS[c.id], c.id).toBeDefined()
  })

  it('changes exactly one stat per animal', () => {
    for (const c of CAT_DOG_ROSTER) {
      const next = applyAnimalTrait(BASE_KART, c.id) as unknown as Record<string, number>
      const base = BASE_KART as unknown as Record<string, number>
      const changed = Object.keys(base).filter(k => next[k] !== base[k])
      expect(changed, c.id).toHaveLength(1)
    }
  })
})
