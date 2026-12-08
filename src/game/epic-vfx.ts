import * as THREE from 'three'
import type { CuteParticleShape } from './cute-pets'

export type VfxCategory = 'marvel' | 'dc' | 'movies' | 'series' | 'anime'

export type EpicVfxDef = {
  id: string
  name: string
  category: VfxCategory
  inspiration: string
  color: string
  accent: string
  icon: string
  blurb: string
  cooldown: number
  boostMul?: number
  boostSec?: number
}

/**
 * 30 distinct, real-time 3D cinematic VFX inspired by Marvel, DC, blockbuster movies, hit series, and anime.
 * Players can equip & trigger ANY of the 30 live in-race (F key / HUD button) or preview them in 3D on the showroom!
 */
export const EPIC_VFX_CATALOG: EpicVfxDef[] = [
  // ─── MARVEL-INSPIRED (6) ─────────────────────────────────────────
  { id: 'arc-repulsor', name: 'Arc Repulsor Blast', category: 'marvel', inspiration: 'Marvel', color: '#45ecff', accent: '#ffffff', icon: '💠', blurb: 'High-energy cyan plasma core beam with radial repulsor rings.', cooldown: 9, boostMul: 1.24, boostSec: 1.1 },
  { id: 'bifrost-storm', name: 'Bifrost Thunder Strike', category: 'marvel', inspiration: 'Marvel', color: '#6ee7ff', accent: '#ffd84d', icon: '⚡', blurb: 'Sky-to-track prismatic rainbow pillar & crackling storm bolts.', cooldown: 10, boostMul: 1.28, boostSec: 1.2 },
  { id: 'mystic-portal', name: 'Mystic Sling Portal', category: 'marvel', inspiration: 'Marvel', color: '#ff9a2e', accent: '#ffe169', icon: '🌀', blurb: 'Spinning golden spark-rune gateway showering molten embers.', cooldown: 9, boostMul: 1.22, boostSec: 1.1 },
  { id: 'vibranium-pulse', name: 'Vibranium Kinetic Dome', category: 'marvel', inspiration: 'Marvel', color: '#9c4dff', accent: '#e0b3ff', icon: '🛡️', blurb: 'Expanding violet kinetic dome releasing stored shockwave energy.', cooldown: 10, boostMul: 1.2, boostSec: 1.0 },
  { id: 'chaos-hex', name: 'Scarlet Chaos Hex', category: 'marvel', inspiration: 'Marvel', color: '#ff2442', accent: '#ff8da1', icon: '🔮', blurb: 'Swirling crimson reality ribbons & floating hex sigil rings.', cooldown: 10, boostMul: 1.24, boostSec: 1.1 },
  { id: 'web-zip', name: 'Hyper Web Surge', category: 'marvel', inspiration: 'Marvel', color: '#e8f4ff', accent: '#ff3b5c', icon: '🕸️', blurb: 'Radial silver silk-lines burst with acrobatic kinetic rings.', cooldown: 8, boostMul: 1.25, boostSec: 1.0 },

  // ─── DC-INSPIRED (6) ─────────────────────────────────────────────
  { id: 'speed-force', name: 'Speed Force Lightning', category: 'dc', inspiration: 'DC', color: '#ffd829', accent: '#ff6624', icon: '⚡', blurb: 'Jagged golden-amber lightning bolts & crackling chrono rings.', cooldown: 8, boostMul: 1.32, boostSec: 1.3 },
  { id: 'bat-swarm', name: 'Gotham Shadow Swarm', category: 'dc', inspiration: 'DC', color: '#2b2d42', accent: '#ffd166', icon: '🦇', blurb: 'Swirling obsidian wing silhouettes beneath a dramatic night beacon.', cooldown: 9, boostMul: 1.22, boostSec: 1.0 },
  { id: 'emerald-construct', name: 'Emerald Will Nova', category: 'dc', inspiration: 'DC', color: '#18f078', accent: '#b8ffd8', icon: '💚', blurb: 'Glowing emerald geometric lantern shield & willpower pulse.', cooldown: 9, boostMul: 1.22, boostSec: 1.1 },
  { id: 'solar-flare', name: 'Krypton Solar Flare', category: 'dc', inspiration: 'DC', color: '#ff3048', accent: '#ffd84d', icon: '☀️', blurb: 'Twin ruby heat-beams slicing ahead with a blazing solar corona.', cooldown: 10, boostMul: 1.28, boostSec: 1.2 },
  { id: 'trident-tidal', name: 'Atlantis Tidal Surge', category: 'dc', inspiration: 'DC', color: '#00d4c8', accent: '#a8fff9', icon: '🌊', blurb: 'Spiral aquamarine hydro-vortex eruption with sparkling seafoam.', cooldown: 9, boostMul: 1.23, boostSec: 1.1 },
  { id: 'lasso-aura', name: 'Golden Truth Wave', category: 'dc', inspiration: 'DC', color: '#ffbf2b', accent: '#fff2b2', icon: '✨', blurb: 'Radiant golden ribbon helix & brilliant champion shockwave.', cooldown: 9, boostMul: 1.24, boostSec: 1.1 },

  // ─── BLOCKBUSTER MOVIES-INSPIRED (6) ─────────────────────────────
  { id: 'plasma-saber', name: 'Kyber Saber Slash', category: 'movies', inspiration: 'Movies', color: '#2cbcff', accent: '#57ff9a', icon: '⚔️', blurb: 'Twin crossing glowing plasma crescent slashes blazing forward.', cooldown: 8, boostMul: 1.24, boostSec: 1.0 },
  { id: 'hyper-warp', name: 'Lightspeed Hyperjump', category: 'movies', inspiration: 'Movies', color: '#a8e8ff', accent: '#ffffff', icon: '🚀', blurb: 'Stretched star-streak warp tunnel rocketing around your kart.', cooldown: 9, boostMul: 1.3, boostSec: 1.25 },
  { id: 'time-flux', name: '88mph Flux Drift', category: 'movies', inspiration: 'Movies', color: '#ff6d1f', accent: '#48e5ff', icon: '🔥', blurb: 'Twin fiery tire flame tracks + bright cyan temporal flash.', cooldown: 9, boostMul: 1.29, boostSec: 1.2 },
  { id: 'digital-rain', name: 'Matrix Code Pulse', category: 'movies', inspiration: 'Movies', color: '#24ff66', accent: '#c2ffd4', icon: '💻', blurb: 'Rising neon-green digital glyph pillars & reality ripple.', cooldown: 9, boostMul: 1.21, boostSec: 1.1 },
  { id: 'dino-quake', name: 'Jurassic Tremor', category: 'movies', inspiration: 'Movies', color: '#ff9f43', accent: '#f5d799', icon: '🌋', blurb: 'Ground seismic fracture rings kicking up flying debris shards.', cooldown: 10, boostMul: 1.2, boostSec: 1.0 },
  { id: 'arcane-patronus', name: 'Silver Charm Aura', category: 'movies', inspiration: 'Movies', color: '#c4f1ff', accent: '#ffffff', icon: '🕊️', blurb: 'Luminous misty silver-blue starlight guardian wave.', cooldown: 9, boostMul: 1.23, boostSec: 1.1 },

  // ─── HIT SERIES-INSPIRED (6) ─────────────────────────────────────
  { id: 'upside-rift', name: 'Rift Lightning Gate', category: 'series', inspiration: 'Series', color: '#e62244', accent: '#7b2cbf', icon: '🌩️', blurb: 'Cracking crimson-violet shadow rift pulsing with drifting ash.', cooldown: 10, boostMul: 1.24, boostSec: 1.1 },
  { id: 'dragon-breath', name: 'Wildfire Dragon Surge', category: 'series', inspiration: 'Series', color: '#42f57b', accent: '#ffd147', icon: '🐉', blurb: 'Roaring molten emerald-and-gold dragon flame cone.', cooldown: 10, boostMul: 1.27, boostSec: 1.2 },
  { id: 'hexcore-burst', name: 'Arcane Hexcore Burst', category: 'series', inspiration: 'Series', color: '#2cd6ff', accent: '#ffd452', icon: '💎', blurb: 'Orbiting hex-crystal shards & gold-and-azure rune rings.', cooldown: 9, boostMul: 1.25, boostSec: 1.15 },
  { id: 'valyrian-frost', name: 'Winter Frost Nova', category: 'series', inspiration: 'Series', color: '#8ae8ff', accent: '#e8fbff', icon: '❄️', blurb: 'Jagged glacial ice-crystal spire ring & blizzard sparkle mist.', cooldown: 9, boostMul: 1.22, boostSec: 1.1 },
  { id: 'beskar-jet', name: 'Bounty Jet Flare', category: 'series', inspiration: 'Series', color: '#ff8826', accent: '#5cd1ff', icon: '🛸', blurb: 'Dual amber-and-blue jetpack shock cones with whistler sparks.', cooldown: 8, boostMul: 1.28, boostSec: 1.2 },
  { id: 'chrono-vortex', name: 'Chrono Vortex Spiral', category: 'series', inspiration: 'Series', color: '#3b82f6', accent: '#facc15', icon: '⏳', blurb: 'Swirling cobalt-and-gold time-tunnel helix lifting stars.', cooldown: 9, boostMul: 1.24, boostSec: 1.15 },

  // ─── ANIME-INSPIRED (6) ──────────────────────────────────────────
  { id: 'spirit-beam', name: 'Kame Spirit Beam', category: 'anime', inspiration: 'Anime', color: '#30c5ff', accent: '#ffffff', icon: '🔵', blurb: 'Charging azure ki orb unleashing a massive plasma wave beam.', cooldown: 10, boostMul: 1.3, boostSec: 1.25 },
  { id: 'super-aura', name: 'Golden Ki Super Aura', category: 'anime', inspiration: 'Anime', color: '#ffd924', accent: '#fff7ad', icon: '🌟', blurb: 'Spiking blazing golden flame aura with floating rock shards.', cooldown: 9, boostMul: 1.31, boostSec: 1.3 },
  { id: 'domain-sphere', name: 'Void Domain Expansion', category: 'anime', inspiration: 'Anime', color: '#6e2bff', accent: '#ff52b8', icon: '🌌', blurb: 'Expanding obsidian-violet cosmic energy dome sparkling with stars.', cooldown: 11, boostMul: 1.26, boostSec: 1.2 },
  { id: 'thunder-flash', name: 'Thunder Breathing Flash', category: 'anime', inspiration: 'Anime', color: '#ffe53b', accent: '#42f2ff', icon: '⚔️', blurb: 'Blinding zigzag golden dash slash & electric sonic ring.', cooldown: 8, boostMul: 1.32, boostSec: 1.2 },
  { id: 'sakura-storm', name: 'Bankai Sakura Storm', category: 'anime', inspiration: 'Anime', color: '#ff85b3', accent: '#ffe0ec', icon: '🌸', blurb: 'Whirlwind of glowing cherry blossom petals dancing around you.', cooldown: 8, boostMul: 1.24, boostSec: 1.15 },
  { id: 'rasen-spiral', name: 'Wind Spiral Rasen', category: 'anime', inspiration: 'Anime', color: '#38e2ff', accent: '#d6f9ff', icon: '🌪️', blurb: 'Tightly spinning cyan chakra-sphere vortex with slicing wind rings.', cooldown: 9, boostMul: 1.27, boostSec: 1.15 },
]

