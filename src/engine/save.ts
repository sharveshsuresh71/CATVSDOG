/**
 * Versioned local save. Everything the player keeps between sessions lives in one JSON record so
 * it is easy to migrate. Corrupt or foreign data falls back to defaults instead of crashing.
 */
export type Locale = 'en' | 'zh-CN'
export type Quality = 'low' | 'medium' | 'high' | 'ultra'
/** One finished race on the local leaderboard (sorted by total time). */
export type RaceEntry = { name: string; character: string; time: number; place: number; bestLap: number; at: number }

export type GarageCustomization = {
  paint: string
  accent: string
  wheel: string
  decals: string[]
}

export type SaveData = {
  version: 5
  /** '' = never chosen; the game follows the browser language until the player picks one. */
  locale: Locale | ''
  musicVolume: number
  sfxVolume: number
  envVolume: number
  weatherVolume: number
  weatherPreset: string
  timeOfDay: string
  muted: boolean
  /** Steering sensitivity multiplier (0.5..2). */
  sensitivity: number
  quality: Quality
  reducedMotion: boolean
  /** Touch play: accelerate automatically. */
  autoGas: boolean
  tutorialDone: boolean
  playerName: string
  character: string
  leaderboard: RaceEntry[]
  timeTrialBests: Record<string, number>
  xp: number
  level: number
  raceCount: number
  wins: number
  achievements: string[]
  unlockedCharacterIds: string[]
  unlockedKartIds: string[]
  unlockedTrackIds: string[]
  equippedKartId: string
  equippedTrackId: string
  equippedVfxId?: string
  equippedVfxLoadout?: Record<string, string>
  equippedStuntId?: string
  equippedEmoteId?: string
  stuntAutoCycle?: boolean
  garageCustomization: GarageCustomization
}

export const SAVE_KEY = 'critterkart.save'
export const LEADERBOARD_SIZE = 10
const SAVE_VERSION = 5
const MAX_PROGRESS = 1_000_000_000
const MAX_ID_LIST = 64
const ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/
const CHARACTER_IDS = new Set([
  'hamster', 'hedgehog', 'sloth', 'redpanda', 'bunny', 'frog',
  'tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat',
  'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian',
])
const TRACK_IDS = new Set(['pet-city', 'dog-park', 'cat-kingdom', 'candy-island', 'jungle-chaos', 'volcano-rush'])
const KART_IDS = new Set(['speed', 'monster', 'rocket', 'sports', 'legendary', 'master'])

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    locale: '',
    musicVolume: 0.7,
    sfxVolume: 0.8,
    envVolume: 0.75,
    weatherVolume: 0.8,
    weatherPreset: 'auto',
    timeOfDay: 'auto',
    muted: false,
    sensitivity: 1,
    quality: 'high',
    reducedMotion: false,
    autoGas: true,
    tutorialDone: false,
    playerName: 'PLAYER',
    character: 'tiger',
    leaderboard: [],
    timeTrialBests: {},
    xp: 0,
    level: 1,
    raceCount: 0,
    wins: 0,
    achievements: [],
    unlockedCharacterIds: [...CHARACTER_IDS],
    unlockedKartIds: [...KART_IDS],
    unlockedTrackIds: [...TRACK_IDS],
    equippedKartId: 'sports',
    equippedTrackId: 'pet-city',
    garageCustomization: {
      paint: '#e76526',
      accent: '#ffd153',
      wheel: 'standard',
      decals: [],
    },
  }
}

const clamp01 = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback
const num = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? v : fallback
const boundedInt = (v: unknown, fallback: number, min: number, max = MAX_PROGRESS) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback
const isId = (value: unknown): value is string => typeof value === 'string' && ID_PATTERN.test(value)

