export const GAME_MODES = [
  { id: 'quick-race', label: 'mode.quickRace' },
  { id: 'championship', label: 'mode.championship' },
  { id: 'time-trial', label: 'mode.timeTrial' },
  { id: 'cat-vs-dog', label: 'mode.catVsDog' },
  { id: 'elimination', label: 'mode.elimination' },
  { id: 'practice', label: 'mode.practice' },
  { id: 'coop', label: 'mode.coop' },
] as const

export type GameMode = (typeof GAME_MODES)[number]['id']

export function isGameMode(value: string): value is GameMode {
  return GAME_MODES.some(mode => mode.id === value)
}

/** Time Trial keeps the shared eight-racer grid but removes item pickups and attacks. */
export function modeUsesItems(mode: GameMode): boolean {
  return mode !== 'time-trial'
}
