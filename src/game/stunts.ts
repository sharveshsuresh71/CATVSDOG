import type { CuteParticleShape } from './cute-pets'

export type StuntCategory = 'flips' | 'rolls' | 'spins' | 'wheelies' | 'extreme'

export type StuntDef = {
  id: string
  num: number
  name: string
  category: StuntCategory
  icon: string
  color: string
  duration: number
  hopHeight: number
  points: number
  nitroGain: number
  boostSec: number
  boostMul: number
  particle: CuteParticleShape
  blurb: string
}

export type StuntPose = {
  rx: number
  ry: number
  rz: number
  dy: number
  scaleX: number
  scaleY: number
  riderJump: number
  riderSpin: number
}

export const STUNT_CATEGORIES: readonly StuntCategory[] = ['flips', 'rolls', 'spins', 'wheelies', 'extreme']

export const STUNT_CATEGORY_LABEL: Record<StuntCategory, string> = {
  flips: 'Flips',
  rolls: 'Rolls',
  spins: 'Spins',
  wheelies: 'Wheelies',
  extreme: 'Extreme',
}

/** Unique keyboard modifier key for each of the 5 stunt categories (hold key + press 1–6). */
export const STUNT_CATEGORY_KEY: Record<StuntCategory, { key: string; code: string; color: string; icon: string }> = {
  flips: { key: 'T', code: 'KeyT', color: '#ff6b9d', icon: '🔄' },
  rolls: { key: 'Y', code: 'KeyY', color: '#45ecff', icon: '🌀' },
  spins: { key: 'U', code: 'KeyU', color: '#ffe066', icon: '🎯' },
  wheelies: { key: 'B', code: 'KeyB', color: '#ff8a3d', icon: '🚀' },
  extreme: { key: 'V', code: 'KeyV', color: '#c084fc', icon: '👑' },
}

/**
 * 30 distinct default 3D stunts (6 per category). Every stunt is unlocked by default,
 * executable both mid-race (T/V/Z, ramp trick, or Stunt Column click) and previewable in 3D!
 */
