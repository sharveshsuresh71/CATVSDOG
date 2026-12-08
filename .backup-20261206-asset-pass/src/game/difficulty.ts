import { CAT_DOG_ROSTER, type Character, type Species } from './characters'

/**
 * Race difficulty chooses the opponent set and how sharp those opponents drive.
 * Each level has its own ordered rival list: the first rival starts at the front of the AI grid
 * and gets the strongest skill, so the list order is the pecking order for that level.
 */
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export function isDifficulty(value: string): value is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(value)
}

export type DifficultyProfile = {
  label: string
  blurb: string
  /** Multiplies the grid's base AI skill (see SKILLS in game.ts). */
  skillScale: number
  /** Ordered opponent set, strongest first. Players never race themselves. */
  rivals: readonly Species[]
}

export const DIFFICULTY_PROFILES: Record<Difficulty, DifficultyProfile> = {
  easy: {
    label: 'Easy',
    blurb: 'Relaxed rivals who make mistakes. Good for learning the courses.',
    skillScale: 0.78,
    rivals: ['bulldog', 'corgi', 'goldenretriever', 'snowball', 'husky', 'orangecat', 'ninjacat'],
  },
  medium: {
    label: 'Medium',
    blurb: 'A balanced field with a mix of cats and dogs.',
    skillScale: 1,
    rivals: ['tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat', 'goldenretriever', 'bulldog'],
  },
  hard: {
    label: 'Hard',
    blurb: 'The fastest rivals with sharp lines and few mistakes.',
    skillScale: 1.2,
    rivals: ['dalmatian', 'shadow', 'tiger', 'ninjacat', 'husky', 'orangecat', 'corgi'],
  },
}

/**
 * Every other cat or dog for this level, in pecking order. The level's own rivals come first, then
 * any remaining roster members, so a grid can always be filled even when the player picks one of them.
 */
export function rivalsFor(difficulty: Difficulty, player: Character | null): Character[] {
  const roster: Character[] = CAT_DOG_ROSTER
  const listed = DIFFICULTY_PROFILES[difficulty].rivals
    .map(id => roster.find(character => character.id === id))
    .filter((character): character is Character => !!character && character !== player)
  const rest = roster.filter(character => character !== player && !listed.includes(character))
  return [...listed, ...rest]
}
