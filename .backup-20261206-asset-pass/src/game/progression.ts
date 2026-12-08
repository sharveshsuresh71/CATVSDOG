import type { SaveData, SaveStore } from '../engine/save'
import type { RaceResult } from './game'
import type { GameMode } from './modes'

/** Race progression is statistical only. There is deliberately no currency or shop. */
export type RewardSummary = { xp: number; level: number; newAchievements: string[]; personalBest?: boolean }

export function awardRace(store: SaveStore, result: RaceResult, mode: GameMode): RewardSummary {
  const old = store.data
  if (mode === 'practice') return { xp: 0, level: old.level, newAchievements: [] }
  const timeTrialBests = { ...old.timeTrialBests }
  const personalBest = mode === 'time-trial' && (timeTrialBests[result.trackId] === undefined || result.time < timeTrialBests[result.trackId])
  if (personalBest) timeTrialBests[result.trackId] = result.time
  const xp = Math.max(35, 55 + (8 - result.place) * 16 + (result.place === 1 ? 30 : 0))
  const raceCount = old.raceCount + 1
  const wins = old.wins + (result.place === 1 ? 1 : 0)
  const totalXp = old.xp + xp
  const level = Math.floor(totalXp / 250) + 1
  const achievements = new Set(old.achievements)
  const newly: string[] = []
  const unlock = (id: string, condition: boolean) => {
    if (condition && !achievements.has(id)) { achievements.add(id); newly.push(id) }
  }
  unlock('first-race', raceCount >= 1)
  unlock('podium', result.place <= 3)
  unlock('first-win', wins >= 1)
  unlock('veteran', raceCount >= 10)
  unlock('time-trial', mode === 'time-trial')
  unlock('cat-dog-rivalry', mode === 'cat-vs-dog')
  unlock('champion', mode === 'championship' && result.place === 1)
  if (level >= 5) unlock('level-five', true)
  const patch: Partial<SaveData> = { xp: totalXp, level, raceCount, wins, achievements: [...achievements], timeTrialBests }
  store.update(patch)
  return { xp, level, newAchievements: newly, personalBest }
}
