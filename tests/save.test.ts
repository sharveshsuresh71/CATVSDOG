import { describe, expect, it } from 'vitest'
import { defaultSave, insertEntry, LEADERBOARD_SIZE, parseSave, SAVE_KEY, SaveStore } from '../src/engine/save'

describe('save', () => {
  it('falls back to defaults for missing, corrupt or foreign data', () => {
    expect(parseSave(null)).toEqual(defaultSave())
    expect(parseSave('{nope')).toEqual(defaultSave())
    expect(parseSave('[]')).toEqual(defaultSave())
    expect(parseSave(JSON.stringify({ version: 99, musicVolume: 0.1 }))).toEqual(defaultSave())
    expect(parseSave(JSON.stringify({ version: 1, musicVolume: 5 }))).toEqual(defaultSave())
  })

  it('clamps and validates fields on a partial current-version save', () => {
    const s = parseSave(JSON.stringify({ version: 5, musicVolume: 5, sfxVolume: -1, locale: 'fr', quality: 'ultra', sensitivity: 9, playerName: '  a very long player name here ' }))
    expect(s.musicVolume).toBe(1)
    expect(s.sfxVolume).toBe(0)
    expect(s.locale).toBe('')
    expect(s.quality).toBe('high')
    expect(s.sensitivity).toBe(1)
    expect(s.playerName).toBe('a very long play')
    expect(s.unlockedTrackIds).toContain('volcano-rush')
    expect(s.equippedTrackId).toBe('pet-city')
  })

  it('migrates version-2 settings and leaderboard without data loss', () => {
    const legacy = {
      version: 2,
      locale: 'zh-CN',
      musicVolume: 0.25,
      sfxVolume: 0.35,
      muted: true,
      sensitivity: 1.4,
      quality: 'medium',
      reducedMotion: true,
      autoGas: false,
      tutorialDone: true,
      playerName: 'Racer',
      character: 'hamster',
      leaderboard: [{ name: 'Racer', character: 'hamster', time: 72.5, place: 6, bestLap: 23.1, at: 1234 }],
    }
    const migrated = parseSave(JSON.stringify(legacy))
    expect(migrated.version).toBe(5)
    expect(migrated.locale).toBe('zh-CN')
    expect(migrated.musicVolume).toBe(0.25)
    expect(migrated.sfxVolume).toBe(0.35)
    expect(migrated.muted).toBe(true)
    expect(migrated.sensitivity).toBe(1.4)
    expect(migrated.quality).toBe('medium')
    expect(migrated.reducedMotion).toBe(true)
    expect(migrated.autoGas).toBe(false)
    expect(migrated.tutorialDone).toBe(true)
    expect(migrated.playerName).toBe('Racer')
    expect(migrated.character).toBe('hamster')
    expect(migrated.leaderboard).toEqual(legacy.leaderboard)
    expect(migrated.unlockedCharacterIds).toContain('hamster')
    expect(migrated.unlockedKartIds).toContain('legendary')
    expect(migrated.unlockedTrackIds).toContain('volcano-rush')
    expect(migrated.timeTrialBests).toEqual({})
  })

  it('migrates version-3 saves and sanitizes per-track time-trial records', () => {
    const migrated = parseSave(JSON.stringify({
      version: 3,
      timeTrialBests: {
        'pet-city': 61.25,
        'dog-park': -1,
        'cat-kingdom': '62',
        'not-a-track': 58,
        'candy-island': 1_500_000_000,
      },
    }))
    expect(migrated.version).toBe(5)
    expect(migrated.timeTrialBests).toEqual({ 'pet-city': 61.25, 'candy-island': 1_000_000_000 })
  })

  it('migrates the Grand Prix v4 save and strips the old coin balance while granting the full roster', () => {
    const migrated = parseSave(JSON.stringify({ version: 4, coins: 999999, unlockedCharacterIds: ['tiger'], unlockedKartIds: ['sports'], unlockedTrackIds: ['pet-city'] }))
    expect(migrated.version).toBe(5)
    expect('coins' in migrated).toBe(false)
    expect(migrated.unlockedCharacterIds).toContain('dalmatian')
    expect(migrated.unlockedKartIds).toContain('legendary')
    expect(migrated.unlockedTrackIds).toContain('volcano-rush')
  })

  it('bounds progression and deduplicates/validates unlocks and customization', () => {
    const s = parseSave(JSON.stringify({
      version: 5,
      xp: 12.9,
      level: 50000,
      raceCount: 4,
      wins: 8,
      achievements: ['first-win', 'first-win', '../bad', ''],
      unlockedCharacterIds: ['tiger', 'tiger', 'alien', 'invalid id'],
      unlockedKartIds: ['speed', 'speed', 'alien', 'rocket'],
      unlockedTrackIds: ['volcano-rush', 'volcano-rush', '../track'],
      equippedKartId: 'not-unlocked',
      equippedTrackId: 'volcano-rush',
      garageCustomization: { paint: '#ABCDEF', accent: 'red', wheel: '../wheel', decals: ['star', 'star', ''] },
    }))
    expect(s.xp).toBe(12)
    expect(s.level).toBe(9999)
    expect(s.wins).toBe(4)
    expect(s.achievements).toEqual(['first-win'])
    expect(s.unlockedCharacterIds).toContain('tiger')
    expect(s.unlockedKartIds).toContain('legendary')
    expect(s.unlockedTrackIds).toContain('volcano-rush')
    expect(s.equippedKartId).toBe('sports')
    expect(s.equippedTrackId).toBe('volcano-rush')
    expect(s.garageCustomization).toEqual({ paint: '#abcdef', accent: '#ffd153', wheel: 'standard', decals: ['star'] })
  })

  it('keeps a bounded, ordered leaderboard with place capped at eight', () => {
    let board = [] as ReturnType<typeof defaultSave>['leaderboard']
    for (let i = 0; i < LEADERBOARD_SIZE + 3; i += 1) {
      board = insertEntry(board, { name: `p${i}`, character: 'tiger', time: 60 + i, place: i + 1, bestLap: 20, at: i }).board
    }
    expect(board).toHaveLength(LEADERBOARD_SIZE)
    expect(board[0].time).toBe(60)
    const faster = insertEntry(board, { name: 'fast', character: 'tiger', time: 30, place: 1, bestLap: 10, at: 999 })
    expect(faster.rank).toBe(0)
    expect(insertEntry(board, { name: 'slow', character: 'tiger', time: 999, place: 8, bestLap: 300, at: 1 }).rank).toBe(-1)
    expect(parseSave(JSON.stringify({ version: 5, leaderboard: [{ name: 'p', time: 10, place: 99 }] })).leaderboard[0].place).toBe(8)
  })

  it('persists through storage and survives storage errors', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    new SaveStore(storage).update({ musicVolume: 0.3, locale: 'zh-CN' })
    expect(JSON.parse(mem.get(SAVE_KEY)!).musicVolume).toBe(0.3)
    expect(JSON.parse(mem.get(SAVE_KEY)!).version).toBe(5)
    expect(new SaveStore(storage).data.locale).toBe('zh-CN')
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('quota') } }
    const store = new SaveStore(broken)
    expect(() => store.update({ muted: true })).not.toThrow()
    expect(store.data.muted).toBe(true)
  })
})