export const STUNT_CATALOG: StuntDef[] = [
  // ─── FLIPS (1–6) ─────────────────────────────────────────────────
  { id: 'backflip', num: 1, name: 'Classic Backflip', category: 'flips', icon: '🔄', color: '#ff6b9d', duration: 0.72, hopHeight: 1.55, points: 150, nitroGain: 12, boostSec: 0.55, boostMul: 1.15, particle: 'star', blurb: 'Crisp backwards 360 pitch rotation.' },
  { id: 'frontflip', num: 2, name: 'Turbo Frontflip', category: 'flips', icon: '🔃', color: '#45d4ff', duration: 0.70, hopHeight: 1.5, points: 150, nitroGain: 12, boostSec: 0.55, boostMul: 1.15, particle: 'sparkle', blurb: 'High-speed forward 360 dive flip.' },
  { id: 'double-backflip', num: 3, name: 'Double Backflip', category: 'flips', icon: '💫', color: '#ff4d6d', duration: 0.96, hopHeight: 2.25, points: 320, nitroGain: 18, boostSec: 0.75, boostMul: 1.2, particle: 'star', blurb: 'Sky-high twin backwards rotation.' },
  { id: 'double-frontflip', num: 4, name: 'Double Frontflip', category: 'flips', icon: '⚡', color: '#ffd84d', duration: 0.94, hopHeight: 2.2, points: 320, nitroGain: 18, boostSec: 0.75, boostMul: 1.2, particle: 'bolt', blurb: 'Blistering twin forward tumble.' },
  { id: 'misty-flip', num: 5, name: 'Misty Half-Twist', category: 'flips', icon: '🌫️', color: '#9cf6ff', duration: 0.84, hopHeight: 1.85, points: 240, nitroGain: 15, boostSec: 0.65, boostMul: 1.17, particle: 'snowflake', blurb: 'Off-axis frontflip with stylish sideways snap.' },
  { id: 'superman-vault', num: 6, name: 'Superman Vault', category: 'flips', icon: '🦸', color: '#ff8a3d', duration: 0.82, hopHeight: 1.9, points: 250, nitroGain: 15, boostSec: 0.68, boostMul: 1.18, particle: 'sparkle', blurb: 'Soaring nose-up vault as rider leaps free!' },

  // ─── ROLLS (7–12) ────────────────────────────────────────────────
  { id: 'barrel-left', num: 7, name: 'Barrel Roll Left', category: 'rolls', icon: '↩️', color: '#5ef2c8', duration: 0.64, hopHeight: 1.25, points: 130, nitroGain: 10, boostSec: 0.5, boostMul: 1.14, particle: 'sparkle', blurb: 'Snappy 360 aero roll to the left.' },
  { id: 'barrel-right', num: 8, name: 'Barrel Roll Right', category: 'rolls', icon: '↪️', color: '#45ecff', duration: 0.64, hopHeight: 1.25, points: 130, nitroGain: 10, boostSec: 0.5, boostMul: 1.14, particle: 'sparkle', blurb: 'Snappy 360 aero roll to the right.' },
  { id: 'double-barrel', num: 9, name: 'Double Barrel Roll', category: 'rolls', icon: '🌀', color: '#7b68ff', duration: 0.88, hopHeight: 1.75, points: 270, nitroGain: 16, boostSec: 0.7, boostMul: 1.18, particle: 'star', blurb: 'Rapid-fire 720 twin barrel roll.' },
  { id: 'corkscrew-360', num: 10, name: 'Corkscrew 360', category: 'rolls', icon: '🔩', color: '#ffb84d', duration: 0.78, hopHeight: 1.65, points: 220, nitroGain: 14, boostSec: 0.62, boostMul: 1.16, particle: 'bolt', blurb: 'Diagonal helix combining roll and yaw.' },
  { id: 'corkscrew-720', num: 11, name: 'Hyper Cork 720', category: 'rolls', icon: '🌪️', color: '#ff52b8', duration: 1.02, hopHeight: 2.15, points: 360, nitroGain: 20, boostSec: 0.8, boostMul: 1.21, particle: 'sakura', blurb: 'Pro-tier double diagonal corkscrew!' },
  { id: 'kickflip-twist', num: 12, name: 'Kart Kickflip', category: 'rolls', icon: '🛹', color: '#6ee7ff', duration: 0.68, hopHeight: 1.4, points: 190, nitroGain: 13, boostSec: 0.58, boostMul: 1.15, particle: 'paw', blurb: 'Skate-style under-roll while rider hovers.' },

  // ─── SPINS (13–18) ───────────────────────────────────────────────
  { id: 'flat-360', num: 13, name: 'Flat 360 Spin', category: 'spins', icon: '🎯', color: '#ffe066', duration: 0.62, hopHeight: 0.95, points: 120, nitroGain: 10, boostSec: 0.48, boostMul: 1.13, particle: 'star', blurb: 'Clean level helicopter 360 twirl.' },
  { id: 'reverse-360', num: 14, name: 'Switch 360 Spin', category: 'spins', icon: '🔁', color: '#ff9a52', duration: 0.62, hopHeight: 0.95, points: 120, nitroGain: 10, boostSec: 0.48, boostMul: 1.13, particle: 'sparkle', blurb: 'Counter-clockwise razor 360 spin.' },
  { id: 'hurricane-720', num: 15, name: 'Hurricane 720', category: 'spins', icon: '💨', color: '#42f59e', duration: 0.86, hopHeight: 1.45, points: 260, nitroGain: 16, boostSec: 0.68, boostMul: 1.18, particle: 'bubble', blurb: 'Double-whip 720 gale rotation.' },
  { id: 'tornado-1080', num: 16, name: 'Tornado 1080', category: 'spins', icon: '🌪️', color: '#38e2ff', duration: 1.05, hopHeight: 1.85, points: 390, nitroGain: 21, boostSec: 0.82, boostMul: 1.22, particle: 'bolt', blurb: 'Dizzying triple 1080 cyclone spin!' },
  { id: 'drift-donut', num: 17, name: 'Drift Donut Pop', category: 'spins', icon: '🍩', color: '#ff85b3', duration: 0.74, hopHeight: 0.55, points: 170, nitroGain: 13, boostSec: 0.55, boostMul: 1.15, particle: 'heart', blurb: 'Low tilted power-donut with tail flare.' },
  { id: 'sidewinder-snap', num: 18, name: 'Sidewinder Whip', category: 'spins', icon: '🐍', color: '#a8ff60', duration: 0.66, hopHeight: 1.1, points: 160, nitroGain: 12, boostSec: 0.54, boostMul: 1.15, particle: 'sparkle', blurb: 'Sharp left-right airborne whip snap.' },

  // ─── WHEELIES (19–24) ────────────────────────────────────────────
  { id: 'sky-wheelie', num: 19, name: 'Sky Wheelie', category: 'wheelies', icon: '🚀', color: '#ff7b3a', duration: 0.82, hopHeight: 0.32, points: 140, nitroGain: 12, boostSec: 0.62, boostMul: 1.17, particle: 'bolt', blurb: 'Pop the nose straight up and roar!' },
  { id: 'nose-manual', num: 20, name: 'Nose Manual', category: 'wheelies', icon: '⚖️', color: '#ffd166', duration: 0.80, hopHeight: 0.28, points: 150, nitroGain: 12, boostSec: 0.56, boostMul: 1.15, particle: 'star', blurb: 'Balance dramatically on the front tires.' },
  { id: 'bunny-double', num: 21, name: 'Double Bunny Hop', category: 'wheelies', icon: '🐰', color: '#ffa8d8', duration: 0.76, hopHeight: 1.15, points: 140, nitroGain: 11, boostSec: 0.52, boostMul: 1.14, particle: 'heart', blurb: 'Twin joyful spring-loaded bounces!' },
  { id: 'lowrider-bounce', num: 22, name: 'Lowrider Groove', category: 'wheelies', icon: '🎶', color: '#c084fc', duration: 0.88, hopHeight: 0.62, points: 175, nitroGain: 13, boostSec: 0.58, boostMul: 1.15, particle: 'note', blurb: 'Triple rhythmic hydraulic rock-and-hop.' },
  { id: 'two-wheel-tilt', num: 23, name: 'Ski Two-Wheel', category: 'wheelies', icon: '⛷️', color: '#5ce1e6', duration: 0.84, hopHeight: 0.26, points: 180, nitroGain: 13, boostSec: 0.6, boostMul: 1.16, particle: 'snowflake', blurb: 'Balance smoothly up on two side wheels.' },
  { id: 'pogo-rocket', num: 24, name: 'Pogo Rocket Hop', category: 'wheelies', icon: '🧨', color: '#ff4f5a', duration: 0.78, hopHeight: 1.95, points: 210, nitroGain: 14, boostSec: 0.64, boostMul: 1.17, particle: 'star', blurb: 'Squash deep then launch vertically sky-high.' },

  // ─── EXTREME (25–30) ─────────────────────────────────────────────
  { id: 'rodeo-grab', num: 25, name: 'Rodeo Flip 540', category: 'extreme', icon: '🤠', color: '#ffad42', duration: 0.94, hopHeight: 2.05, points: 330, nitroGain: 19, boostSec: 0.78, boostMul: 1.2, particle: 'star', blurb: 'Wild diagonal backflip mixed with spin!' },
  { id: 'meteor-twist', num: 26, name: 'Meteor Crash Twist', category: 'extreme', icon: '☄️', color: '#ff3b5c', duration: 0.96, hopHeight: 2.35, points: 380, nitroGain: 20, boostSec: 0.82, boostMul: 1.22, particle: 'bolt', blurb: 'Blazing high-arc corkscrew slam landing.' },
  { id: 'pendulum-swing', num: 27, name: 'Pendulum Cradle', category: 'extreme', icon: '🪩', color: '#e879f9', duration: 0.86, hopHeight: 1.55, points: 245, nitroGain: 15, boostSec: 0.66, boostMul: 1.17, particle: 'sparkle', blurb: 'Inverted rock-a-bye sway right in midair!' },
  { id: 'starfish-float', num: 28, name: 'Zero-G Star Float', category: 'extreme', icon: '🌟', color: '#8be9ff', duration: 0.98, hopHeight: 2.1, points: 290, nitroGain: 17, boostSec: 0.72, boostMul: 1.19, particle: 'crown', blurb: 'Dreamy anti-gravity hover & rider twirl.' },
  { id: 'tailwhip-surge', num: 29, name: 'BMX Tailwhip', category: 'extreme', icon: '🔥', color: '#ff6d1f', duration: 0.78, hopHeight: 1.55, points: 260, nitroGain: 16, boostSec: 0.7, boostMul: 1.19, particle: 'paw', blurb: 'Kart whips 360 underneath a steady rider!' },
  { id: 'apex-legend', num: 30, name: 'Apex Legend Combo', category: 'extreme', icon: '👑', color: '#ffd829', duration: 1.12, hopHeight: 2.55, points: 500, nitroGain: 25, boostSec: 0.92, boostMul: 1.25, particle: 'crown', blurb: 'Signature backflip + barrel roll + 360 spin!' },
]

