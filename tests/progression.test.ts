import { describe, expect, it } from 'vitest'
import { defaultSave, SaveStore } from '../src/engine/save'
import { awardRace } from '../src/game/progression'
import type { RaceResult } from '../src/game/game'

function memoryStore(): SaveStore {
  const values = new Map<string, string>()
  return new SaveStore({ getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value) } })
}
function raceResult(mode: RaceResult['mode'], trackId: RaceResult['trackId'], time: number): RaceResult {
  const bestLap = time / 3
  return { rows: [{ place: 1, character: 'tiger', time, bestLap, me: true, estimated: false }], place: 1, time, bestLap, character: 'tiger', mode, trackId }
}

describe('game progression', () => {
  it('keeps all characters, karts and tracks available without a currency economy', () => {
    const save = defaultSave()
    expect(save.unlockedCharacterIds.length).toBeGreaterThan(1)
    expect(save.unlockedKartIds).toContain('legendary')
    expect(save.unlockedTrackIds).toContain('volcano-rush')
    expect('coins' in save).toBe(false)
  })
  it('keeps a separate fastest Time Trial record for each track', () => {
    const store = memoryStore()
    expect(awardRace(store, raceResult('time-trial', 'pet-city', 72.5), 'time-trial').personalBest).toBe(true)
    expect(store.data.timeTrialBests).toEqual({ 'pet-city': 72.5 })
    expect(awardRace(store, raceResult('time-trial', 'pet-city', 73), 'time-trial').personalBest).toBe(false)
    expect(awardRace(store, raceResult('time-trial', 'dog-park', 81), 'time-trial').personalBest).toBe(true)
    expect(store.data.timeTrialBests).toEqual({ 'pet-city': 72.5, 'dog-park': 81 })
  })
  it('does not grant race progression in Practice / Joyride', () => {
    const store = memoryStore()
    const before = defaultSave()
    expect(awardRace(store, raceResult('practice', 'pet-city', 66), 'practice')).toEqual({ xp: 0, level: before.level, newAchievements: [] })
    expect(store.data).toEqual(before)
  })
})