function readIds(value: unknown, fallback: string[], allowed?: Set<string>): string[] {
  if (!Array.isArray(value)) return [...fallback]
  const ids: string[] = []
  for (const entry of value) {
    if (!isId(entry) || (allowed && !allowed.has(entry)) || ids.includes(entry)) continue
    ids.push(entry)
    if (ids.length >= MAX_ID_LIST) break
  }
  return ids.length ? ids : [...fallback]
}


function readCustomization(value: unknown, fallback: GarageCustomization): GarageCustomization {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...fallback, decals: [...fallback.decals] }
  const c = value as Record<string, unknown>
  const color = (v: unknown, defaultColor: string) => typeof v === 'string' && /^#[\da-fA-F]{6}$/.test(v) ? v.toLowerCase() : defaultColor
  return {
    paint: color(c.paint, fallback.paint),
    accent: color(c.accent, fallback.accent),
    wheel: isId(c.wheel) ? c.wheel : fallback.wheel,
    decals: readIds(c.decals, fallback.decals),
  }
}

const VFX_CAT_KEYS = new Set(['marvel', 'dc', 'movies', 'series', 'anime'])

function readVfxLoadout(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (VFX_CAT_KEYS.has(k) && isId(v)) out[k] = v
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function readTimeTrialBests(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const bests: Record<string, number> = {}
  for (const [track, time] of Object.entries(value)) {
    if (TRACK_IDS.has(track) && typeof time === 'number' && Number.isFinite(time) && time > 0) bests[track] = Math.min(time, MAX_PROGRESS)
  }
  return bests
}

/** Parse untrusted stored JSON into a valid SaveData (pure; unit tested). */
export function parseSave(raw: string | null): SaveData {
  const base = defaultSave()
  if (typeof raw !== 'string' || raw.length === 0) return base
  let data: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base
    data = parsed as Record<string, unknown>
  } catch {
    return base
  }
  // Versions 2–4 are earlier Critter Kart saves. Unknown versions are treated as foreign.
  if (data.version !== 2 && data.version !== 3 && data.version !== 4 && data.version !== SAVE_VERSION) return base

  const board = Array.isArray(data.leaderboard) ? data.leaderboard : []
  const character = typeof data.character === 'string' && CHARACTER_IDS.has(data.character) ? data.character : base.character
  // Every roster entry, kart and course is available on every save; old unlock lists are ignored.
  const unlockedCharacterIds = [...CHARACTER_IDS]
  const unlockedKartIds = [...KART_IDS]
  const unlockedTrackIds = [...TRACK_IDS]
  const equippedKartId = isId(data.equippedKartId) && KART_IDS.has(data.equippedKartId)
    ? data.equippedKartId
    : base.equippedKartId
  const equippedTrackId = isId(data.equippedTrackId) && TRACK_IDS.has(data.equippedTrackId)
    ? data.equippedTrackId
    : base.equippedTrackId

  return {
    version: SAVE_VERSION,
    locale: data.locale === 'en' || data.locale === 'zh-CN' ? data.locale : '',
    musicVolume: clamp01(data.musicVolume, base.musicVolume),
    sfxVolume: clamp01(data.sfxVolume, base.sfxVolume),
    envVolume: clamp01(data.envVolume, base.envVolume),
    weatherVolume: clamp01(data.weatherVolume, base.weatherVolume),
    weatherPreset: typeof data.weatherPreset === 'string' && ID_PATTERN.test(data.weatherPreset) ? data.weatherPreset : base.weatherPreset,
    timeOfDay: typeof data.timeOfDay === 'string' && ID_PATTERN.test(data.timeOfDay) ? data.timeOfDay : base.timeOfDay,
    muted: data.muted === true,
    sensitivity: typeof data.sensitivity === 'number' && Number.isFinite(data.sensitivity) && data.sensitivity >= 0.5 && data.sensitivity <= 2 ? data.sensitivity : base.sensitivity,
    quality: data.quality === 'low' || data.quality === 'medium' || data.quality === 'high' || data.quality === 'ultra' ? data.quality : base.quality,
    reducedMotion: data.reducedMotion === true,
    autoGas: data.autoGas !== false,
    tutorialDone: data.tutorialDone === true,
    playerName: typeof data.playerName === 'string' && data.playerName.trim() ? data.playerName.trim().slice(0, 16) : base.playerName,
    character,
    leaderboard: board
      .filter((e): e is RaceEntry => !!e && typeof e === 'object' && typeof (e as RaceEntry).name === 'string' && Number.isFinite((e as RaceEntry).time) && (e as RaceEntry).time > 0)
      .map(e => ({
        name: e.name.slice(0, 16),
        character: typeof e.character === 'string' && CHARACTER_IDS.has(e.character) ? e.character : 'hamster',
        time: e.time,
        place: Math.max(1, Math.min(8, Math.floor(num(e.place, 8)))),
        bestLap: Math.max(0, num(e.bestLap, 0)),
        at: Math.max(0, num(e.at, 0)),
      }))
      .sort(compareEntries)
      .slice(0, LEADERBOARD_SIZE),
    timeTrialBests: readTimeTrialBests(data.timeTrialBests),
    xp: boundedInt(data.xp, base.xp, 0),
    level: boundedInt(data.level, base.level, 1, 9999),
    raceCount: boundedInt(data.raceCount, base.raceCount, 0),
    wins: Math.min(boundedInt(data.wins, base.wins, 0), boundedInt(data.raceCount, base.raceCount, 0)),
    achievements: readIds(data.achievements, base.achievements),
    unlockedCharacterIds,
    unlockedKartIds,
    unlockedTrackIds,
    equippedKartId,
    equippedTrackId,
    ...(isId(data.equippedVfxId) ? { equippedVfxId: data.equippedVfxId } : {}),
    ...(readVfxLoadout(data.equippedVfxLoadout) ? { equippedVfxLoadout: readVfxLoadout(data.equippedVfxLoadout) } : {}),
    ...(isId(data.equippedStuntId) ? { equippedStuntId: data.equippedStuntId } : {}),
    ...(isId(data.equippedEmoteId) ? { equippedEmoteId: data.equippedEmoteId } : {}),
    ...(typeof data.stuntAutoCycle === 'boolean' ? { stuntAutoCycle: data.stuntAutoCycle } : {}),
    garageCustomization: readCustomization(data.garageCustomization, base.garageCustomization),
  }
}