export const STUNT_IDS = new Set(STUNT_CATALOG.map(s => s.id))

export function stuntById(id: string | undefined): StuntDef {
  if (id) {
    const found = STUNT_CATALOG.find(s => s.id === id)
    if (found) return found
  }
  return STUNT_CATALOG[0]
}

export function stuntsInCategory(category: StuntCategory): StuntDef[] {
  return STUNT_CATALOG.filter(s => s.category === category)
}

/** Returns the exact keyboard combo parts (e.g. { mod: 'T', digit: '1' }) for any of the 30 stunts. */
export function stuntKeyParts(stunt: StuntDef): { mod: string; digit: string; index: number } {
  const list = stuntsInCategory(stunt.category)
  const idx = Math.max(0, list.findIndex(s => s.id === stunt.id))
  return { mod: STUNT_CATEGORY_KEY[stunt.category].key, digit: String(idx + 1), index: idx }
}

/** Human-readable keyboard shortcut like "T+1" .. "V+6". */
export function stuntKeyHint(stunt: StuntDef): string {
  const { mod, digit } = stuntKeyParts(stunt)
  return `${mod}+${digit}`
}

/** Look up a stunt by its category chord and 0-based digit slot (0..5). */
export function stuntByChord(category: StuntCategory, slot0to5: number): StuntDef | null {
  const list = stuntsInCategory(category)
  return list[slot0to5] ?? null
}

