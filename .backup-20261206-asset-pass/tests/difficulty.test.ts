import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { CONFIG } from '../src/game/config'
import { DIFFICULTIES, DIFFICULTY_PROFILES, isDifficulty, rivalsFor } from '../src/game/difficulty'

describe('difficulty levels and opponent sets', () => {
  it('offers exactly Easy, Medium and Hard, in that order', () => {
    expect([...DIFFICULTIES]).toEqual(['easy', 'medium', 'hard'])
    expect(DIFFICULTIES.map(id => DIFFICULTY_PROFILES[id].label)).toEqual(['Easy', 'Medium', 'Hard'])
    expect(isDifficulty('hard')).toBe(true)
    expect(isDifficulty('competitive')).toBe(false)
  })

  it('makes each level harder than the last', () => {
    const scales = DIFFICULTIES.map(id => DIFFICULTY_PROFILES[id].skillScale)
    expect(scales[0]).toBeLessThan(scales[1])
    expect(scales[1]).toBeLessThan(scales[2])
  })

  it('gives every level a full grid of distinct rivals for every selectable racer', () => {
    const racersNeeded = CONFIG.race.racers - 1
    for (const difficulty of DIFFICULTIES) {
      for (const player of CAT_DOG_ROSTER) {
        const order = rivalsFor(difficulty, player)
        expect(order).toHaveLength(CAT_DOG_ROSTER.length - 1)
        expect(order).not.toContain(player)
        expect(new Set(order).size).toBe(order.length)
        expect(order.slice(0, racersNeeded)).toHaveLength(racersNeeded)
      }
    }
  })

  it('puts each level\'s own rivals first, in pecking order', () => {
    for (const difficulty of DIFFICULTIES) {
      const listed = DIFFICULTY_PROFILES[difficulty].rivals
      const order = rivalsFor(difficulty, null).map(c => c.id)
      expect(order.slice(0, listed.length)).toEqual([...listed])
    }
  })

  it('keeps the strongest racers for Hard and the lighter ones for Easy', () => {
    const easy = rivalsFor('easy', null).slice(0, 7).map(c => c.id)
    const hard = rivalsFor('hard', null).slice(0, 7).map(c => c.id)
    expect(hard).toContain('dalmatian')
    expect(hard).toContain('shadow')
    expect(easy).not.toContain('dalmatian')
    expect(easy).not.toContain('shadow')
    expect(easy.sort()).not.toEqual(hard.sort())
  })

  it('swaps the player out of an opponent set without shrinking the grid', () => {
    const tiger = CAT_DOG_ROSTER.find(c => c.id === 'tiger')!
    const order = rivalsFor('hard', tiger).map(c => c.id)
    expect(order).not.toContain('tiger')
    expect(order.slice(0, 7)).toHaveLength(7)
  })
})
