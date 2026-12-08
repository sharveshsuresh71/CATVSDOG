import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { CHARACTER_THEMES } from '../src/game/themes'

describe('character intro themes', () => {
  it('gives every cat and dog a motto and a four-note motif', () => {
    for (const character of CAT_DOG_ROSTER) {
      const theme = CHARACTER_THEMES[character.id]
      expect(theme, character.id).toBeDefined()
      expect(theme!.motto.length).toBeGreaterThan(5)
      expect(theme!.notes).toHaveLength(4)
    }
  })

  it('keeps the motifs distinct so each racer sounds different', () => {
    const motifs = CAT_DOG_ROSTER.map(c => CHARACTER_THEMES[c.id]!.notes.join(','))
    expect(new Set(motifs).size).toBe(CAT_DOG_ROSTER.length)
  })
})