const TAU = Math.PI * 2
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const arc = (t: number) => Math.sin(t * Math.PI)
const smoothBell = (t: number) => Math.pow(Math.sin(t * Math.PI), 0.75)

/** Evaluates a distinct 3D local transform offset for any of the 30 stunts at progress t in [0, 1]. */
export function evaluateStuntPose(stunt: StuntDef, rawT: number): StuntPose {
  const t = Math.max(0, Math.min(1, rawT))
  const e = easeInOut(t)
  const a = arc(t)
  const b = smoothBell(t)
  let rx = 0
  let ry = 0
  let rz = 0
  let dy = a * stunt.hopHeight
  let scaleX = 1
  let scaleY = 1
  let riderJump = 0
  let riderSpin = 0

  switch (stunt.id) {
    case 'backflip': rx = -e * TAU; break
    case 'frontflip': rx = e * TAU; break
    case 'double-backflip': rx = -e * TAU * 2; break
    case 'double-frontflip': rx = e * TAU * 2; break
    case 'misty-flip': rx = e * TAU; rz = Math.sin(t * TAU) * 0.9; ry = Math.sin(t * Math.PI) * 1.1; break
    case 'superman-vault': rx = -b * 0.65; riderJump = a * 0.62; ry = Math.sin(t * TAU) * 0.25; break

    case 'barrel-left': rz = e * TAU; break
    case 'barrel-right': rz = -e * TAU; break
    case 'double-barrel': rz = e * TAU * 2; break
    case 'corkscrew-360': rz = e * TAU; ry = e * TAU; rx = -a * 0.45; break
    case 'corkscrew-720': rz = -e * TAU * 2; ry = e * TAU * 2; rx = a * 0.5; break
    case 'kickflip-twist': rz = e * TAU; riderJump = a * 0.48; break

    case 'flat-360': ry = e * TAU; rz = a * 0.14; break
    case 'reverse-360': ry = -e * TAU; rz = -a * 0.14; break
    case 'hurricane-720': ry = e * TAU * 2; rx = -a * 0.22; break
    case 'tornado-1080': ry = e * TAU * 3; rz = Math.sin(t * TAU * 2) * 0.24; break
    case 'drift-donut': ry = e * TAU; rz = b * 0.36; rx = -b * 0.18; break
    case 'sidewinder-snap': ry = Math.sin(t * TAU) * 1.25; rz = Math.sin(t * TAU) * 0.55; break

    case 'sky-wheelie': rx = -b * 0.88; dy = b * 0.42; break
    case 'nose-manual': rx = b * 0.72; dy = b * 0.34; break
    case 'bunny-double': dy = Math.abs(Math.sin(t * TAU)) * stunt.hopHeight; rx = Math.sin(t * TAU * 2) * -0.22; scaleY = 1 + Math.sin(t * TAU * 2) * 0.14; scaleX = 1 - Math.sin(t * TAU * 2) * 0.08; break
    case 'lowrider-bounce': dy = Math.abs(Math.sin(t * Math.PI * 3)) * stunt.hopHeight; rz = Math.sin(t * Math.PI * 3) * 0.32; rx = Math.cos(t * Math.PI * 3) * 0.2 * a; break
    case 'two-wheel-tilt': rz = b * 0.78; dy = b * 0.32; break
    case 'pogo-rocket':
      if (t < 0.18) {
        const sq = t / 0.18
        dy = 0
        scaleY = 1 - sq * 0.35
        scaleX = 1 + sq * 0.22
      } else {
        const u = (t - 0.18) / 0.82
        dy = Math.sin(u * Math.PI) * stunt.hopHeight
        rx = -Math.sin(u * Math.PI) * 0.42
        scaleY = 1 + Math.sin(u * Math.PI) * 0.16
        scaleX = 1 - Math.sin(u * Math.PI) * 0.09
        riderJump = Math.sin(u * Math.PI) * 0.28
      }
      break

    case 'rodeo-grab': rx = -e * TAU; ry = e * TAU; rz = a * 0.85; riderJump = a * 0.25; break
    case 'meteor-twist': rx = e * TAU; rz = e * TAU * 2; dy = Math.pow(a, 0.72) * stunt.hopHeight; break
    case 'pendulum-swing': rz = b * Math.PI + Math.sin(t * Math.PI * 4) * 0.45 * b; break
    case 'starfish-float': dy = Math.pow(a, 0.55) * stunt.hopHeight; rx = Math.sin(t * TAU) * 0.22; rz = Math.cos(t * TAU) * 0.22 * a; riderJump = b * 0.55; riderSpin = e * TAU * 2; break
    case 'tailwhip-surge': ry = e * TAU; riderSpin = -e * TAU; riderJump = a * 0.32; break
    case 'apex-legend': rx = -e * TAU; rz = e * TAU; ry = e * TAU * 2; riderJump = a * 0.38; break
  }

  // Soft landing squash at very end of aerial stunts
  if (t > 0.88 && stunt.hopHeight >= 0.8) {
    const land = Math.sin(((t - 0.88) / 0.12) * Math.PI)
    scaleY *= 1 - land * 0.18
    scaleX *= 1 + land * 0.12
  }
  return { rx, ry, rz, dy, scaleX, scaleY, riderJump, riderSpin }
}

