import { describe, expect, it } from 'vitest'
import { CAT_DOG_ROSTER } from '../src/game/characters'
import { ITEM_KINDS } from '../src/game/config'
import { GAME_MODES, modeUsesItems } from '../src/game/modes'
import { KART_PROFILES } from '../src/game/kartModel'
import { TRACKS, TRACK_LAYOUTS, TRACK_PALETTES } from '../src/game/track-data'

describe('CAT VS DOG content', () => {
  it('exposes the ten requested selectable cats and dogs with balanced character stats', () => {
    expect(CAT_DOG_ROSTER.map(character => character.id)).toEqual([
      'tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat',
      'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian',
    ])
    expect(CAT_DOG_ROSTER.filter(character => character.group === 'cat')).toHaveLength(5)
    expect(CAT_DOG_ROSTER.filter(character => character.group === 'dog')).toHaveLength(5)
    expect(CAT_DOG_ROSTER.every(character => Object.values(character.stats).reduce((sum, value) => sum + value, 0) === 13)).toBe(true)
    expect(new Set(CAT_DOG_ROSTER.map(character => JSON.stringify(character.stats))).size).toBe(10)
  })

  it('provides all five distinct kart profiles with individual stat combinations', () => {
    expect(KART_PROFILES.map(kart => kart.id)).toEqual(['speed', 'monster', 'rocket', 'sports', 'legendary'])
    expect(new Set(KART_PROFILES.map(kart => JSON.stringify(kart.stats))).size).toBe(5)
  })

  it('provides six separate named course layouts with shortcuts and item placements', () => {
    expect(TRACKS.map(track => track.id)).toEqual([
      'pet-city', 'dog-park', 'cat-kingdom', 'candy-island', 'jungle-chaos', 'volcano-rush',
    ])
    const layouts = TRACKS.map(track => TRACK_LAYOUTS[track.id])
    expect(new Set(layouts.map(layout => JSON.stringify(layout.points))).size).toBe(6)
    for (const layout of layouts) {
      expect(layout.points.length).toBeGreaterThanOrEqual(18)
      expect(layout.shortcut.via.length).toBeGreaterThan(0)
      expect(layout.itemsAt.length).toBeGreaterThan(0)
      expect(layout.padsAt.length).toBeGreaterThan(0)
    }
    expect(Object.keys(TRACK_PALETTES)).toHaveLength(6)
  })

  it('keeps every requested arcade mode and item in the active game catalogs', () => {
    expect(GAME_MODES.map(mode => mode.id)).toEqual([
      'quick-race', 'championship', 'time-trial', 'cat-vs-dog', 'elimination', 'practice',
    ])
    expect(modeUsesItems('time-trial')).toBe(false)
    expect(GAME_MODES.filter(mode => mode.id !== 'time-trial').every(mode => modeUsesItems(mode.id))).toBe(true)
    expect(ITEM_KINDS).toEqual(['fish', 'bone', 'banana', 'cheese', 'rocket', 'bubble', 'paw', 'thunder'])
  })
})
