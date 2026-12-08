import type { Stats } from './config'

export type Species =
  | 'hamster' | 'hedgehog' | 'sloth' | 'redpanda' | 'bunny' | 'frog'
  | 'tiger' | 'snowball' | 'shadow' | 'orangecat' | 'ninjacat'
  | 'goldenretriever' | 'bulldog' | 'husky' | 'corgi' | 'dalmatian'

export type AnimalGroup = 'cat' | 'dog'

export type Character = {
  id: Species
  /** i18n keys: `char.<id>.name`, `char.<id>.species`, `char.<id>.blurb`. */
  stats: Stats
  fur: string
  furDark: string
  belly: string
  kart: string
  kartAccent: string
  /** Minimap / UI accent. */
  ui: string
  /** Cat/dog collection metadata; original critter racers have no collection group. */
  group?: AnimalGroup
}

/** Racing stats total 13 for every racer so nobody is strictly better. */
export const ROSTER: Character[] = [
  { id: 'hamster', stats: { speed: 3, accel: 4, handling: 3, weight: 3 }, fur: '#f5a54a', furDark: '#c9772e', belly: '#fff1d6', kart: '#ff5f8f', kartAccent: '#ffe066', ui: '#ff7aa2' },
  { id: 'hedgehog', stats: { speed: 3, accel: 3, handling: 5, weight: 2 }, fur: '#a5714d', furDark: '#5b3a2a', belly: '#f7dcb8', kart: '#3fc4a8', kartAccent: '#fff4c8', ui: '#43d1b1' },
  { id: 'sloth', stats: { speed: 5, accel: 1, handling: 3, weight: 4 }, fur: '#9d8b76', furDark: '#5d4f43', belly: '#e9dcc6', kart: '#8a6cf0', kartAccent: '#ffd35c', ui: '#9b82ff' },
  { id: 'redpanda', stats: { speed: 4, accel: 3, handling: 2, weight: 4 }, fur: '#d9612f', furDark: '#6e2a1a', belly: '#fff3e6', kart: '#ffb020', kartAccent: '#ff5d5d', ui: '#ffa53a' },
  { id: 'bunny', stats: { speed: 2, accel: 5, handling: 4, weight: 2 }, fur: '#f7f1f5', furDark: '#d9c6d3', belly: '#ffd6e6', kart: '#6ec8ff', kartAccent: '#ff8fc7', ui: '#6ec8ff' },
  { id: 'frog', stats: { speed: 3, accel: 3, handling: 3, weight: 4 }, fur: '#6fcf5a', furDark: '#3c8f3a', belly: '#f4f19a', kart: '#ff7a45', kartAccent: '#7ef0ff', ui: '#8be06e' },

  { id: 'tiger', group: 'cat', stats: { speed: 4, accel: 3, handling: 3, weight: 3 }, fur: '#ef8b32', furDark: '#542d25', belly: '#fff0d8', kart: '#e76526', kartAccent: '#ffd153', ui: '#f59b3d' },
  { id: 'snowball', group: 'cat', stats: { speed: 3, accel: 4, handling: 4, weight: 2 }, fur: '#f5f5f2', furDark: '#8ca9c0', belly: '#d9f2ff', kart: '#63bce9', kartAccent: '#fff7e9', ui: '#8bd7f5' },
  { id: 'shadow', group: 'cat', stats: { speed: 5, accel: 2, handling: 3, weight: 3 }, fur: '#343447', furDark: '#171827', belly: '#888ba8', kart: '#403b71', kartAccent: '#e85c86', ui: '#756fe0' },
  { id: 'orangecat', group: 'cat', stats: { speed: 3, accel: 5, handling: 3, weight: 2 }, fur: '#f6a23e', furDark: '#a94f24', belly: '#fff0d0', kart: '#17a2b8', kartAccent: '#4dd0b5', ui: '#ffad48' },
  { id: 'ninjacat', group: 'cat', stats: { speed: 4, accel: 4, handling: 2, weight: 3 }, fur: '#282b3d', furDark: '#141522', belly: '#62677b', kart: '#292d42', kartAccent: '#e84d68', ui: '#e84d68' },
  { id: 'goldenretriever', group: 'dog', stats: { speed: 3, accel: 3, handling: 4, weight: 3 }, fur: '#e6ad50', furDark: '#9a6332', belly: '#fff0d3', kart: '#e6a63e', kartAccent: '#65c8a3', ui: '#edbd62' },
  { id: 'bulldog', group: 'dog', stats: { speed: 2, accel: 4, handling: 2, weight: 5 }, fur: '#bd8a68', furDark: '#583d3d', belly: '#f4d9be', kart: '#68768c', kartAccent: '#f3aa55', ui: '#c99175' },
  { id: 'husky', group: 'dog', stats: { speed: 4, accel: 3, handling: 2, weight: 4 }, fur: '#758ba0', furDark: '#354657', belly: '#f2f5f1', kart: '#d6336c', kartAccent: '#e7f4ff', ui: '#75badb' },
  { id: 'corgi', group: 'dog', stats: { speed: 3, accel: 5, handling: 2, weight: 3 }, fur: '#d58a45', furDark: '#874c31', belly: '#fff0d4', kart: '#8bc34a', kartAccent: '#f5ce62', ui: '#ed9e51' },
  { id: 'dalmatian', group: 'dog', stats: { speed: 5, accel: 3, handling: 2, weight: 3 }, fur: '#f5f2e9', furDark: '#252631', belly: '#ffffff', kart: '#ece9e2', kartAccent: '#e64c52', ui: '#e85d61' },
]

/** The ten selectable racers for CAT VS DOG. */
export const CAT_DOG_ROSTER = ROSTER.filter((character): character is Character & { group: AnimalGroup } => !!character.group)

export function characterById(id: string): Character {
  return ROSTER.find(c => c.id === id) ?? ROSTER[0]
}