export type GameEmoteDef = {
  id: string
  num: number
  name: string
  icon: string
  line: string
  shape: CuteParticleShape
  colors: string[]
  pitch: number
  duration: number
  motion: 'bounce' | 'twirl' | 'wiggle' | 'bow' | 'hop' | 'tilt'
}

/** 10 adorable global emotes usable by ANY pet on the grid, mid-race, in Co-op, or in the showroom! */
export const EMOTE_CATALOG: GameEmoteDef[] = [
  { id: 'heart-kiss', num: 1, name: 'Heart Kiss', icon: '💖', line: 'Mwah! Sending love~ 💖', shape: 'heart', colors: ['#ff6fa5', '#ffb3d1', '#ffffff'], pitch: 1.5, duration: 2.0, motion: 'bounce' },
  { id: 'star-cheer', num: 2, name: 'Star Cheer', icon: '⭐', line: 'Yay! Go go go! ⭐', shape: 'star', colors: ['#ffd84d', '#ff9f43', '#fff6c2'], pitch: 1.42, duration: 2.0, motion: 'hop' },
  { id: 'happy-dance', num: 3, name: 'Happy Dance', icon: '🎵', line: 'Vibing to the finish! 🎵', shape: 'note', colors: ['#c084fc', '#ff85b3', '#6ee7ff'], pitch: 1.35, duration: 2.2, motion: 'wiggle' },
  { id: 'sakura-bow', num: 4, name: 'Sakura Bow', icon: '🌸', line: 'Have a sweet race~ 🌸', shape: 'sakura', colors: ['#ff85b3', '#ffd6e7', '#ffffff'], pitch: 1.48, duration: 2.1, motion: 'bow' },
  { id: 'frost-twirl', num: 5, name: 'Frost Twirl', icon: '❄️', line: 'Cool as ice! ❄️', shape: 'snowflake', colors: ['#7ee8ff', '#d6f7ff', '#ffffff'], pitch: 1.56, duration: 2.0, motion: 'twirl' },
  { id: 'royal-wave', num: 6, name: 'Royal Wave', icon: '👑', line: 'Make way for royalty! 👑', shape: 'crown', colors: ['#ffd829', '#ffeaa7', '#ff9ec4'], pitch: 1.3, duration: 2.1, motion: 'tilt' },
  { id: 'paw-clap', num: 7, name: 'Paw High-Five', icon: '🐾', line: 'High-five, bestie! 🐾', shape: 'paw', colors: ['#ffb85c', '#ffe299', '#8ef5c8'], pitch: 1.38, duration: 1.9, motion: 'hop' },
  { id: 'sparkle-wink', num: 8, name: 'Sparkle Wink', icon: '✨', line: 'Catch me if you can~ ✨', shape: 'sparkle', colors: ['#b388ff', '#ffe066', '#ff80bf'], pitch: 1.54, duration: 2.0, motion: 'tilt' },
  { id: 'bubble-boop', num: 9, name: 'Bubble Boop', icon: '🫧', line: 'Boop! Pop pop pop~ 🫧', shape: 'bubble', colors: ['#8be9ff', '#c8f7ff', '#ffc8f0'], pitch: 1.62, duration: 2.1, motion: 'bounce' },
  { id: 'turbo-flex', num: 10, name: 'Turbo Flex', icon: '⚡', line: 'Unstoppable champion! ⚡', shape: 'bolt', colors: ['#ffe53b', '#45ecff', '#ffffff'], pitch: 1.24, duration: 1.9, motion: 'wiggle' },
]

export const EMOTE_IDS = new Set(EMOTE_CATALOG.map(e => e.id))

export function emoteById(id: string | undefined): GameEmoteDef {
  if (id) {
    const found = EMOTE_CATALOG.find(e => e.id === id)
    if (found) return found
  }
  return EMOTE_CATALOG[0]
}

/** Returns exact keyboard combo parts for each of the 10 emotes (X+1 .. X+9, X+0). */
export function emoteKeyParts(emote: GameEmoteDef): { mod: string; digit: string; index: number } {
  const idx = Math.max(0, EMOTE_CATALOG.findIndex(e => e.id === emote.id))
  return { mod: 'X', digit: idx === 9 ? '0' : String(idx + 1), index: idx }
}

export function emoteKeyHint(emote: GameEmoteDef): string {
  const { mod, digit } = emoteKeyParts(emote)
  return `${mod}+${digit}`
}

export function emoteByChord(slot0to9: number): GameEmoteDef | null {
  return EMOTE_CATALOG[slot0to9] ?? null
}