/** Faster total time first, then better place, then earlier. */
export function compareEntries(a: RaceEntry, b: RaceEntry): number {
  return a.time - b.time || a.place - b.place || a.at - b.at
}

/** Insert a race into the bounded leaderboard. `rank` is -1 when it did not make the cut. */
export function insertEntry(board: RaceEntry[], entry: RaceEntry): { board: RaceEntry[]; rank: number } {
  const next = [...board, entry].sort(compareEntries).slice(0, LEADERBOARD_SIZE)
  return { board: next, rank: next.indexOf(entry) }
}

export class SaveStore {
  data: SaveData
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = storage ?? globalThis.localStorage
    } catch {
      // Access to the LocalStorage getter itself can throw in restricted browser contexts.
      this.storage = storage
    }
    let raw: string | null = null
    try {
      raw = this.storage?.getItem(SAVE_KEY) ?? null
    } catch {
      raw = null
    }
    this.data = parseSave(raw)
  }

  update(patch: Partial<SaveData>): void {
    let serialized: string
    try {
      serialized = JSON.stringify({ ...this.data, ...patch, version: SAVE_VERSION })
      this.data = parseSave(serialized)
    } catch {
      // Ignore malformed or cyclic runtime patches; preserve the last valid in-memory save.
      return
    }
    try {
      this.storage?.setItem(SAVE_KEY, serialized)
    } catch {
      // Private browsing or quota: the game keeps working with in-memory settings.
    }
  }
}