export const EPIC_VFX_IDS = new Set(EPIC_VFX_CATALOG.map(v => v.id))

export const VFX_CATEGORIES: readonly VfxCategory[] = ['marvel', 'dc', 'movies', 'series', 'anime']

export const VFX_CATEGORY_META: Record<VfxCategory, { label: string; short: string; color: string; icon: string }> = {
  marvel: { label: 'Marvel', short: 'MRV', color: '#ff3b5c', icon: '🛡️' },
  dc: { label: 'DC', short: 'DC', color: '#ffd829', icon: '⚡' },
  movies: { label: 'Movies', short: 'MOV', color: '#48c8ff', icon: '🎬' },
  series: { label: 'Series', short: 'SER', color: '#c06bff', icon: '📺' },
  anime: { label: 'Anime', short: 'ANI', color: '#ff85b3', icon: '🌸' },
}

/** Player or opponent 5-skill loadout: exactly 1 picked skill from each of the 5 universes. */
export type VfxLoadout = Record<VfxCategory, string>

export const DEFAULT_VFX_LOADOUT: VfxLoadout = {
  marvel: 'arc-repulsor',
  dc: 'speed-force',
  movies: 'hyper-warp',
  series: 'upside-rift',
  anime: 'super-aura',
}

export type SkillBonusKind = 'blast' | 'shield' | 'warp' | 'nitro' | 'dash'
export type SkillBonus = {
  kind: SkillBonusKind
  tag: string
  shieldSec?: number
  shockRadius?: number
  nitroGain?: number
  extraBoostMul?: number
}

const SHIELD_SKILLS = new Set(['vibranium-pulse', 'emerald-construct', 'lasso-aura', 'arcane-patronus', 'valyrian-frost'])
const BLAST_SKILLS = new Set(['arc-repulsor', 'bifrost-storm', 'chaos-hex', 'solar-flare', 'dino-quake', 'upside-rift', 'dragon-breath', 'spirit-beam', 'domain-sphere', 'rasen-spiral'])
const NITRO_SKILLS = new Set(['mystic-portal', 'bat-swarm', 'trident-tidal', 'digital-rain', 'hexcore-burst', 'chrono-vortex', 'sakura-storm'])
const WARP_SKILLS = new Set(['speed-force', 'hyper-warp', 'time-flux', 'thunder-flash'])

export function skillBonusFor(def: EpicVfxDef): SkillBonus {
  if (SHIELD_SKILLS.has(def.id)) return { kind: 'shield', tag: '🛡️ Shield', shieldSec: 3.4 }
  if (BLAST_SKILLS.has(def.id)) return { kind: 'blast', tag: '💥 Blast', shockRadius: 12.5 }
  if (NITRO_SKILLS.has(def.id)) return { kind: 'nitro', tag: '🔋 +Nitro', nitroGain: 42 }
  if (WARP_SKILLS.has(def.id)) return { kind: 'warp', tag: '🚀 Warp', extraBoostMul: 0.09, shieldSec: 1.4 }
  return { kind: 'dash', tag: '⚡ Surge', extraBoostMul: 0.05, nitroGain: 18 }
}

export function vfxById(id: string): EpicVfxDef {
  return EPIC_VFX_CATALOG.find(v => v.id === id) ?? EPIC_VFX_CATALOG[0]
}

export function vfxInCategory(category: VfxCategory): EpicVfxDef[] {
  return EPIC_VFX_CATALOG.filter(v => v.category === category)
}

/** Ensures a valid 5-skill loadout with 1 authentic skill from each of Marvel, DC, Movies, Series, and Anime. */
export function normalizeVfxLoadout(
  raw?: Partial<Record<string, string>> | null,
  legacySingleVfxId?: string,
): VfxLoadout {
  const out: VfxLoadout = { ...DEFAULT_VFX_LOADOUT }
  if (legacySingleVfxId && EPIC_VFX_IDS.has(legacySingleVfxId)) {
    const legacy = vfxById(legacySingleVfxId)
    out[legacy.category] = legacy.id
  }
  if (raw && typeof raw === 'object') {
    for (const cat of VFX_CATEGORIES) {
      const candidate = raw[cat]
      if (typeof candidate === 'string' && EPIC_VFX_IDS.has(candidate)) {
        const def = vfxById(candidate)
        if (def.category === cat) out[cat] = def.id
      }
    }
  }
  return out
}

export function loadoutToArray(loadout: VfxLoadout): EpicVfxDef[] {
  return VFX_CATEGORIES.map(cat => vfxById(loadout[cat]))
}

/** Picks 1 random skill per category, optionally avoiding excluded IDs. */
export function randomVfxLoadout(excludeIds?: ReadonlySet<string>): VfxLoadout {
  const out = {} as VfxLoadout
  for (const cat of VFX_CATEGORIES) {
    const all = vfxInCategory(cat)
    const allowed = excludeIds ? all.filter(v => !excludeIds.has(v.id)) : all
    const pool = allowed.length > 0 ? allowed : all
    out[cat] = pool[Math.floor(Math.random() * pool.length)].id
  }
  return out
}

/**
 * Exclusive AI skill draft: every opponent gets 5 skills (1 from each of Marvel, DC, Movies,
 * Series, Anime) drawn STRICTLY from the skills the player did NOT pick.
 * Because each category has 6 skills, the remaining 5 unpicked skills are shuffled and spread
 * evenly across rivals so opponents never duplicate the player's 5 picks!
 */
export function draftOpponentLoadouts(playerLoadout: VfxLoadout, count: number): VfxLoadout[] {
  const taken = new Set<string>(VFX_CATEGORIES.map(cat => playerLoadout[cat]))
  const pools: Record<VfxCategory, string[]> = {
    marvel: [],
    dc: [],
    movies: [],
    series: [],
    anime: [],
  }
  for (const cat of VFX_CATEGORIES) {
    const remaining = vfxInCategory(cat)
      .filter(v => !taken.has(v.id))
      .map(v => v.id)
    // Fisher-Yates shuffle so every race feels fresh.
    for (let i = remaining.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[remaining[i], remaining[j]] = [remaining[j], remaining[i]]
    }
    pools[cat] = remaining
  }
  const results: VfxLoadout[] = []
  for (let r = 0; r < count; r += 1) {
    const deck = {} as VfxLoadout
    for (const cat of VFX_CATEGORIES) {
      const pool = pools[cat]
      deck[cat] = pool[r % pool.length]
    }
    results.push(deck)
  }
  return results
}

type ActiveEffect = {
  group: THREE.Group
  age: number
  duration: number
  follow?: () => { pos: THREE.Vector3; yaw: number } | null
  update: (t: number, dt: number) => void
  materials: THREE.Material[]
  geometries: THREE.BufferGeometry[]
}

const spriteTexCache = new Map<string, THREE.CanvasTexture>()
let sharedRingGeo: THREE.TorusGeometry | undefined
let sharedSphereGeo: THREE.SphereGeometry | undefined
let sharedConeGeo: THREE.ConeGeometry | undefined
let sharedCylGeo: THREE.CylinderGeometry | undefined
let sharedOctaGeo: THREE.OctahedronGeometry | undefined
let sharedBoxGeo: THREE.BoxGeometry | undefined
let matrixTexCache: THREE.CanvasTexture | undefined
let hexTexCache: THREE.CanvasTexture | undefined

function getSharedGeos() {
  sharedRingGeo ??= new THREE.TorusGeometry(1, 0.08, 10, 36)
  sharedSphereGeo ??= new THREE.SphereGeometry(1, 20, 16)
  sharedConeGeo ??= new THREE.ConeGeometry(0.45, 1.4, 10)
  sharedCylGeo ??= new THREE.CylinderGeometry(1, 1, 1, 18, 1, true)
  sharedOctaGeo ??= new THREE.OctahedronGeometry(0.4, 0)
  sharedBoxGeo ??= new THREE.BoxGeometry(1, 1, 1)
  return { ring: sharedRingGeo, sphere: sharedSphereGeo, cone: sharedConeGeo, cyl: sharedCylGeo, octa: sharedOctaGeo, box: sharedBoxGeo }
}

function getMatrixTexture(): THREE.CanvasTexture {
  if (matrixTexCache) return matrixTexCache
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 64, 256)
  g.font = 'bold 20px monospace'
  g.textAlign = 'center'
  const glyphs = '01アイウエオカキクケコ★⚡🐾'
  for (let y = 20; y < 252; y += 22) {
    const alpha = 0.25 + (y / 256) * 0.75
    g.fillStyle = y > 220 ? `rgba(220,255,230,${alpha})` : `rgba(36,255,102,${alpha})`
    g.fillText(glyphs[(y * 7) % glyphs.length], 32, y)
  }
  matrixTexCache = new THREE.CanvasTexture(c)
  matrixTexCache.wrapS = matrixTexCache.wrapT = THREE.RepeatWrapping
  matrixTexCache.colorSpace = THREE.SRGBColorSpace
  return matrixTexCache
}

function getHexTexture(): THREE.CanvasTexture {
  if (hexTexCache) return hexTexCache
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.clearRect(0, 0, s, s)
  g.strokeStyle = 'rgba(255,255,255,0.85)'
  g.lineWidth = 3
  const r = 24
  const dx = r * 1.5
  const dy = r * Math.sqrt(3)
  for (let row = -1; row < 8; row += 1) {
    for (let col = -1; col < 10; col += 1) {
      const cx = col * dx
      const cy = row * dy + (col % 2 ? dy / 2 : 0)
      g.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3
        if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      }
      g.closePath()
      g.stroke()
    }
  }
  hexTexCache = new THREE.CanvasTexture(c)
  hexTexCache.wrapS = hexTexCache.wrapT = THREE.RepeatWrapping
  hexTexCache.repeat.set(3, 2)
  return hexTexCache
}

/** Crisp procedural CanvasTexture sprites for cute pet emotes & anime petals. */
export function getCuteSpriteTexture(shape: CuteParticleShape | 'bat' | 'glow'): THREE.CanvasTexture {
  const cached = spriteTexCache.get(shape)
  if (cached) return cached
  const s = 128
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  const cx = s / 2
  const cy = s / 2
  g.clearRect(0, 0, s, s)
  g.fillStyle = '#ffffff'
  g.strokeStyle = '#ffffff'

  switch (shape) {
    case 'heart':
      g.beginPath()
      g.moveTo(cx, cy + 38)
      g.bezierCurveTo(cx - 56, cy - 2, cx - 44, cy - 48, cx, cy - 14)
      g.bezierCurveTo(cx + 44, cy - 48, cx + 56, cy - 2, cx, cy + 38)
      g.fill()
      break
    case 'star':
      g.beginPath()
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 48 : 20
        const a = (i * Math.PI) / 5 - Math.PI / 2
        if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      }
      g.closePath()
      g.fill()
      break
    case 'sparkle':
      g.beginPath()
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? 52 : 11
        const a = (i * Math.PI) / 4
        if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      }
      g.closePath()
      g.fill()
      break
    case 'sakura':
      g.beginPath()
      g.moveTo(cx, cy + 40)
      g.bezierCurveTo(cx - 38, cy + 16, cx - 34, cy - 34, cx - 8, cy - 42)
      g.lineTo(cx, cy - 28)
      g.lineTo(cx + 8, cy - 42)
      g.bezierCurveTo(cx + 34, cy - 34, cx + 38, cy + 16, cx, cy + 40)
      g.fill()
      break
    case 'snowflake':
      g.lineWidth = 8
      g.lineCap = 'round'
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3
        g.beginPath()
        g.moveTo(cx, cy)
        g.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44)
        g.stroke()
        const bx = cx + Math.cos(a) * 26
        const by = cy + Math.sin(a) * 26
        for (const sgn of [-1, 1]) {
          g.beginPath()
          g.moveTo(bx, by)
          g.lineTo(bx + Math.cos(a + sgn * 0.7) * 14, by + Math.sin(a + sgn * 0.7) * 14)
          g.stroke()
        }
      }
      break
    case 'paw':
      g.beginPath()
      g.ellipse(cx, cy + 18, 26, 20, 0, 0, Math.PI * 2)
      g.fill()
      for (const [dx, dy, r] of [[-28, -10, 12], [-10, -24, 13], [10, -24, 13], [28, -10, 12]]) {
        g.beginPath()
        g.arc(cx + dx, cy + dy, r, 0, Math.PI * 2)
        g.fill()
      }
      break
    case 'note':
      g.beginPath()
      g.ellipse(cx - 12, cy + 28, 18, 13, -0.35, 0, Math.PI * 2)
      g.fill()
      g.fillRect(cx + 2, cy - 34, 10, 62)
      g.beginPath()
      g.moveTo(cx + 12, cy - 34)
      g.quadraticCurveTo(cx + 42, cy - 20, cx + 28, cy + 4)
      g.lineTo(cx + 12, cy - 12)
      g.fill()
      break
    case 'bubble': {
      g.lineWidth = 7
      g.beginPath()
      g.arc(cx, cy, 42, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = 'rgba(255,255,255,0.28)'
      g.fill()
      g.fillStyle = '#ffffff'
      g.beginPath()
      g.arc(cx - 14, cy - 16, 10, 0, Math.PI * 2)
      g.fill()
      break
    }
    case 'crown':
      g.beginPath()
      g.moveTo(cx - 42, cy + 28)
      g.lineTo(cx - 46, cy - 18)
      g.lineTo(cx - 18, cy + 4)
      g.lineTo(cx, cy - 32)
      g.lineTo(cx + 18, cy + 4)
      g.lineTo(cx + 46, cy - 18)
      g.lineTo(cx + 42, cy + 28)
      g.closePath()
      g.fill()
      break
    case 'bolt':
      g.beginPath()
      g.moveTo(cx + 10, cy - 48)
      g.lineTo(cx - 28, cy + 4)
      g.lineTo(cx - 2, cy + 4)
      g.lineTo(cx - 14, cy + 48)
      g.lineTo(cx + 30, cy - 6)
      g.lineTo(cx + 4, cy - 6)
      g.closePath()
      g.fill()
      break
    case 'bat':
      g.beginPath()
      g.moveTo(cx, cy - 10)
      g.quadraticCurveTo(cx + 20, cy - 34, cx + 52, cy - 14)
      g.quadraticCurveTo(cx + 32, cy + 6, cx + 24, cy + 20)
      g.lineTo(cx, cy + 8)
      g.lineTo(cx - 24, cy + 20)
      g.quadraticCurveTo(cx - 32, cy + 6, cx - 52, cy - 14)
      g.quadraticCurveTo(cx - 20, cy - 34, cx, cy - 10)
      g.fill()
      break
    case 'glow': {
      const gr = g.createRadialGradient(cx, cy, 4, cx, cy, 56)
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(0.45, 'rgba(255,255,255,0.45)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, s, s)
      break
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  spriteTexCache.set(shape, tex)
  return tex
}

/** Manages all active 3D cinematic VFX actors, cute emote bursts, and celebration fireworks. */
export class EpicVfxManager {
  private readonly active: ActiveEffect[] = []
  private readonly root = new THREE.Group()

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = 'epic-vfx-root'
    this.scene.add(this.root)
  }

  clear(): void {
    for (const fx of this.active) {
      this.root.remove(fx.group)
      for (const m of fx.materials) m.dispose()
      for (const g of fx.geometries) g.dispose()
    }
    this.active.length = 0
  }

  dispose(): void {
    this.clear()
    this.scene.remove(this.root)
  }

  update(dt: number): void {
    if (dt <= 0) return
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const fx = this.active[i]
      fx.age += dt
      const t = Math.min(1, fx.age / fx.duration)
      if (fx.follow) {
        const pose = fx.follow()
        if (pose) {
          fx.group.position.copy(pose.pos)
          fx.group.rotation.y = pose.yaw
        }
      }
      fx.update(t, dt)
      if (fx.age >= fx.duration) {
        this.root.remove(fx.group)
        for (const m of fx.materials) m.dispose()
        for (const g of fx.geometries) g.dispose()
        this.active.splice(i, 1)
      }
    }
  }

  /** Spawns an adorable floating shower of themed cute sprites (hearts, blossoms, stars, snowflakes, crowns, etc.). */
  spawnCuteBurst(origin: THREE.Vector3, shape: CuteParticleShape, colors: string[], count = 16, scale = 1, follow?: ActiveEffect['follow']): void {
    const group = new THREE.Group()
    group.position.copy(origin)
    this.root.add(group)
    const tex = getCuteSpriteTexture(shape)
    const materials: THREE.Material[] = []
    const items: { sprite: THREE.Sprite; vel: THREE.Vector3; baseScale: number; phase: number; mat: THREE.SpriteMaterial }[] = []

    for (let i = 0; i < count; i += 1) {
      const col = colors[i % colors.length]
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: col,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: shape === 'sparkle' || shape === 'star' || shape === 'bolt' ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
      materials.push(mat)
      const sp = new THREE.Sprite(mat)
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.45
      const r = (0.4 + Math.random() * 0.9) * scale
      sp.position.set(Math.cos(a) * r, 0.7 + Math.random() * 1.1, Math.sin(a) * r)
      const bs = (0.34 + Math.random() * 0.28) * scale
      sp.scale.setScalar(bs)
      group.add(sp)
      items.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(a) * (1.2 + Math.random() * 1.4), 1.8 + Math.random() * 2.2, Math.sin(a) * (1.2 + Math.random() * 1.4)),
        baseScale: bs,
        phase: Math.random() * Math.PI * 2,
        mat,
      })
    }

    this.active.push({
      group,
      age: 0,
      duration: 1.55,
      follow,
      materials,
      geometries: [],
      update: (t, dt) => {
        for (const it of items) {
          it.sprite.position.addScaledVector(it.vel, dt)
          it.vel.y -= 1.35 * dt
          it.sprite.position.x += Math.sin(t * 10 + it.phase) * dt * 0.65
          const pop = t < 0.16 ? t / 0.16 : 1
          const fade = t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1
          it.sprite.scale.setScalar(it.baseScale * pop * (0.7 + 0.3 * fade))
          it.mat.opacity = Math.max(0, fade)
          it.mat.rotation = Math.sin(t * 6 + it.phase) * 0.35
        }
      },
    })
  }

  /** Stadium sky fireworks burst for final lap & checkered flag finish! */
  spawnFirework(origin: THREE.Vector3, color: string, accent = '#ffffff'): void {
    const group = new THREE.Group()
    group.position.copy(origin)
    this.root.add(group)
    const tex = getCuteSpriteTexture('sparkle')
    const materials: THREE.Material[] = []
    const sparks: { sp: THREE.Sprite; vel: THREE.Vector3; mat: THREE.SpriteMaterial; size: number }[] = []
    const n = 28
    for (let i = 0; i < n; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: i % 3 === 0 ? accent : color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      materials.push(mat)
      const sp = new THREE.Sprite(mat)
      const phi = Math.acos(1 - (2 * (i + 0.5)) / n)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      const spd = 7 + Math.random() * 5
      sp.scale.setScalar(1.3)
      group.add(sp)
      sparks.push({
        sp,
        vel: new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd, Math.sin(phi) * Math.sin(theta) * spd),
        mat,
        size: 0.9 + Math.random() * 0.85,
      })
    }
    this.active.push({
      group,
      age: 0,
      duration: 1.65,
      materials,
      geometries: [],
      update: (t, dt) => {
        for (const s of sparks) {
          s.sp.position.addScaledVector(s.vel, dt)
          s.vel.multiplyScalar(1 - 1.2 * dt)
          s.vel.y -= 4.2 * dt
          const fade = Math.max(0, 1 - t * t)
          s.mat.opacity = fade
          s.sp.scale.setScalar(s.size * (0.4 + 0.9 * fade))
        }
      },
    })
  }

  /** Triggers any of the 30 named Marvel / DC / Movies / Series / Anime-inspired 3D real-time VFX! */
  trigger(vfxId: string, origin: THREE.Vector3, yaw = 0, follow?: ActiveEffect['follow'], scale = 1): void {
    const def = vfxById(vfxId)
    const geos = getSharedGeos()
    const group = new THREE.Group()
    group.position.copy(origin)
    group.rotation.y = yaw
    group.scale.setScalar(scale)
    this.root.add(group)

    const materials: THREE.Material[] = []
    const geometries: THREE.BufferGeometry[] = []

    const addMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m)
      return m
    }
    const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g)
      return g
    }

    const additiveBasic = (color: string, opacity = 0.9, side: THREE.Side = THREE.DoubleSide, map?: THREE.Texture) =>
      addMat(new THREE.MeshBasicMaterial({
        color,
        map: map ?? null,
        transparent: true,
        opacity,
        depthWrite: false,
        side,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }))

    const makeBolt = (pts: THREE.Vector3[], radius: number, color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts)
      const g = addGeo(new THREE.TubeGeometry(curve, pts.length * 2, radius, 5, false))
      const m = additiveBasic(color, 1)
      return new THREE.Mesh(g, m)
    }

    // Dynamic glow halo common accent
    const baseRingMat = additiveBasic(def.color, 0.85)
    const baseRing = new THREE.Mesh(geos.ring, baseRingMat)
    baseRing.rotation.x = Math.PI / 2
    baseRing.position.y = 0.25
    group.add(baseRing)

    const register = (duration: number, fn: (t: number, dt: number) => void, attachFollow = true) => {
      this.active.push({
        group,
        age: 0,
        duration,
        follow: attachFollow ? follow : undefined,
        materials,
        geometries,
        update: (t, dt) => {
          baseRing.scale.setScalar(0.8 + t * 4.8)
          baseRingMat.opacity = Math.max(0, (1 - t) * 0.82)
          fn(t, dt)
        },
      })
    }

    switch (def.id) {
      case 'arc-repulsor':
      case 'spirit-beam': {
        const isKame = def.id === 'spirit-beam'
        const coreMat = additiveBasic('#ffffff', 1)
        const beamMat = additiveBasic(def.color, 0.85)
        const orb = new THREE.Mesh(geos.sphere, coreMat)
        orb.position.set(0, 1.15, 1.8)
        const beam = new THREE.Mesh(geos.cyl, beamMat)
        beam.rotation.x = Math.PI / 2
        beam.position.set(0, 1.15, isKame ? 10 : 7.5)
        const beamCore = new THREE.Mesh(geos.cyl, coreMat)
        beamCore.rotation.x = Math.PI / 2
        beamCore.position.copy(beam.position)
        const rings: THREE.Mesh[] = []
        for (let i = 0; i < 4; i += 1) {
          const r = new THREE.Mesh(geos.ring, additiveBasic(isKame ? '#9cf0ff' : def.color, 0.9))
          r.position.set(0, 1.15, 2.2 + i * 2.4)
          group.add(r)
          rings.push(r)
        }
        group.add(orb, beam, beamCore)
        register(1.35, t => {
          const charge = t < 0.22 ? t / 0.22 : 1
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          const len = (isKame ? 18 : 13) * (t < 0.2 ? t / 0.2 : 1)
          const rad = (isKame ? 1.1 : 0.72) * fade * (0.9 + Math.sin(t * 45) * 0.14)
          orb.scale.setScalar((isKame ? 1.05 : 0.75) * charge * fade)
          beam.scale.set(rad, len, rad)
          beamCore.scale.set(rad * 0.45, len, rad * 0.45)
          beam.position.z = 1.8 + len * 0.5
          beamCore.position.z = beam.position.z
          beamMat.opacity = 0.85 * fade
          coreMat.opacity = fade
          rings.forEach((r, i) => {
            const p = ((t * 3 + i * 0.25) % 1)
            r.position.z = 2 + p * len * 0.85
            r.scale.setScalar((0.5 + p * (isKame ? 1.9 : 1.3)) * fade)
          })
        })
        break
      }

      case 'bifrost-storm': {
        const colors = ['#ff4d6d', '#ffd84d', '#52ff9a', '#45e5ff', '#9c6bff']
        const pillars = colors.map((col, i) => {
          const m = additiveBasic(col, 0.55)
          const mesh = new THREE.Mesh(geos.cyl, m)
          mesh.position.y = 14
          mesh.scale.set(1.6 + i * 0.28, 28, 1.6 + i * 0.28)
          group.add(mesh)
          return { mesh, m }
        })
        const bolts: THREE.Mesh[] = []
        for (let b = 0; b < 5; b += 1) {
          const a = (b / 5) * Math.PI * 2
          const pts: THREE.Vector3[] = []
          for (let k = 0; k <= 7; k += 1) {
            pts.push(new THREE.Vector3(Math.cos(a) * 1.4 + (Math.random() - 0.5) * 1.1, k * 3.2, Math.sin(a) * 1.4 + (Math.random() - 0.5) * 1.1))
          }
          const bolt = makeBolt(pts, 0.1, b % 2 ? '#ffffff' : '#6ee7ff')
          group.add(bolt)
          bolts.push(bolt)
        }
        register(1.4, t => {
          const fade = Math.max(0, 1 - t)
          pillars.forEach(({ mesh, m }, i) => {
            mesh.rotation.y = t * (4 + i)
            const w = (1.1 + i * 0.28) * (0.4 + fade * 0.85)
            mesh.scale.set(w, 28, w)
            m.opacity = 0.52 * fade
          })
          bolts.forEach((b, i) => {
            b.rotation.y = t * 9 + i
            b.visible = Math.sin(t * 60 + i * 3) > -0.4
            ;(b.material as THREE.MeshBasicMaterial).opacity = fade
          })
        })
        break
      }

      case 'mystic-portal': {
        const portal = new THREE.Group()
        portal.position.set(0, 1.85, 1.6)
        group.add(portal)
        const r1 = new THREE.Mesh(geos.ring, additiveBasic('#ff9a2e', 0.95))
        const r2 = new THREE.Mesh(geos.ring, additiveBasic('#ffe066', 0.85))
        r1.scale.setScalar(2.1)
        r2.scale.setScalar(1.75)
        const disc = new THREE.Mesh(addGeo(new THREE.CircleGeometry(1.7, 28)), additiveBasic('#ff7b1c', 0.25))
        const sparks: { sp: THREE.Sprite; a: number; rad: number }[] = []
        const sTex = getCuteSpriteTexture('sparkle')
        for (let i = 0; i < 20; i += 1) {
          const sm = addMat(new THREE.SpriteMaterial({ map: sTex, color: i % 2 ? '#ffe066' : '#ff6f1f', blending: THREE.AdditiveBlending, depthWrite: false }))
          const sp = new THREE.Sprite(sm)
          sp.scale.setScalar(0.55)
          portal.add(sp)
          sparks.push({ sp, a: (i / 20) * Math.PI * 2, rad: 1.8 + Math.random() * 0.4 })
        }
        portal.add(r1, r2, disc)
        register(1.5, t => {
          const open = t < 0.2 ? t / 0.2 : t > 0.78 ? (1 - t) / 0.22 : 1
          portal.scale.setScalar(Math.max(0.01, open))
          portal.rotation.z = t * 10
          sparks.forEach((s, i) => {
            const ang = s.a + t * 12
            const rr = s.rad + Math.sin(t * 24 + i) * 0.28
            s.sp.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr, (Math.random() - 0.5) * 0.2)
          })
        })
        break
      }

      case 'vibranium-pulse':
      case 'emerald-construct':
      case 'domain-sphere': {
        const isDomain = def.id === 'domain-sphere'
        const domeMat = additiveBasic(def.color, isDomain ? 0.5 : 0.6, THREE.DoubleSide, getHexTexture())
        const dome = new THREE.Mesh(geos.sphere, domeMat)
        dome.position.y = 0.8
        const innerMat = addMat(new THREE.MeshBasicMaterial({
          color: isDomain ? '#140529' : def.accent,
          transparent: true,
          opacity: isDomain ? 0.55 : 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        }))
        const inner = new THREE.Mesh(geos.sphere, innerMat)
        inner.position.y = 0.8
        const ring2 = new THREE.Mesh(geos.ring, additiveBasic(def.accent, 0.95))
        ring2.position.y = 1.0
        ring2.rotation.x = Math.PI / 2
        group.add(dome, inner, ring2)
        const stars: THREE.Sprite[] = []
        if (isDomain) {
          const stex = getCuteSpriteTexture('star')
          for (let i = 0; i < 16; i += 1) {
            const sm = addMat(new THREE.SpriteMaterial({ map: stex, color: i % 2 ? '#ff69d4' : '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false }))
            const sp = new THREE.Sprite(sm)
            const a = (i / 16) * Math.PI * 2
            sp.position.set(Math.cos(a) * 2.8, 1.2 + Math.sin(i * 2) * 1.6, Math.sin(a) * 2.8)
            sp.scale.setScalar(0.55)
            group.add(sp)
            stars.push(sp)
          }
        }
        register(1.45, t => {
          const ease = 1 - Math.pow(1 - t, 3)
          const rad = 1.4 + ease * (isDomain ? 5.6 : 4.2)
          const fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1
          dome.scale.setScalar(rad)
          dome.rotation.y = t * 2.4
          inner.scale.setScalar(rad * 0.92)
          domeMat.opacity = (isDomain ? 0.52 : 0.58) * fade
          innerMat.opacity = (isDomain ? 0.45 : 0.2) * fade
          ring2.scale.setScalar(rad * 1.08)
          ring2.rotation.z = t * 6
          stars.forEach((s, i) => {
            s.rotation.z = t * 4
            ;(s.material as THREE.SpriteMaterial).opacity = fade
            s.position.y += Math.sin(t * 8 + i) * 0.015
          })
        })
        break
      }

      case 'chaos-hex':
      case 'lasso-aura':
      case 'chrono-vortex': {
        const ribbons: THREE.Mesh[] = []
        for (let i = 0; i < 4; i += 1) {
          const pts: THREE.Vector3[] = []
          for (let k = 0; k <= 16; k += 1) {
            const u = k / 16
            const a = u * Math.PI * 4 + (i * Math.PI) / 2
            const r = 1.3 + u * 1.4
            pts.push(new THREE.Vector3(Math.cos(a) * r, 0.2 + u * 3.6, Math.sin(a) * r))
          }
          const m = makeBolt(pts, 0.09, i % 2 === 0 ? def.color : def.accent)
          group.add(m)
          ribbons.push(m)
        }
        const sigil = new THREE.Mesh(geos.ring, additiveBasic(def.color, 0.9))
        sigil.rotation.x = Math.PI / 2
        sigil.position.y = 2.0
        group.add(sigil)
        register(1.5, t => {
          const fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1
          group.children.forEach(c => {
            if (c !== baseRing) c.rotation.y = t * 7.5
          })
          ribbons.forEach(r => {
            r.scale.setScalar(0.6 + t * 0.9)
            ;(r.material as THREE.MeshBasicMaterial).opacity = fade * 0.92
          })
          sigil.scale.setScalar(1.2 + Math.sin(t * 14) * 0.35 + t * 1.6)
          ;(sigil.material as THREE.MeshBasicMaterial).opacity = fade
        })
        break
      }

      case 'web-zip': {
        const strands: THREE.Mesh[] = []
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2
          const pts = [new THREE.Vector3(0, 1.0, 0), new THREE.Vector3(Math.cos(a) * 4.8, 1.1 + Math.sin(i * 1.7) * 0.9, Math.sin(a) * 4.8)]
          const s = makeBolt(pts, 0.045, i % 4 === 0 ? def.accent : '#ffffff')
          group.add(s)
          strands.push(s)
        }
        const webRing = new THREE.Mesh(geos.ring, additiveBasic('#ffffff', 0.85))
        webRing.position.y = 1.05
        webRing.rotation.x = Math.PI / 2
        group.add(webRing)
        register(1.15, t => {
          const grow = Math.min(1, t * 4)
          const fade = Math.max(0, 1 - t)
          strands.forEach(s => {
            s.scale.setScalar(grow)
            ;(s.material as THREE.MeshBasicMaterial).opacity = fade
          })
          webRing.scale.setScalar(0.5 + t * 4.2)
          ;(webRing.material as THREE.MeshBasicMaterial).opacity = fade
        })
        break
      }

      case 'speed-force':
      case 'thunder-flash': {
        const bolts: THREE.Mesh[] = []
        const isThunder = def.id === 'thunder-flash'
        for (let i = 0; i < 7; i += 1) {
          const pts: THREE.Vector3[] = []
          for (let k = 0; k < 6; k += 1) {
            pts.push(new THREE.Vector3(
              (Math.random() - 0.5) * (isThunder ? 3.8 : 2.6),
              0.4 + Math.random() * 2.2,
              -4 + k * (isThunder ? 2.6 : 1.8),
            ))
          }
          const b = makeBolt(pts, isThunder ? 0.11 : 0.085, i % 2 ? def.accent : def.color)
          group.add(b)
          bolts.push(b)
        }
        const sonic = new THREE.Mesh(geos.ring, additiveBasic(def.color, 0.95))
        sonic.position.set(0, 1.1, 1.5)
        group.add(sonic)
        register(1.25, t => {
          const fade = Math.max(0, 1 - t)
          bolts.forEach((b, i) => {
            b.visible = Math.sin(t * 72 + i * 2.1) > -0.35
            b.position.z = (t * 4) % 1.5
            ;(b.material as THREE.MeshBasicMaterial).opacity = fade
          })
          sonic.scale.setScalar(0.6 + t * 5.2)
          ;(sonic.material as THREE.MeshBasicMaterial).opacity = fade
        })
        break
      }

      case 'bat-swarm': {
        const bTex = getCuteSpriteTexture('bat')
        const bats: { sp: THREE.Sprite; a: number; y: number; r: number; mat: THREE.SpriteMaterial }[] = []
        for (let i = 0; i < 22; i += 1) {
          const mat = addMat(new THREE.SpriteMaterial({ map: bTex, color: '#141522', transparent: true, opacity: 0.95 }))
          const sp = new THREE.Sprite(mat)
          sp.scale.set(0.85, 0.52, 1)
          group.add(sp)
          bats.push({ sp, a: (i / 22) * Math.PI * 2, y: 0.5 + Math.random() * 2.4, r: 1.1 + Math.random() * 1.4, mat })
        }
        const beamMat = additiveBasic('#ffd166', 0.25)
        const beacon = new THREE.Mesh(geos.cyl, beamMat)
        beacon.position.y = 6
        beacon.scale.set(1.8, 12, 1.8)
        group.add(beacon)
        register(1.55, t => {
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          beamMat.opacity = 0.28 * fade
          bats.forEach((b, i) => {
            const ang = b.a + t * 9.5
            const rad = b.r + t * 2.4
            b.sp.position.set(Math.cos(ang) * rad, b.y + t * 2.5 + Math.sin(t * 18 + i) * 0.3, Math.sin(ang) * rad)
            b.mat.opacity = fade
          })
        })
        break
      }

      case 'solar-flare': {
        const bMat = additiveBasic('#ff2442', 0.95)
        const cMat = additiveBasic('#ffd84d', 0.8)
        const beamL = new THREE.Mesh(geos.cyl, bMat)
        const beamR = new THREE.Mesh(geos.cyl, bMat)
        beamL.rotation.x = beamR.rotation.x = Math.PI / 2
        const corona = new THREE.Mesh(geos.sphere, cMat)
        corona.position.set(0, 1.5, 0.2)
        group.add(beamL, beamR, corona)
        register(1.3, t => {
          const fade = Math.max(0, 1 - t)
          const len = 14 * Math.min(1, t * 5)
          beamL.position.set(-0.28, 1.55, 0.8 + len / 2)
          beamR.position.set(0.28, 1.55, 0.8 + len / 2)
          beamL.scale.set(0.18 * fade + 0.05, len, 0.18 * fade + 0.05)
          beamR.scale.copy(beamL.scale)
          corona.scale.setScalar(1.2 + t * 2.8)
          bMat.opacity = fade
          cMat.opacity = fade * 0.55
        })
        break
      }

      case 'trident-tidal':
      case 'rasen-spiral': {
        const rings: THREE.Mesh[] = []
        for (let i = 0; i < 6; i += 1) {
          const m = additiveBasic(i % 2 ? def.accent : def.color, 0.82)
          const r = new THREE.Mesh(geos.ring, m)
          r.rotation.x = Math.PI / 2 + (def.id === 'rasen-spiral' ? (i - 3) * 0.22 : 0)
          r.position.y = 0.4 + i * 0.52
          group.add(r)
          rings.push(r)
        }
        const core = new THREE.Mesh(geos.sphere, additiveBasic(def.accent, 0.7))
        core.position.y = 1.25
        group.add(core)
        register(1.4, t => {
          const fade = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1
          rings.forEach((r, i) => {
            r.rotation.z = t * (14 + i * 2) * (i % 2 ? 1 : -1)
            r.rotation.y = t * 6
            const sc = (0.9 + i * 0.32) * (0.75 + t * 0.85)
            r.scale.setScalar(sc)
            ;(r.material as THREE.MeshBasicMaterial).opacity = fade * 0.82
          })
          core.scale.setScalar((0.75 + Math.sin(t * 25) * 0.15) * fade)
        })
        break
      }

      case 'plasma-saber': {
        const makeArc = (color: string, rotZ: number) => {
          const g = addGeo(new THREE.TorusGeometry(2.3, 0.14, 8, 28, Math.PI * 0.95))
          const m = additiveBasic(color, 0.98)
          const mesh = new THREE.Mesh(g, m)
          mesh.position.set(0, 1.35, 1.5)
          mesh.rotation.set(Math.PI * 0.35, 0, rotZ)
          return { mesh, m }
        }
        const a1 = makeArc(def.color, 0.55)
        const a2 = makeArc(def.accent, -0.55)
        group.add(a1.mesh, a2.mesh)
        register(0.95, t => {
          const fade = Math.max(0, 1 - t)
          a1.mesh.position.z = 1.2 + t * 10
          a2.mesh.position.z = 1.2 + t * 10
          a1.mesh.scale.setScalar(0.7 + t * 1.1)
          a2.mesh.scale.setScalar(0.7 + t * 1.1)
          a1.m.opacity = fade
          a2.m.opacity = fade
        })
        break
      }

      case 'hyper-warp': {
        const streaks: { mesh: THREE.Mesh; m: THREE.MeshBasicMaterial; z0: number }[] = []
        for (let i = 0; i < 24; i += 1) {
          const a = (i / 24) * Math.PI * 2
          const r = 1.8 + (i % 3) * 0.9
          const m = additiveBasic(i % 2 ? '#ffffff' : def.color, 0.85)
          const mesh = new THREE.Mesh(geos.box, m)
          const z0 = (Math.random() - 0.5) * 10
          mesh.position.set(Math.cos(a) * r, 1.2 + Math.sin(a) * r * 0.65, z0)
          mesh.scale.set(0.08, 0.08, 3.8)
          group.add(mesh)
          streaks.push({ mesh, m, z0 })
        }
        register(1.3, t => {
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          streaks.forEach(s => {
            s.mesh.position.z = ((s.z0 - t * 28 + 15) % 16) - 8
            s.mesh.scale.z = 2.5 + t * 6.5
            s.m.opacity = fade * 0.9
          })
        })
        break
      }

      case 'time-flux':
      case 'beskar-jet': {
        const isFlux = def.id === 'time-flux'
        const trailMat = additiveBasic(def.color, 0.9)
        const sparkMat = additiveBasic(def.accent, 0.95)
        const left = new THREE.Mesh(geos.box, trailMat)
        const right = new THREE.Mesh(geos.box, trailMat)
        left.position.set(-0.85, isFlux ? 0.16 : 0.95, -4)
        right.position.set(0.85, isFlux ? 0.16 : 0.95, -4)
        const flash = new THREE.Mesh(geos.sphere, sparkMat)
        flash.position.set(0, 1.1, isFlux ? 0.6 : -1.4)
        group.add(left, right, flash)
        register(1.4, t => {
          const fade = Math.max(0, 1 - t)
          const len = 8 + t * 10
          left.scale.set(isFlux ? 0.34 : 0.45, isFlux ? 0.32 : 0.45, len)
          right.scale.copy(left.scale)
          left.position.z = -1.2 - len * 0.45
          right.position.z = left.position.z
          flash.scale.setScalar((1.1 + t * 2.5) * fade)
          trailMat.opacity = fade * 0.9
          sparkMat.opacity = fade
        })
        break
      }

      case 'digital-rain': {
        const tex = getMatrixTexture()
        const cols: { mesh: THREE.Mesh; m: THREE.MeshBasicMaterial }[] = []
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2
          const m = additiveBasic('#24ff66', 0.85, THREE.DoubleSide, tex)
          const mesh = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(0.9, 4.4)), m)
          mesh.position.set(Math.cos(a) * 2.4, 2.2, Math.sin(a) * 2.4)
          mesh.lookAt(0, 2.2, 0)
          group.add(mesh)
          cols.push({ mesh, m })
        }
        register(1.5, (t, dt) => {
          tex.offset.y += dt * 2.2
          const fade = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1
          cols.forEach(({ mesh, m }, i) => {
            mesh.position.y = 1.8 + Math.sin(t * 6 + i) * 0.45
            m.opacity = fade * 0.88
          })
        })
        break
      }

      case 'dino-quake':
      case 'valyrian-frost': {
        const isFrost = def.id === 'valyrian-frost'
        const shards: { mesh: THREE.Mesh; vel: THREE.Vector3; baseH: number }[] = []
        for (let i = 0; i < 14; i += 1) {
          const a = (i / 14) * Math.PI * 2
          const r = 1.6 + (i % 2) * 0.9
          const m = isFrost
            ? additiveBasic(i % 2 ? '#8ae8ff' : '#ffffff', 0.88)
            : addMat(new THREE.MeshStandardMaterial({ color: i % 2 ? '#8f6b4a' : '#ff9f43', roughness: 0.7, transparent: true }))
          const mesh = new THREE.Mesh(isFrost ? geos.cone : geos.octa, m)
          mesh.position.set(Math.cos(a) * r, isFrost ? 0.2 : 0.4, Math.sin(a) * r)
          mesh.rotation.set((Math.random() - 0.5) * 0.5, a, (Math.random() - 0.5) * 0.5)
          const bh = isFrost ? 1.4 + Math.random() * 1.4 : 0.7 + Math.random() * 0.7
          mesh.scale.setScalar(bh)
          group.add(mesh)
          shards.push({
            mesh,
            vel: new THREE.Vector3(Math.cos(a) * 3.2, isFrost ? 0.5 : 5.5 + Math.random() * 3, Math.sin(a) * 3.2),
            baseH: bh,
          })
        }
        register(1.4, (t, dt) => {
          const fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1
          shards.forEach(s => {
            if (isFrost) {
              const grow = Math.min(1, t * 5)
              s.mesh.scale.set(0.55 * s.baseH, grow * s.baseH * 1.4, 0.55 * s.baseH)
              s.mesh.position.y = grow * s.baseH * 0.65
            } else {
              s.mesh.position.addScaledVector(s.vel, dt)
              s.vel.y -= 13 * dt
              s.mesh.rotation.x += dt * 4
            }
            ;(s.mesh.material as THREE.Material & { opacity: number }).opacity = fade
          })
        }, isFrost)
        break
      }

      case 'upside-rift': {
        const riftMat = additiveBasic('#e62244', 0.92)
        const edgeMat = additiveBasic('#7b2cbf', 0.7)
        const crack = new THREE.Mesh(geos.octa, riftMat)
        crack.position.set(0, 2.2, 0.5)
        crack.scale.set(0.8, 3.8, 0.35)
        const halo = new THREE.Mesh(geos.octa, edgeMat)
        halo.position.copy(crack.position)
        halo.scale.set(1.5, 4.4, 0.55)
        group.add(crack, halo)
        const bolts = [0, 1, 2].map(i => {
          const pts = [0, 1, 2, 3, 4].map(k => new THREE.Vector3((Math.random() - 0.5) * 2.5, k * 1.1, (Math.random() - 0.5) * 1.5))
          const b = makeBolt(pts, 0.08, i === 0 ? '#ff4d6d' : '#b76bff')
          group.add(b)
          return b
        })
        register(1.45, t => {
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          const pulse = 1 + Math.sin(t * 24) * 0.2
          crack.scale.set(0.75 * pulse, 3.8 * fade, 0.35)
          halo.scale.set(1.5 * pulse, 4.4 * fade, 0.55)
          riftMat.opacity = fade
          edgeMat.opacity = fade * 0.65
          bolts.forEach((b, i) => { b.visible = Math.sin(t * 50 + i * 2) > 0 })
        })
        break
      }

      case 'dragon-breath': {
        const coneMat = additiveBasic('#42f57b', 0.75)
        const innerMat = additiveBasic('#ffd147', 0.9)
        const outer = new THREE.Mesh(geos.cone, coneMat)
        outer.rotation.x = -Math.PI / 2
        outer.position.set(0, 1.1, 4.5)
        const inner = new THREE.Mesh(geos.cone, innerMat)
        inner.rotation.x = -Math.PI / 2
        inner.position.set(0, 1.1, 3.8)
        group.add(outer, inner)
        register(1.3, t => {
          const fade = Math.max(0, 1 - t)
          const len = 5 + t * 5
          outer.scale.set(2.4 + Math.sin(t * 30) * 0.3, len, 2.4)
          inner.scale.set(1.2, len * 0.8, 1.2)
          coneMat.opacity = fade * 0.78
          innerMat.opacity = fade * 0.92
        })
        break
      }

      case 'hexcore-burst': {
        const crystals: { mesh: THREE.Mesh; a: number }[] = []
        for (let i = 0; i < 8; i += 1) {
          const m = additiveBasic(i % 2 ? def.color : def.accent, 0.92)
          const mesh = new THREE.Mesh(geos.octa, m)
          group.add(mesh)
          crystals.push({ mesh, a: (i / 8) * Math.PI * 2 })
        }
        const gyro1 = new THREE.Mesh(geos.ring, additiveBasic(def.accent, 0.85))
        const gyro2 = new THREE.Mesh(geos.ring, additiveBasic(def.color, 0.85))
        gyro1.position.y = gyro2.position.y = 1.6
        group.add(gyro1, gyro2)
        register(1.5, t => {
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          gyro1.rotation.set(t * 6, t * 4, 0)
          gyro2.rotation.set(-t * 5, 0, t * 7)
          gyro1.scale.setScalar(1.8 + t * 1.4)
          gyro2.scale.setScalar(1.4 + t * 1.8)
          ;(gyro1.material as THREE.MeshBasicMaterial).opacity = fade
          ;(gyro2.material as THREE.MeshBasicMaterial).opacity = fade
          crystals.forEach((c, i) => {
            const ang = c.a + t * 7
            const r = 1.6 + t * 2.2
            c.mesh.position.set(Math.cos(ang) * r, 1.5 + Math.sin(t * 10 + i) * 0.6, Math.sin(ang) * r)
            c.mesh.rotation.y = t * 10
            ;(c.mesh.material as THREE.MeshBasicMaterial).opacity = fade
          })
        })
        break
      }

      case 'super-aura': {
        const flames: { mesh: THREE.Mesh; a: number; m: THREE.MeshBasicMaterial }[] = []
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2
          const m = additiveBasic(i % 3 === 0 ? '#ffffff' : '#ffd924', 0.72)
          const mesh = new THREE.Mesh(geos.cone, m)
          mesh.position.set(Math.cos(a) * 1.15, 1.2, Math.sin(a) * 1.15)
          group.add(mesh)
          flames.push({ mesh, a, m })
        }
        const shellMat = additiveBasic('#ffe866', 0.36)
        const shell = new THREE.Mesh(geos.sphere, shellMat)
        shell.position.y = 1.25
        shell.scale.set(1.75, 2.5, 1.75)
        group.add(shell)
        register(1.6, t => {
          const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
          shell.scale.set(1.7 + Math.sin(t * 36) * 0.2, 2.5 + Math.cos(t * 30) * 0.35, 1.7)
          shellMat.opacity = 0.38 * fade
          flames.forEach((f, i) => {
            const flicker = 0.8 + Math.abs(Math.sin(t * 28 + i * 1.7)) * 1.1
            f.mesh.scale.set(0.65, flicker * 1.65, 0.65)
            f.mesh.position.y = 0.8 + flicker * 0.55
            f.mesh.rotation.y = f.a + t * 4
            f.m.opacity = 0.72 * fade
          })
        })
        break
      }

      case 'sakura-storm':
      case 'arcane-patronus':
      default: {
        const isSakura = def.id === 'sakura-storm'
        const tex = getCuteSpriteTexture(isSakura ? 'sakura' : 'sparkle')
        const petals: { sp: THREE.Sprite; a: number; y: number; r: number; m: THREE.SpriteMaterial }[] = []
        for (let i = 0; i < 32; i += 1) {
          const m = addMat(new THREE.SpriteMaterial({
            map: tex,
            color: i % 3 === 0 ? def.accent : def.color,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }))
          const sp = new THREE.Sprite(m)
          sp.scale.setScalar(isSakura ? 0.52 : 0.68)
          group.add(sp)
          petals.push({ sp, a: (i / 32) * Math.PI * 2, y: 0.3 + Math.random() * 2.8, r: 1.0 + Math.random() * 2.2, m })
        }
        const auraMat = additiveBasic(def.color, 0.32)
        const aura = new THREE.Mesh(geos.sphere, auraMat)
        aura.position.y = 1.2
        group.add(aura)
        register(1.65, t => {
          const fade = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1
          aura.scale.setScalar(1.2 + t * 3.4)
          auraMat.opacity = 0.3 * fade
          petals.forEach((p, i) => {
            const ang = p.a + t * 8.5
            const rad = p.r + t * 1.6
            p.sp.position.set(Math.cos(ang) * rad, p.y + Math.sin(t * 7 + i) * 0.55 + t * 1.1, Math.sin(ang) * rad)
            p.m.rotation = t * 6 + i
            p.m.opacity = fade
          })
        })
        break
      }
    }
  }
}
