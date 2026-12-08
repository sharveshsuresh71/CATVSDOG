import * as THREE from 'three'
import type { Character, Species } from './characters'

export type PetEmoteState = 'idle' | 'drive' | 'pre-race' | 'emote' | 'boost' | 'hurt' | 'victory' | 'mvp'

export type CuteParticleShape =
  | 'heart'
  | 'star'
  | 'sakura'
  | 'snowflake'
  | 'paw'
  | 'note'
  | 'sparkle'
  | 'bubble'
  | 'crown'
  | 'bolt'

export type PetEmoteProfile = {
  emoteName: string
  greeting: string
  victoryLine: string
  shape: CuteParticleShape
  preRaceColors: string[]
  victoryColors: string[]
  defaultVfxId: string
  style: 'wave' | 'twirl' | 'wink' | 'boop' | 'shinobi' | 'clap' | 'flex' | 'howl' | 'royal' | 'salute'
}

export const PET_EMOTES: Record<string, PetEmoteProfile> = {
  tiger: {
    emoteName: 'Roar Wave',
    greeting: 'RAWR! Ready to pounce!',
    victoryLine: 'King of the Apex!',
    shape: 'star',
    preRaceColors: ['#ffd84d', '#ff9b3d', '#fff4cc'],
    victoryColors: ['#ffd84d', '#ff6e2e', '#ffffff', '#ffdf78'],
    defaultVfxId: 'super-aura',
    style: 'wave',
  },
  snowball: {
    emoteName: 'Crystal Twirl',
    greeting: 'So sparkly! Let’s glide!',
    victoryLine: 'Pure Snow Perfection!',
    shape: 'snowflake',
    preRaceColors: ['#b8f0ff', '#ffd1eb', '#ffffff'],
    victoryColors: ['#8be4ff', '#ffb8e6', '#ffffff', '#c7e8ff'],
    defaultVfxId: 'valyrian-frost',
    style: 'twirl',
  },
  shadow: {
    emoteName: 'Mystic Wink',
    greeting: 'Catch my shadow if you can~',
    victoryLine: 'Moonlight Champion!',
    shape: 'sparkle',
    preRaceColors: ['#b388ff', '#ff75b5', '#ffd86b'],
    victoryColors: ['#9f6bff', '#ff5fa2', '#ffe082', '#d7c4ff'],
    defaultVfxId: 'domain-sphere',
    style: 'wink',
  },
  orangecat: {
    emoteName: 'Marmalade Boop',
    greeting: 'Blep! Treats at the finish!',
    victoryLine: 'Golden Tabby Glory!',
    shape: 'heart',
    preRaceColors: ['#ff8fb8', '#ffbd59', '#fff0b8'],
    victoryColors: ['#ff6fa5', '#ffd153', '#6ef5d0', '#ffffff'],
    defaultVfxId: 'sakura-storm',
    style: 'boop',
  },
  ninjacat: {
    emoteName: 'Shinobi Sign',
    greeting: 'Silent paws. Instant win!',
    victoryLine: 'Shadow Flash Victory!',
    shape: 'sakura',
    preRaceColors: ['#ff5c7c', '#ffd1dc', '#ffe27a'],
    victoryColors: ['#ff4d6d', '#ffb3c6', '#ffd84d', '#ffffff'],
    defaultVfxId: 'thunder-flash',
    style: 'shinobi',
  },
  goldenretriever: {
    emoteName: 'Happy Paw-Clap',
    greeting: 'Woof! Best race ever!',
    victoryLine: 'Goodest Champion Ever!',
    shape: 'heart',
    preRaceColors: ['#ff85a8', '#ffd866', '#8ef5c8'],
    victoryColors: ['#ff6b98', '#ffd84d', '#65e8b8', '#ffffff'],
    defaultVfxId: 'lasso-aura',
    style: 'clap',
  },
  bulldog: {
    emoteName: 'Chomp Flex',
    greeting: 'Outta the way, tough pup!',
    victoryLine: 'Heavyweight Legend!',
    shape: 'paw',
    preRaceColors: ['#ffbe6b', '#ffe0a3', '#ff8c61'],
    victoryColors: ['#ffd84d', '#ff8a4c', '#ffffff', '#ffd08a'],
    defaultVfxId: 'vibranium-pulse',
    style: 'flex',
  },
  husky: {
    emoteName: 'Frosty Howl',
    greeting: 'Awooo! Turbo blizzard time!',
    victoryLine: 'Arctic Speed Master!',
    shape: 'bolt',
    preRaceColors: ['#6ee7ff', '#d6f7ff', '#ffd84d'],
    victoryColors: ['#4ad8ff', '#a8f0ff', '#ff70a6', '#ffffff'],
    defaultVfxId: 'bifrost-storm',
    style: 'howl',
  },
  corgi: {
    emoteName: 'Royal Hop',
    greeting: 'Bow before the cute fluff!',
    victoryLine: 'Royal Zoomies Crown!',
    shape: 'crown',
    preRaceColors: ['#ffe066', '#ff9ec4', '#fff5cc'],
    victoryColors: ['#ffd84d', '#ff82b8', '#9cf26e', '#ffffff'],
    defaultVfxId: 'speed-force',
    style: 'royal',
  },
  dalmatian: {
    emoteName: 'Spot Salute',
    greeting: 'All spots locked on 1st!',
    victoryLine: 'Blazing Hero Finish!',
    shape: 'note',
    preRaceColors: ['#ff616d', '#ffe066', '#ffffff'],
    victoryColors: ['#ff4d5a', '#ffd84d', '#7be3ff', '#ffffff'],
    defaultVfxId: 'arc-repulsor',
    style: 'salute',
  },
}

export function emoteProfileFor(id: string): PetEmoteProfile {
  return PET_EMOTES[id] ?? PET_EMOTES.tiger
}

export type CutePetRig = {
  id: Species
  root: THREE.Group
  bodyGroup: THREE.Group
  headGroup: THREE.Group
  earL: THREE.Group
  earR: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  tail: THREE.Group
  openEyes: THREE.Group
  happyEyes: THREE.Group
  blushL: THREE.Mesh
  blushR: THREE.Mesh
  tongue?: THREE.Mesh
  scarfTails: THREE.Object3D[]
  accessory?: THREE.Object3D
  baseHeadY: number
  blinkClock: number
  emoteState: PetEmoteState
  emoteTimer: number
  earRestL: THREE.Euler
  earRestR: THREE.Euler
}

type EyeStyle = {
  irisTop: string
  irisBottom: string
  pupil: string
  motif: 'star' | 'heart' | 'crescent' | 'double' | 'diamond' | 'ring'
  rightIrisTop?: string
  rightIrisBottom?: string
  lash: boolean
  glow?: string
}

const EYE_STYLES: Record<string, EyeStyle> = {
  tiger: { irisTop: '#b54c08', irisBottom: '#ffcf38', pupil: '#1d100a', motif: 'double', lash: false },
  snowball: { irisTop: '#2472b8', irisBottom: '#a6f0ff', pupil: '#13203d', motif: 'star', lash: true, glow: '#6ddcff' },
  shadow: { irisTop: '#5b1ea6', irisBottom: '#ff70cc', pupil: '#170a24', motif: 'crescent', lash: true, glow: '#c87aff' },
  orangecat: { irisTop: '#167a48', irisBottom: '#78f59d', pupil: '#0f2419', motif: 'heart', lash: true },
  ninjacat: { irisTop: '#a8122d', irisBottom: '#ffaa38', pupil: '#1b0910', motif: 'diamond', lash: false, glow: '#ff6677' },
  goldenretriever: { irisTop: '#4a230b', irisBottom: '#c97b32', pupil: '#190b04', motif: 'heart', lash: true },
  bulldog: { irisTop: '#4a3114', irisBottom: '#b89448', pupil: '#1a1107', motif: 'double', lash: false },
  husky: {
    irisTop: '#0d6ca8',
    irisBottom: '#8ef5ff',
    rightIrisTop: '#b87a10',
    rightIrisBottom: '#ffe675',
    pupil: '#0c1d2b',
    motif: 'ring',
    lash: false,
    glow: '#7be8ff',
  },
  corgi: { irisTop: '#66300e', irisBottom: '#f2a944', pupil: '#1f0f05', motif: 'star', lash: true },
  dalmatian: { irisTop: '#6e1922', irisBottom: '#e86842', pupil: '#1d0a0c', motif: 'double', lash: true },
}

const eyeTexCache = new Map<string, THREE.CanvasTexture>()
const faceTexCache = new Map<string, THREE.CanvasTexture>()
let furMapsCache: { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } | undefined

export function getPlushFurMaps(): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  if (furMapsCache) return furMapsCache
  const size = 256
  const height = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
      const noise = h1 - Math.floor(h1)
      const strand = Math.sin(x * 0.65 + Math.sin(y * 0.14) * 1.9) * 0.34 + Math.cos(y * 0.44 + x * 0.16) * 0.22
      height[y * size + x] = 0.5 + strand * 0.25 + (noise - 0.5) * 0.36
    }
  }
  const normalData = new Uint8Array(size * size * 4)
  const roughData = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x
      const l = height[y * size + ((x + size - 1) % size)]
      const r = height[y * size + ((x + 1) % size)]
      const d = height[((y + size - 1) % size) * size + x]
      const u = height[((y + 1) % size) * size + x]
      let nx = (l - r) * 1.15
      let ny = (d - u) * 0.78
      const inv = 1 / Math.hypot(nx, ny, 1)
      nx *= inv
      ny *= inv
      const o = i * 4
      normalData[o] = Math.round((nx * 0.5 + 0.5) * 255)
      normalData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      normalData[o + 2] = Math.round(inv * 255)
      normalData[o + 3] = 255
      const rv = Math.round(THREE.MathUtils.clamp(202 + (height[i] - 0.5) * 48, 160, 246))
      roughData[o] = roughData[o + 1] = roughData[o + 2] = rv
      roughData[o + 3] = 255
    }
  }
  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat)
  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat)
  for (const map of [normalMap, roughnessMap]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(4, 4)
    map.needsUpdate = true
  }
  furMapsCache = { normalMap, roughnessMap }
  return furMapsCache
}

function makePlushMaterial(color: string, map?: THREE.Texture, bump = 0.18): THREE.MeshPhysicalMaterial {
  const { normalMap, roughnessMap } = getPlushFurMaps()
  const base = new THREE.Color(map ? '#ffffff' : color)
  const sheenCol = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.52)
  return new THREE.MeshPhysicalMaterial({
    color: base,
    map: map ?? null,
    normalMap,
    normalScale: new THREE.Vector2(bump, bump),
    roughnessMap,
    roughness: 0.82,
    metalness: 0,
    sheen: 0.88,
    sheenRoughness: 0.56,
    sheenColor: sheenCol,
    envMapIntensity: 0.85,
  })
}

/** High-detail glossy Pixar/anime sparkle eye texture. */
function makeEyeTexture(key: string, top: string, bottom: string, pupil: string, motif: EyeStyle['motif'], lash: boolean): THREE.CanvasTexture {
  const cached = eyeTexCache.get(key)
  if (cached) return cached
  const s = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = s
  const g = canvas.getContext('2d')!
  const cx = s / 2
  const cy = s / 2

  // Pure bright sclera with gentle top lid ambient shadow
  const scl = g.createLinearGradient(0, 0, 0, s)
  scl.addColorStop(0, '#dde5f4')
  scl.addColorStop(0.28, '#ffffff')
  scl.addColorStop(1, '#fffafc')
  g.fillStyle = scl
  g.fillRect(0, 0, s, s)

  // Outer iris dark limbal ring
  g.beginPath()
  g.arc(cx, cy + 4, 102, 0, Math.PI * 2)
  g.fillStyle = '#18111c'
  g.fill()

  // Lush gradient iris
  const irisGrad = g.createLinearGradient(0, cy - 88, 0, cy + 96)
  irisGrad.addColorStop(0, top)
  irisGrad.addColorStop(0.55, top)
  irisGrad.addColorStop(1, bottom)
  g.beginPath()
  g.arc(cx, cy + 4, 92, 0, Math.PI * 2)
  g.fillStyle = irisGrad
  g.fill()

  // Lower bright bounce crescent inside iris (gives irresistible anime/Pixar depth!)
  const bounce = g.createRadialGradient(cx, cy + 54, 6, cx, cy + 54, 58)
  bounce.addColorStop(0, '#ffffff')
  bounce.addColorStop(0.45, bottom)
  bounce.addColorStop(1, 'rgba(255,255,255,0)')
  g.save()
  g.beginPath()
  g.arc(cx, cy + 4, 88, 0, Math.PI * 2)
  g.clip()
  g.globalAlpha = 0.72
  g.fillStyle = bounce
  g.fillRect(0, 0, s, s)
  g.globalAlpha = 1
  // Subtle iris radial sheen rays
  g.strokeStyle = 'rgba(255,255,255,0.16)'
  g.lineWidth = 3
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2
    g.beginPath()
    g.moveTo(cx + Math.cos(a) * 42, cy + 4 + Math.sin(a) * 42)
    g.lineTo(cx + Math.cos(a) * 86, cy + 4 + Math.sin(a) * 86)
    g.stroke()
  }
  g.restore()

  // Deep glossy pupil
  g.beginPath()
  g.ellipse(cx, cy + 6, 48, 52, 0, 0, Math.PI * 2)
  g.fillStyle = pupil
  g.fill()

  // Upper eyelid soft dark reflection band
  g.beginPath()
  g.arc(cx, cy - 10, 96, Math.PI * 1.08, Math.PI * 1.92)
  g.fillStyle = 'rgba(15,8,25,0.28)'
  g.fill()

  // Signature big glossy primary catchlight
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.ellipse(cx - 34, cy - 30, 27, 23, -0.35, 0, Math.PI * 2)
  g.fill()

  // Secondary lower-right sparkle dot
  g.beginPath()
  g.arc(cx + 34, cy + 36, 12, 0, Math.PI * 2)
  g.fill()

  // Tiny upper-right twinkle
  g.globalAlpha = 0.85
  g.beginPath()
  g.arc(cx + 38, cy - 28, 8, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1

  // Unique motif sparkle per character!
  g.save()
  g.translate(cx - 26, cy + 42)
  g.fillStyle = '#fffef2'
  if (motif === 'star') {
    g.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? 18 : 7
      const a = (i * Math.PI) / 4
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
  } else if (motif === 'heart') {
    g.fillStyle = '#ffe6f2'
    g.beginPath()
    g.moveTo(0, 10)
    g.bezierCurveTo(-18, -4, -14, -18, 0, -6)
    g.bezierCurveTo(14, -18, 18, -4, 0, 10)
    g.fill()
  } else if (motif === 'crescent') {
    g.fillStyle = '#ffe88a'
    g.beginPath()
    g.arc(0, 0, 13, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = bottom
    g.beginPath()
    g.arc(6, -3, 10, 0, Math.PI * 2)
    g.fill()
  } else if (motif === 'diamond') {
    g.beginPath()
    g.moveTo(0, -14)
    g.lineTo(10, 0)
    g.lineTo(0, 14)
    g.lineTo(-10, 0)
    g.closePath()
    g.fill()
  } else if (motif === 'ring') {
    g.strokeStyle = 'rgba(255,255,255,0.8)'
    g.lineWidth = 4
    g.beginPath()
    g.arc(26, -36, 62, 0.4, 2.7)
    g.stroke()
  } else {
    g.beginPath()
    g.arc(0, 0, 8, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()

  // Crisp upper lash line for extra cuteness
  if (lash) {
    g.strokeStyle = '#180f20'
    g.lineWidth = 14
    g.lineCap = 'round'
    g.beginPath()
    g.arc(cx, cy + 4, 104, Math.PI * 1.12, Math.PI * 1.88)
    g.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  eyeTexCache.set(key, tex)
  return tex
}

/**
 * Generates a unique, seamless equirectangular head fur/pattern texture for each of the 10 pets!
 * SphereGeometry in Three.js places +Z (the front face) around u = 0.25.
 */
function makeHeadPatternTexture(character: Character): THREE.CanvasTexture {
  const cached = faceTexCache.get(character.id)
  if (cached) return cached
  const W = 512
  const H = 256
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')!

  // Soft shaded base fur coat
  const bg = g.createLinearGradient(0, 0, 0, H)
  const baseCol = new THREE.Color(character.fur)
  const crownCol = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.08).getStyle()
  const chinCol = baseCol.clone().lerp(new THREE.Color(character.belly), 0.35).getStyle()
  bg.addColorStop(0, crownCol)
  bg.addColorStop(0.65, character.fur)
  bg.addColorStop(1, chinCol)
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)

  // Front face center on Three.js SphereGeometry (rotated -PI/2 around Y so +Z maps to u=0.5!)
  const fx = W * 0.5
  const fy = H * 0.5

  const drawSoftPatch = (x: number, y: number, rx: number, ry: number, color: string, rot = 0) => {
    g.save()
    g.translate(x, y)
    g.rotate(rot)
    g.fillStyle = color
    g.beginPath()
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }

  switch (character.id) {
    case 'tiger': {
      // Lower cream face & bright eye-brow dots
      drawSoftPatch(fx, fy + 44, 96, 56, character.belly)
      drawSoftPatch(fx - 34, fy - 24, 15, 10, '#fff2d2', -0.2)
      drawSoftPatch(fx + 34, fy - 24, 15, 10, '#fff2d2', 0.2)
      // Bold cute tiger forehead stripes
      g.fillStyle = '#3b1c12'
      for (const [dx, w, h, rot] of [[0, 11, 56, 0], [-24, 9, 44, -0.25], [24, 9, 44, 0.25], [-46, 7, 30, -0.45], [46, 7, 30, 0.45]]) {
        drawSoftPatch(fx + dx, fy - 62, w, h * 0.55, '#3b1c12', rot)
      }
      // Cheek stripes & side stripes
      for (const sgn of [-1, 1]) {
        drawSoftPatch(fx + sgn * 84, fy + 6, 26, 7, '#3b1c12', sgn * 0.18)
        drawSoftPatch(fx + sgn * 88, fy + 24, 24, 6.5, '#3b1c12', sgn * -0.08)
        drawSoftPatch(fx + sgn * 150, fy - 18, 22, 9, '#3b1c12', sgn * 0.4)
      }
      break
    }
    case 'snowball': {
      // Soft icy pastel crown shimmer & snowy cloud cheeks
      drawSoftPatch(fx, fy + 38, 102, 58, '#ffffff')
      drawSoftPatch(fx, fy - 68, 70, 32, '#e2f4ff')
      drawSoftPatch(fx - 46, fy - 34, 20, 12, '#f0f8ff')
      drawSoftPatch(fx + 46, fy - 34, 20, 12, '#f0f8ff')
      // Delicate silver-blue pastel beauty marks near temples
      for (const sgn of [-1, 1]) {
        drawSoftPatch(fx + sgn * 80, fy - 14, 14, 5, '#b6d8f0', sgn * -0.2)
      }
      break
    }
    case 'shadow': {
      // Velvet midnight with soft lavender-silver face highlights
      drawSoftPatch(fx, fy + 44, 72, 38, '#4d4c6b')
      drawSoftPatch(fx - 32, fy - 28, 12, 7, '#a89fe8', -0.25)
      drawSoftPatch(fx + 32, fy - 28, 12, 7, '#a89fe8', 0.25)
      // Subtle starry dust on cheeks
      g.fillStyle = 'rgba(255,224,130,0.55)'
      for (const [dx, dy, r] of [[-62, 16, 3], [62, 16, 3], [-72, 4, 2], [72, 4, 2]]) {
        g.beginPath()
        g.arc(fx + dx, fy + dy, r, 0, Math.PI * 2)
        g.fill()
      }
      break
    }
    case 'orangecat': {
      // Warm cream lower cheeks + iconic tabby "M" forehead marking
      drawSoftPatch(fx, fy + 40, 100, 56, '#fff3d6')
      g.strokeStyle = '#9c4014'
      g.lineWidth = 10
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(fx - 30, fy - 42)
      g.lineTo(fx - 18, fy - 72)
      g.lineTo(fx, fy - 52)
      g.lineTo(fx + 18, fy - 72)
      g.lineTo(fx + 30, fy - 42)
      g.stroke()
      for (const sgn of [-1, 1]) {
        drawSoftPatch(fx + sgn * 80, fy + 4, 22, 6, '#a84718', sgn * 0.14)
        drawSoftPatch(fx + sgn * 82, fy + 22, 20, 5.5, '#a84718', sgn * -0.1)
      }
      break
    }
    case 'ninjacat': {
      // Sleek shinobi face with bright cream upper muzzle cutout
      drawSoftPatch(fx, fy + 6, 76, 34, '#3a3f57')
      drawSoftPatch(fx, fy + 44, 96, 48, '#171926') // dark lower shinobi mask tone
      drawSoftPatch(fx - 34, fy - 18, 14, 7, '#757d9e', -0.25)
      drawSoftPatch(fx + 34, fy - 18, 14, 7, '#757d9e', 0.25)
      break
    }
    case 'goldenretriever': {
      // Creamy golden feathered face, adorable soft light eyebrows
      drawSoftPatch(fx, fy + 38, 102, 58, '#fff2d8')
      drawSoftPatch(fx, fy - 8, 22, 42, '#f5cc7d')
      drawSoftPatch(fx - 34, fy - 30, 18, 10, '#fff2d8', -0.18)
      drawSoftPatch(fx + 34, fy - 30, 18, 10, '#fff2d8', 0.18)
      break
    }
    case 'bulldog': {
      // Squishy cream jowl zone + cute dark muzzle mask + adorable forehead wrinkle lines
      drawSoftPatch(fx, fy + 40, 106, 56, '#f6dec4')
      drawSoftPatch(fx - 32, fy - 28, 13, 9, '#f6dec4', -0.2)
      drawSoftPatch(fx + 32, fy - 28, 13, 9, '#f6dec4', 0.2)
      drawSoftPatch(fx - 54, fy - 4, 28, 28, '#966547') // cute ear-side brindle patch
      g.strokeStyle = '#6b452f'
      g.lineWidth = 4.5
      g.lineCap = 'round'
      for (const dy of [-48, -58]) {
        g.beginPath()
        g.moveTo(fx - 26, fy + dy)
        g.quadraticCurveTo(fx, fy + dy - 7, fx + 26, fy + dy)
        g.stroke()
      }
      break
    }
    case 'husky': {
      // Iconic snowy white teardrop arctic face mask + dark slate cap + forehead trefoil!
      drawSoftPatch(fx, fy + 26, 106, 70, '#f7fbff')
      drawSoftPatch(fx - 38, fy - 6, 40, 38, '#f7fbff')
      drawSoftPatch(fx + 38, fy - 6, 40, 38, '#f7fbff')
      // Dark widow's peak bridge
      drawSoftPatch(fx, fy - 52, 20, 44, '#324457')
      drawSoftPatch(fx - 64, fy - 56, 44, 34, '#324457', -0.4)
      drawSoftPatch(fx + 64, fy - 56, 44, 34, '#324457', 0.4)
      // Cute white husky eyebrow beans inside dark forehead
      drawSoftPatch(fx - 28, fy - 42, 13, 8, '#ffffff', -0.3)
      drawSoftPatch(fx + 28, fy - 42, 13, 8, '#ffffff', 0.3)
      break
    }
    case 'corgi': {
      // Classic Pembroke Corgi snowy white blaze up the nose + wide white cheeks!
      drawSoftPatch(fx, fy + 38, 114, 60, '#fff7e8')
      drawSoftPatch(fx, fy - 24, 24, 62, '#fff7e8')
      drawSoftPatch(fx, fy - 64, 14, 28, '#fff7e8')
      drawSoftPatch(fx - 34, fy - 30, 14, 9, '#fff5dc', -0.2)
      drawSoftPatch(fx + 34, fy - 30, 14, 9, '#fff5dc', 0.2)
      break
    }
    case 'dalmatian': {
      // Crisp black eye-patch around left eye + playful polka dots everywhere!
      drawSoftPatch(fx - 36, fy - 4, 38, 34, '#1f212b', -0.22)
      const spots: [number, number, number, number, number][] = [
        [fx + 52, fy - 44, 18, 14, 0.3],
        [fx + 78, fy + 16, 15, 12, -0.2],
        [fx - 80, fy + 26, 13, 11, 0.4],
        [fx - 10, fy - 70, 16, 11, 0.1],
        [fx + 24, fy - 62, 11, 9, -0.4],
        [fx - 68, fy - 48, 14, 12, 0.2],
        [fx + 140, fy - 12, 22, 18, 0.2],
        [fx - 140, fy + 12, 20, 16, -0.3],
        [fx + 190, fy - 36, 16, 14, 0.5],
        [fx - 190, fy - 26, 18, 15, -0.1],
        [fx + 10, fy + 68, 12, 9, 0],
        [W * 0.08, fy + 14, 18, 15, 0.2],
        [W * 0.92, fy - 20, 16, 13, -0.3],
      ]
      for (const [x, y, rx, ry, rot] of spots) drawSoftPatch(x, y, rx, ry, '#1f212b', rot)
      break
    }
    default:
      drawSoftPatch(fx, fy + 40, 86, 48, character.belly)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  faceTexCache.set(character.id, tex)
  return tex
}

/** Builds a smooth curved 3D smile or `:3` mouth tube. */
function makeSmileCurve(points: [number, number, number][], radius: number, color = '#2d1522'): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false)
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.45 }))
}

/** Builds a plush, unmistakable, super-cute 3D pet character with unique face, markings, ears & props. */
export function buildCutePetRider(character: Character): CutePetRig {
  const id = character.id
  const isCat = character.group === 'cat'
  const root = new THREE.Group()
  root.name = `cute-pet-${id}`

  const bodyGroup = new THREE.Group()
  root.add(bodyGroup)

  const furMat = makePlushMaterial(character.fur)
  const darkMat = makePlushMaterial(character.furDark)
  const bellyMat = makePlushMaterial(character.belly, undefined, 0.12)
  const headTex = makeHeadPatternTexture(character)
  const headMat = makePlushMaterial(character.fur, headTex, 0.14)

  const innerEarColor =
    id === 'snowball' ? '#ffc4dc'
    : id === 'shadow' ? '#a594e0'
    : id === 'husky' ? '#f3f7fc'
    : id === 'corgi' ? '#ffb8c8'
    : id === 'dalmatian' ? '#ffc0cb'
    : '#ffa8bc'
  const innerEarMat = new THREE.MeshPhysicalMaterial({
    color: innerEarColor,
    roughness: 0.68,
    sheen: 0.55,
    sheenColor: '#ffffff',
  })

  const noseColor =
    id === 'tiger' || id === 'snowball' || id === 'orangecat' ? '#ff7d9d'
    : id === 'shadow' ? '#d470a8'
    : id === 'ninjacat' ? '#ff6987'
    : id === 'bulldog' ? '#2c1e1d'
    : '#231922'
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: noseColor,
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
  })

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#ffd44d',
    metalness: 0.88,
    roughness: 0.18,
    clearcoat: 0.65,
  })

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: '#dbe6f2',
    metalness: 0.9,
    roughness: 0.16,
    clearcoat: 0.5,
  })

  const collarColor =
    id === 'snowball' ? '#ff8ec6'
    : id === 'shadow' ? '#6b4ce6'
    : id === 'orangecat' ? '#20b2aa'
    : id === 'ninjacat' ? '#e63956'
    : id === 'goldenretriever' ? '#e63946'
    : id === 'bulldog' ? '#2c2233'
    : id === 'husky' ? '#d6336c'
    : id === 'corgi' ? '#48a868'
    : id === 'dalmatian' ? '#e63946'
    : '#e65a24'
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: collarColor,
    roughness: 0.36,
    clearcoat: 0.4,
  })

  // ─── Chubby Plush Torso (seated-friendly cute proportions) ───
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 26, 20), furMat)
  torso.position.set(0, 0.42, 0)
  torso.scale.set(id === 'bulldog' ? 1.14 : 1.0, 1.06, 0.94)
  bodyGroup.add(torso)

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 16), bellyMat)
  belly.position.set(0, 0.4, 0.16)
  belly.scale.set(0.92, 0.96, 0.62)
  bodyGroup.add(belly)

  // Dalmatian chest spots
  if (id === 'dalmatian') {
    for (const [x, y, z, r] of [[-0.22, 0.48, 0.24, 0.06], [0.24, 0.36, 0.22, 0.05], [0.16, 0.56, 0.24, 0.045]] as const) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), darkMat)
      sp.position.set(x, y, z)
      bodyGroup.add(sp)
    }
  }

  // Cute stubby seated legs/feet tucked neatly at bottom
  for (const sgn of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 8, 12), furMat)
    leg.position.set(sgn * 0.21, 0.12, 0.16)
    leg.rotation.x = Math.PI * 0.44
    bodyGroup.add(leg)
    const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), bellyMat)
    pawPad.position.set(sgn * 0.21, 0.12, 0.28)
    pawPad.scale.set(1, 0.82, 0.72)
    bodyGroup.add(pawPad)
  }

  // Collar ring + unique charm
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 12, 28), collarMat)
  collar.rotation.x = Math.PI / 2 + 0.08
  collar.position.set(0, 0.71, 0.02)
  bodyGroup.add(collar)

  const scarfTails: THREE.Object3D[] = []

  if (id === 'shadow' || id === 'husky') {
    const scarfCol = id === 'shadow' ? '#7b4dff' : '#d6336c'
    const stripeCol = id === 'shadow' ? '#ff70b8' : '#e8f7ff'
    const scarfMat = new THREE.MeshPhysicalMaterial({ color: scarfCol, roughness: 0.7, sheen: 0.6 })
    const stripeMat = new THREE.MeshPhysicalMaterial({ color: stripeCol, roughness: 0.65, sheen: 0.5 })
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.075, 12, 26), scarfMat)
    wrap.rotation.x = Math.PI / 2 + 0.06
    wrap.position.set(0, 0.72, 0.02)
    bodyGroup.add(wrap)
    for (const [i, xOff] of [-0.1, 0.06].entries()) {
      const tailPivot = new THREE.Group()
      tailPivot.position.set(xOff, 0.69, -0.24)
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.36 + i * 0.08), i === 0 ? scarfMat : stripeMat)
      ribbon.position.set(0, -0.04, -0.18)
      ribbon.rotation.x = 0.22
      tailPivot.add(ribbon)
      bodyGroup.add(tailPivot)
      scarfTails.push(tailPivot)
    }
  } else if (id === 'goldenretriever') {
    // Explorer crimson front bandana triangle!
    const bandana = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.26, 4), collarMat)
    bandana.rotation.set(Math.PI, Math.PI / 4, 0)
    bandana.scale.set(1.15, 1, 0.45)
    bandana.position.set(0, 0.56, 0.29)
    bodyGroup.add(bandana)
    const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.07, 6, 8), goldMat)
    bone.rotation.z = Math.PI / 2
    bone.position.set(0, 0.65, 0.33)
    bodyGroup.add(bone)
  } else if (id === 'bulldog') {
    // Champion gold studs around collar!
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2
      const stud = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.06, 8), goldMat)
      stud.position.set(Math.sin(a) * 0.31, 0.71, Math.cos(a) * 0.31 + 0.02)
      stud.rotation.set(Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4)
      bodyGroup.add(stud)
    }
  } else if (id === 'orangecat') {
    // Oversized cute golden fish-bell charm
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), goldMat)
    bell.position.set(0, 0.65, 0.31)
    bodyGroup.add(bell)
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.02), new THREE.MeshBasicMaterial({ color: '#472c08' }))
    slot.position.set(0, 0.63, 0.375)
    bodyGroup.add(slot)
  } else if (id === 'ninjacat') {
    // Silver shuriken badge
    const shuriken = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), steelMat)
    shuriken.scale.set(1, 1, 0.32)
    shuriken.position.set(0, 0.66, 0.31)
    bodyGroup.add(shuriken)
  } else if (id === 'snowball') {
    // Crystal icy snow-bell charm
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.068, 0),
      new THREE.MeshPhysicalMaterial({ color: '#a6f0ff', emissive: '#4ac8ff', emissiveIntensity: 0.4, roughness: 0.08, clearcoat: 1 }),
    )
    gem.position.set(0, 0.66, 0.31)
    bodyGroup.add(gem)
  } else {
    // Classic shiny golden tag
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 16), goldMat)
    tag.rotation.x = Math.PI / 2
    tag.position.set(0, 0.65, 0.31)
    bodyGroup.add(tag)
  }

  // ─── Expressive Arms / Paws (animated for waves, claps & cheering!) ───
  const makeArm = (sgn: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(sgn * 0.34, 0.56, 0.08)
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.19, 8, 12), furMat)
    limb.position.set(sgn * 0.04, -0.04, 0.14)
    limb.rotation.x = Math.PI * 0.4
    pivot.add(limb)
    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), bellyMat)
    mitten.position.set(sgn * 0.05, -0.06, 0.27)
    pivot.add(mitten)
    return pivot
  }
  const armL = makeArm(-1)
  const armR = makeArm(1)
  bodyGroup.add(armL, armR)

  // ─── Animated Fluffy Tail ───
  const tail = new THREE.Group()
  tail.position.set(0, 0.26, -0.3)
  if (id === 'corgi' || id === 'bulldog') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(id === 'corgi' ? 0.16 : 0.1, 14, 12), id === 'corgi' ? bellyMat : furMat)
    puff.position.set(0, 0.04, -0.1)
    tail.add(puff)
  } else if (isCat) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.18, -0.22),
      new THREE.Vector3(0, 0.42, -0.28),
      new THREE.Vector3(0, 0.52, -0.18),
    ])
    const tMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.072, 10, false), furMat)
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), id === 'shadow' ? bellyMat : id === 'tiger' ? darkMat : bellyMat)
    tip.position.set(0, 0.52, -0.18)
    tail.add(tMesh, tip)
  } else {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.2, -0.2),
      new THREE.Vector3(0, 0.36, -0.14),
    ])
    const tMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, id === 'husky' ? 0.11 : 0.085, 10, false), id === 'husky' ? bellyMat : furMat)
    tail.add(tMesh)
  }
  bodyGroup.add(tail)

  // ─── HUGE, ADORABLE, UNIQUE 3D HEAD ───
  const baseHeadY = 1.07
  const headGroup = new THREE.Group()
  headGroup.position.set(0, baseHeadY, 0.03)
  bodyGroup.add(headGroup)

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 36, 28), headMat)
  // Align equirectangular u = 0.5 directly toward +Z (front of head!)
  headSphere.rotation.y = -Math.PI / 2
  const hx = id === 'bulldog' ? 1.15 : id === 'corgi' ? 1.1 : id === 'orangecat' ? 1.1 : 1.06
  const hy = id === 'snowball' ? 0.96 : id === 'bulldog' ? 0.92 : 0.96
  const hz = id === 'goldenretriever' || id === 'husky' ? 1.02 : 0.95
  headSphere.scale.set(hx, hy, hz)
  headGroup.add(headSphere)

  // Fluffy plush cheek puffs (gives ultra-lovable silhouette!)
  const cheekMat = id === 'shadow' || id === 'ninjacat' ? furMat : bellyMat
  for (const sgn of [-1, 1]) {
    const cheekPuff = new THREE.Mesh(new THREE.SphereGeometry(id === 'snowball' || id === 'orangecat' ? 0.18 : 0.15, 18, 14), cheekMat)
    cheekPuff.position.set(sgn * (id === 'bulldog' ? 0.34 : 0.32), -0.1, 0.2)
    cheekPuff.scale.set(1.08, 0.8, 0.78)
    headGroup.add(cheekPuff)
    // Extra fluffy side fur tufts for cats & corgi/husky
    if (isCat || id === 'corgi' || id === 'husky') {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.17, 10), id === 'snowball' || id === 'husky' ? bellyMat : furMat)
      tuft.position.set(sgn * 0.45, -0.07, 0.05)
      tuft.rotation.z = -sgn * 1.42
      headGroup.add(tuft)
    }
  }

  // Cute top-of-head fluff tuft (except crowned/capped)
  if (id === 'snowball' || id === 'orangecat' || id === 'goldenretriever' || id === 'tiger') {
    for (const [dx, dy, rz, sc] of [[-0.04, 0.42, 0.25, 1], [0.05, 0.41, -0.28, 0.8]] as const) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.075 * sc, 0.16 * sc, 10), id === 'tiger' ? darkMat : furMat)
      tuft.position.set(dx, dy, 0.08)
      tuft.rotation.set(0.2, 0, rz)
      headGroup.add(tuft)
    }
  }

  // ─── Unique Sculpted Muzzle, Nose, Mouth & Tongue ───
  const muzzleY = -0.09
  const muzzleZ = isCat ? 0.36 : id === 'bulldog' ? 0.35 : 0.41
  let tongue: THREE.Mesh | undefined

  if (id === 'bulldog') {
    // Adorable squishy double jowls + tiny white underbite tooth!
    for (const sgn of [-1, 1]) {
      const jowl = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), bellyMat)
      jowl.position.set(sgn * 0.115, muzzleY - 0.04, muzzleZ)
      jowl.scale.set(1.05, 0.88, 0.85)
      headGroup.add(jowl)
    }
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), bellyMat)
    chin.position.set(0, muzzleY - 0.11, muzzleZ - 0.01)
    chin.scale.set(1.3, 0.65, 0.8)
    headGroup.add(chin)
    const smile = makeSmileCurve([[-0.12, -0.17, muzzleZ + 0.08], [0, -0.15, muzzleZ + 0.12], [0.12, -0.17, muzzleZ + 0.08]], 0.014)
    headGroup.add(smile)
    // Cute tiny white underbite fangs!
    for (const sgn of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.055, 8), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, clearcoat: 0.8 }))
      fang.position.set(sgn * 0.075, -0.155, muzzleZ + 0.105)
      fang.rotation.z = -sgn * 0.15
      headGroup.add(fang)
    }
  } else if (isCat) {
    // Dainty puffy ":3" twin peanut muzzle pads
    for (const sgn of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), id === 'ninjacat' ? darkMat : bellyMat)
      pad.position.set(sgn * 0.072, muzzleY - 0.02, muzzleZ + 0.02)
      pad.scale.set(1.06, 0.84, 0.72)
      headGroup.add(pad)
    }
    const mouthColor = id === 'ninjacat' ? '#ffb3c6' : '#331524'
    const catL = makeSmileCurve([[-0.11, -0.14, muzzleZ + 0.07], [-0.055, -0.185, muzzleZ + 0.092], [0, -0.135, muzzleZ + 0.095]], 0.012, mouthColor)
    const catR = makeSmileCurve([[0, -0.135, muzzleZ + 0.095], [0.055, -0.185, muzzleZ + 0.092], [0.11, -0.14, muzzleZ + 0.07]], 0.012, mouthColor)
    headGroup.add(catL, catR)

    if (id === 'shadow') {
      // Cute tiny single anime fang!
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.044, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
      fang.rotation.x = Math.PI
      fang.position.set(0.058, -0.168, muzzleZ + 0.098)
      headGroup.add(fang)
    }
    if (id === 'orangecat') {
      // Playful blep ":P" tiny pink tongue!
      tongue = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 12, 10),
        new THREE.MeshPhysicalMaterial({ color: '#ff6f99', roughness: 0.22, clearcoat: 0.7 }),
      )
      tongue.position.set(0, -0.188, muzzleZ + 0.09)
      tongue.scale.set(1, 1.15, 0.45)
      headGroup.add(tongue)
    }
    // Delicate cute cat whiskers!
    const whiskerMat = new THREE.MeshBasicMaterial({ color: id === 'shadow' || id === 'ninjacat' ? '#c8c4e8' : '#3a2220' })
    for (const sgn of [-1, 1]) {
      for (const [dy, rz] of [[-0.08, 0.14], [-0.125, -0.06]] as const) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.003, 0.2, 6), whiskerMat)
        w.position.set(sgn * 0.34, dy, muzzleZ - 0.06)
        w.rotation.set(0.18, sgn * -0.35, Math.PI / 2 + sgn * rz)
        headGroup.add(w)
      }
    }
  } else {
    // Lovable soft puppy snout (golden, husky, corgi, dalmatian)
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), bellyMat)
    snout.position.set(0, muzzleY - 0.02, muzzleZ - 0.02)
    snout.scale.set(1.12, 0.78, 0.92)
    headGroup.add(snout)
    const smile = makeSmileCurve([
      [-0.12, -0.135, muzzleZ + 0.075],
      [-0.055, -0.182, muzzleZ + 0.11],
      [0, -0.15, muzzleZ + 0.118],
      [0.055, -0.182, muzzleZ + 0.11],
      [0.12, -0.135, muzzleZ + 0.075],
    ], 0.013)
    headGroup.add(smile)
    // Joyful bouncy pink puppy tongue on golden, corgi, dalmatian!
    if (id === 'goldenretriever' || id === 'corgi' || id === 'dalmatian') {
      const mouthBack = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), new THREE.MeshBasicMaterial({ color: '#591a2e' }))
      mouthBack.position.set(0, -0.175, muzzleZ + 0.088)
      mouthBack.scale.set(1.25, 0.85, 0.4)
      headGroup.add(mouthBack)
      tongue = new THREE.Mesh(
        new THREE.SphereGeometry(0.056, 14, 12),
        new THREE.MeshPhysicalMaterial({ color: '#ff6b96', roughness: 0.2, clearcoat: 0.75 }),
      )
      tongue.position.set(0, -0.205, muzzleZ + 0.112)
      tongue.scale.set(0.95, 1.25, 0.42)
      tongue.rotation.x = 0.25
      headGroup.add(tongue)
    }
  }

  // Glossy wet button/heart nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(isCat ? 0.05 : 0.068, 16, 12), noseMat)
  nose.position.set(0, muzzleY + (isCat ? 0.015 : 0.025), muzzleZ + (isCat ? 0.1 : 0.132))
  nose.scale.set(isCat ? 1.16 : 1.22, 0.8, 0.72)
  headGroup.add(nose)
  const noseGlint = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
  noseGlint.position.set(-0.018, nose.position.y + 0.018, nose.position.z + 0.036)
  headGroup.add(noseGlint)

  // ─── HUGE SPARKLING ANIME/PIXAR EYES (plus animated happy `^_^` eyelids!) ───
  const eyeStyle = EYE_STYLES[id] ?? EYE_STYLES.tiger
  const openEyes = new THREE.Group()
  const happyEyes = new THREE.Group()
  happyEyes.visible = false
  headGroup.add(openEyes, happyEyes)

  const leftTex = makeEyeTexture(`${id}-L`, eyeStyle.irisTop, eyeStyle.irisBottom, eyeStyle.pupil, eyeStyle.motif, eyeStyle.lash)
  const rightTex = eyeStyle.rightIrisTop
    ? makeEyeTexture(`${id}-R`, eyeStyle.rightIrisTop, eyeStyle.rightIrisBottom ?? eyeStyle.irisBottom, eyeStyle.pupil, eyeStyle.motif, eyeStyle.lash)
    : leftTex

  const eyeR = id === 'snowball' || id === 'corgi' || id === 'orangecat' ? 0.128 : 0.118
  const eyeX = id === 'bulldog' ? 0.2 : 0.185
  const eyeY = 0.055
  const eyeZ = 0.375

  for (const sgn of [-1, 1]) {
    const tex = sgn < 0 ? leftTex : rightTex
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      emissive: eyeStyle.glow ? new THREE.Color(eyeStyle.glow) : new THREE.Color('#ffffff'),
      emissiveIntensity: eyeStyle.glow ? 0.18 : 0.06,
      emissiveMap: tex,
    })
    // Slightly domed oval disc so the painted anime iris faces forward cleanly without UV pole distortion!
    const eyeGeo = new THREE.SphereGeometry(eyeR, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55)
    eyeGeo.rotateX(Math.PI / 2)
    // Remap planar UVs on the front dome so the iris texture is razor-sharp!
    const posAttr = eyeGeo.attributes.position
    const uvAttr = eyeGeo.attributes.uv
    for (let i = 0; i < posAttr.count; i += 1) {
      const px = posAttr.getX(i) / eyeR
      const py = posAttr.getY(i) / eyeR
      uvAttr.setXY(i, 0.5 + px * 0.48, 0.5 + py * 0.48)
    }
    uvAttr.needsUpdate = true
    const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat)
    eyeMesh.position.set(sgn * eyeX, eyeY, eyeZ)
    eyeMesh.scale.set(0.95, 1.06, 0.52)
    eyeMesh.rotation.y = sgn * 0.26
    openEyes.add(eyeMesh)

    // Cute tiny rounded eyebrow above each eye
    const browColor =
      id === 'snowball' ? '#b8d4ea'
      : id === 'shadow' ? '#b9a8ff'
      : id === 'ninjacat' ? '#ff6987'
      : id === 'dalmatian' ? '#222430'
      : character.furDark
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.055, 6, 8), new THREE.MeshStandardMaterial({ color: browColor, roughness: 0.6 }))
    brow.position.set(sgn * (eyeX + 0.01), eyeY + 0.155, eyeZ + 0.025)
    brow.rotation.set(0, sgn * 0.22, Math.PI / 2 + sgn * (id === 'bulldog' || id === 'ninjacat' ? 0.24 : -0.18))
    openEyes.add(brow)

    // Happy `^_^` curved blink eyes for cute emotes, greetings & victory dances!
    const arc = makeSmileCurve([
      [sgn * (eyeX - 0.08), eyeY - 0.01, eyeZ + 0.055],
      [sgn * eyeX, eyeY + 0.068, eyeZ + 0.072],
      [sgn * (eyeX + 0.08), eyeY - 0.01, eyeZ + 0.032],
    ], 0.022, id === 'shadow' ? '#ffe082' : '#241229')
    happyEyes.add(arc)
  }

  // ─── Glowing Rosy Blush Cheeks ───
  const blushColor =
    id === 'snowball' ? '#ff9cc8'
    : id === 'shadow' ? '#e879c8'
    : id === 'corgi' ? '#ff6f99'
    : '#ff82a4'
  const blushMat = new THREE.MeshStandardMaterial({
    color: blushColor,
    emissive: blushColor,
    emissiveIntensity: 0.22,
    roughness: 0.65,
    transparent: true,
    opacity: 0.78,
  })
  const makeBlush = (sgn: number) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(id === 'corgi' ? 0.082 : 0.068, 14, 12), blushMat)
    b.position.set(sgn * 0.285, -0.055, 0.345)
    b.scale.set(1.25, 0.66, 0.28)
    b.rotation.y = sgn * 0.45
    return b
  }
  const blushL = makeBlush(-1)
  const blushR = makeBlush(1)
  headGroup.add(blushL, blushR)

  // ─── Breed-Unique Sculpted Ears ───
  const earL = new THREE.Group()
  const earR = new THREE.Group()
  const earRestL = new THREE.Euler()
  const earRestR = new THREE.Euler()

  if (id === 'goldenretriever' || id === 'dalmatian') {
    // Soft velvety floppy bouncing ears!
    for (const [sgn, gEar] of [[-1, earL], [1, earR]] as const) {
      gEar.position.set(sgn * 0.38, 0.22, 0.02)
      const eMat = id === 'dalmatian' && sgn < 0 ? darkMat : furMat
      const flap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), eMat)
      flap.position.set(sgn * 0.06, -0.2, 0.02)
      flap.scale.set(0.56, 1.48, 0.92)
      flap.rotation.z = sgn * 0.24
      gEar.add(flap)
      if (id === 'dalmatian' && sgn > 0) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), darkMat)
        dot.position.set(0.12, -0.22, 0.06)
        gEar.add(dot)
      }
    }
    earRestL.set(0, 0, 0.08)
    earRestR.set(0, 0, -0.08)
  } else if (id === 'bulldog') {
    // Adorable rose-folded chunky puppy ears
    for (const [sgn, gEar] of [[-1, earL], [1, earR]] as const) {
      gEar.position.set(sgn * 0.38, 0.27, 0.02)
      const fold = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), darkMat)
      fold.position.set(sgn * 0.05, -0.04, 0.03)
      fold.scale.set(0.85, 0.68, 0.9)
      fold.rotation.z = sgn * 0.5
      gEar.add(fold)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), innerEarMat)
      tip.position.set(sgn * 0.05, -0.06, 0.075)
      tip.scale.set(0.7, 0.5, 0.4)
      gEar.add(tip)
    }
    earRestL.set(0, 0, 0.1)
    earRestR.set(0, 0, -0.1)
  } else if (id === 'corgi') {
    // Iconic OVERSIZED round fluffy Pembroke Corgi butterfly ears!
    for (const [sgn, gEar] of [[-1, earL], [1, earR]] as const) {
      gEar.position.set(sgn * 0.3, 0.34, 0)
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), furMat)
      outer.position.set(sgn * 0.07, 0.16, 0)
      outer.scale.set(0.82, 1.32, 0.45)
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), innerEarMat)
      inner.position.set(sgn * 0.07, 0.15, 0.06)
      inner.scale.set(0.75, 1.18, 0.28)
      gEar.add(outer, inner)
    }
    earRestL.set(0, 0, 0.42)
    earRestR.set(0, 0, -0.42)
  } else {
    // Perky cute cat & husky wolf ears with rounded plush bevels & inner ear pads!
    const tall = id === 'husky' ? 0.36 : id === 'shadow' ? 0.34 : 0.3
    for (const [sgn, gEar] of [[-1, earL], [1, earR]] as const) {
      gEar.position.set(sgn * 0.27, 0.32, 0.01)
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.175, tall, 16), id === 'husky' ? darkMat : furMat)
      outer.position.set(sgn * 0.02, tall * 0.44, 0)
      outer.scale.set(1, 1, 0.62)
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.115, tall * 0.72, 14), innerEarMat)
      inner.position.set(sgn * 0.02, tall * 0.38, 0.048)
      inner.scale.set(1, 1, 0.4)
      gEar.add(outer, inner)
      if (id === 'tiger' || id === 'snowball') {
        // Fluffy ear-tip lynx tuft!
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), id === 'tiger' ? darkMat : bellyMat)
        tip.position.set(sgn * 0.02, tall * 0.88, 0)
        gEar.add(tip)
      }
    }
    earRestL.set(0.08, 0, id === 'husky' ? 0.22 : 0.32)
    earRestR.set(0.08, 0, id === 'husky' ? -0.22 : -0.32)
  }
  earL.rotation.copy(earRestL)
  earR.rotation.copy(earRestR)
  headGroup.add(earL, earR)

  // ─── Signature Cute 3D Head Accessories (instant recognition!) ───
  let accessory: THREE.Object3D | undefined

  if (id === 'tiger') {
    // Mini golden aviator racing goggles on forehead!
    const gog = new THREE.Group()
    gog.position.set(0, 0.29, 0.28)
    gog.rotation.x = -0.45
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.032, 8, 28), new THREE.MeshStandardMaterial({ color: '#452418', roughness: 0.7 }))
    strap.rotation.x = Math.PI / 2 + 0.1
    strap.position.set(0, -0.05, -0.27)
    gog.add(strap)
    const lensMat = new THREE.MeshPhysicalMaterial({ color: '#58e8ff', emissive: '#1ea0c9', emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.2, clearcoat: 1 })
    for (const sgn of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.024, 10, 20), goldMat)
      rim.position.set(sgn * 0.125, 0, 0.05)
      rim.rotation.y = sgn * 0.22
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.084, 14, 10), lensMat)
      lens.position.set(sgn * 0.125, 0, 0.04)
      lens.scale.set(1, 1, 0.35)
      gog.add(rim, lens)
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), goldMat)
    bridge.rotation.z = Math.PI / 2
    bridge.position.set(0, 0, 0.065)
    gog.add(bridge)
    headGroup.add(gog)
    accessory = gog
  } else if (id === 'snowball') {
    // Adorable satin pearl-pink ribbon bow on right ear!
    const bow = new THREE.Group()
    bow.position.set(0.24, 0.36, 0.2)
    bow.rotation.set(-0.2, 0.25, -0.42)
    const bowMat = new THREE.MeshPhysicalMaterial({ color: '#ff7ebb', roughness: 0.28, sheen: 0.9, sheenColor: '#ffd9ec', clearcoat: 0.35 })
    for (const sgn of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), bowMat)
      loop.position.set(sgn * 0.11, 0, 0)
      loop.scale.set(1.2, 0.82, 0.48)
      loop.rotation.z = sgn * 0.25
      bow.add(loop)
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), new THREE.MeshPhysicalMaterial({ color: '#fff4fb', roughness: 0.1, clearcoat: 1 }))
    bow.add(knot)
    headGroup.add(bow)
    accessory = bow
  } else if (id === 'shadow') {
    // Glowing mystic golden crescent-star gem on forehead!
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshPhysicalMaterial({ color: '#ffe066', emissive: '#ff9e40', emissiveIntensity: 0.75, roughness: 0.08, clearcoat: 1 }),
    )
    gem.position.set(0, 0.23, 0.405)
    gem.scale.set(0.85, 1.25, 0.45)
    headGroup.add(gem)
    accessory = gem
  } else if (id === 'ninjacat') {
    // Tied scarlet shinobi headband + brushed steel forehead plate + fluttering tails!
    const bandMat = new THREE.MeshPhysicalMaterial({ color: '#e62e4d', roughness: 0.5, sheen: 0.6 })
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.048, 12, 32), bandMat)
    band.rotation.x = Math.PI / 2 - 0.12
    band.position.set(0, 0.23, 0.02)
    headGroup.add(band)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.045), steelMat)
    plate.position.set(0, 0.26, 0.405)
    plate.rotation.x = -0.28
    headGroup.add(plate)
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshBasicMaterial({ color: '#e62e4d' }))
    dot.position.set(0, 0.26, 0.43)
    headGroup.add(dot)
    for (const sgn of [-1, 1]) {
      const tailPivot = new THREE.Group()
      tailPivot.position.set(sgn * 0.06, 0.2, -0.4)
      const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.34), bandMat)
      tailMesh.position.set(sgn * 0.04, -0.02, -0.16)
      tailMesh.rotation.y = sgn * 0.28
      tailPivot.add(tailMesh)
      headGroup.add(tailPivot)
      scarfTails.push(tailPivot)
    }
    accessory = plate
  } else if (id === 'corgi') {
    // Tiny royal golden crown tilted jauntily on head!
    const crown = new THREE.Group()
    crown.position.set(0, 0.43, 0.06)
    crown.rotation.set(0.12, 0, -0.14)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.1, 16), goldMat)
    crown.add(base)
    const rubyMat = new THREE.MeshPhysicalMaterial({ color: '#ff3b77', emissive: '#ff2a68', emissiveIntensity: 0.4, roughness: 0.08, clearcoat: 1 })
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 8), goldMat)
      spike.position.set(Math.sin(a) * 0.125, 0.09, Math.cos(a) * 0.125)
      crown.add(spike)
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), i === 0 ? rubyMat : new THREE.MeshBasicMaterial({ color: '#fff9e6' }))
      pearl.position.set(Math.sin(a) * 0.125, 0.145, Math.cos(a) * 0.125)
      crown.add(pearl)
    }
    headGroup.add(crown)
    accessory = crown
  } else if (id === 'dalmatian') {
    // Jaunty red-and-gold racing visor cap!
    const cap = new THREE.Group()
    cap.position.set(0, 0.34, 0.04)
    cap.rotation.set(-0.14, 0, 0.12)
    const capMat = new THREE.MeshPhysicalMaterial({ color: '#e63244', roughness: 0.34, clearcoat: 0.45 })
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat)
    cap.add(dome)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.03, 18, 1, false, -0.9, 1.8), capMat)
    brim.position.set(0, 0.01, 0.14)
    brim.rotation.x = 0.18
    cap.add(brim)
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goldMat)
    badge.position.set(0, 0.12, 0.25)
    badge.scale.set(1, 1, 0.35)
    cap.add(badge)
    headGroup.add(cap)
    accessory = cap
  }

  root.traverse(obj => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  })

  return {
    id,
    root,
    bodyGroup,
    headGroup,
    earL,
    earR,
    armL,
    armR,
    tail,
    openEyes,
    happyEyes,
    blushL,
    blushR,
    tongue,
    scarfTails,
    accessory,
    baseHeadY,
    blinkClock: (id.length * 0.73) % 3.2,
    emoteState: 'drive',
    emoteTimer: 0,
    earRestL,
    earRestR,
  }
}

/** Triggers a cute timed emote (e.g. player hits E, selects pet in showroom, pre-race wave, etc.). */
export function triggerCuteEmote(rig: CutePetRig, state: PetEmoteState, duration = 1.9): void {
  rig.emoteState = state
  rig.emoteTimer = duration
}

/** Smooth per-frame procedural animation for blinks, happy `^_^` eyes, ear bounce, tail wag & emotes. */
export function updateCutePet(rig: CutePetRig, time: number, dt: number, opts?: {
  steer?: number
  speedRatio?: number
  boosting?: boolean
  stateOverride?: PetEmoteState
}): void {
  const steer = opts?.steer ?? 0
  const speedRatio = opts?.speedRatio ?? 0.3
  const boosting = opts?.boosting ?? false

  if (rig.emoteTimer > 0) {
    rig.emoteTimer = Math.max(0, rig.emoteTimer - dt)
    if (rig.emoteTimer === 0 && (rig.emoteState === 'emote' || rig.emoteState === 'hurt')) {
      rig.emoteState = 'drive'
    }
  }

  const state: PetEmoteState = opts?.stateOverride ?? (rig.emoteTimer > 0 ? rig.emoteState : boosting ? 'boost' : rig.emoteState)
  const profile = emoteProfileFor(rig.id)

  // Reset base transforms softly
  let bodyY = 0
  let bodyYaw = 0
  let bodyRoll = 0
  let headPitch = 0
  let headYaw = -steer * 0.28
  let headRoll = steer * 0.1
  let armLX = 0
  let armRX = 0
  let armLZ = 0
  let armRZ = 0
  let earBounce = Math.sin(time * (4.5 + speedRatio * 7)) * (0.04 + speedRatio * 0.06)
  let happy = false
  let blushGlow = 0.22

  // Natural blinking every ~3.2s during idle/drive
  rig.blinkClock += dt
  const blinkPhase = rig.blinkClock % 3.4
  const naturalBlink = blinkPhase > 3.24

  if (state === 'pre-race' || state === 'idle') {
    const hop = Math.abs(Math.sin(time * 3.8))
    bodyY = hop * 0.06
    headYaw = Math.sin(time * 2.1) * 0.24
    headRoll = Math.sin(time * 2.8) * 0.14
    armRX = -1.25 + Math.sin(time * 10) * 0.32
    armRZ = -0.35 + Math.sin(time * 10) * 0.18
    armLX = -0.15 + Math.cos(time * 4) * 0.12
    earBounce = Math.sin(time * 7.5) * 0.14
    happy = (time % 2.8) < 0.7
    blushGlow = happy ? 0.52 : 0.28
  } else if (state === 'emote') {
    happy = true
    blushGlow = 0.72
    const t = time * 11
    bodyY = Math.abs(Math.sin(time * 7.2)) * 0.16
    earBounce = Math.sin(t * 1.1) * 0.24
    switch (profile.style) {
      case 'twirl':
      case 'howl':
        bodyYaw = Math.sin(time * 6.5) * 0.75
        armLX = -1.4
        armRX = -1.4
        headPitch = profile.style === 'howl' ? -0.34 : -0.1
        break
      case 'clap':
        armLX = -1.1
        armRX = -1.1
        armLZ = 0.28 + Math.sin(t * 1.4) * 0.22
        armRZ = -0.28 - Math.sin(t * 1.4) * 0.22
        headRoll = Math.sin(t * 0.7) * 0.18
        break
      case 'flex':
        armLX = -1.55
        armRX = -1.55
        armLZ = -0.32
        armRZ = 0.32
        headPitch = -0.14
        bodyRoll = Math.sin(t * 0.6) * 0.12
        break
      case 'shinobi':
        armLX = -1.05
        armRX = -1.35
        armLZ = 0.42
        armRZ = -0.38
        headYaw = Math.sin(t * 0.5) * 0.25
        break
      case 'salute':
        armRX = -1.75
        armRZ = 0.25
        armLX = 0.15
        headRoll = -0.16
        break
      default:
        armRX = -1.55 + Math.sin(t) * 0.35
        armLX = -1.25 - Math.sin(t) * 0.25
        headRoll = Math.sin(t * 0.55) * 0.22
        break
    }
  } else if (state === 'victory' || state === 'mvp') {
    const fast = state === 'mvp' ? 1.35 : 1.0
    happy = Math.sin(time * 2.6 * fast) > -0.35
    blushGlow = 0.78
    bodyY = Math.abs(Math.sin(time * 6.2 * fast)) * (state === 'mvp' ? 0.24 : 0.15)
    bodyYaw = Math.sin(time * 3.8 * fast) * (state === 'mvp' ? 0.62 : 0.34)
    bodyRoll = Math.sin(time * 6.2 * fast) * 0.14
    headRoll = -bodyRoll * 0.9
    headPitch = -0.1 + Math.sin(time * 8 * fast) * 0.08
    armLX = -1.45 + Math.sin(time * 10 * fast) * 0.38
    armRX = -1.45 - Math.sin(time * 10 * fast) * 0.38
    armLZ = -0.25
    armRZ = 0.25
    earBounce = Math.sin(time * 12 * fast) * 0.26
  } else if (state === 'boost') {
    headPitch = 0.12
    earBounce = -0.18 + Math.sin(time * 20) * 0.05
    blushGlow = 0.42
    bodyY = Math.sin(time * 22) * 0.02
  } else if (state === 'hurt') {
    headRoll = Math.sin(time * 30) * 0.26
    earBounce = -0.32
    happy = true
  } else {
    // Drive
    bodyY = Math.abs(Math.sin(time * (6 + speedRatio * 8))) * 0.022 * Math.min(1, speedRatio + 0.2)
    headPitch = Math.sin(time * 5.2) * 0.03
    armLX = -0.06 + steer * 0.15
    armRX = -0.06 - steer * 0.15
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bodyY, 14, dt)
  rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, bodyYaw, 10, dt)
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, bodyRoll, 10, dt)

  rig.headGroup.position.y = rig.baseHeadY + (state === 'emote' || state === 'victory' ? Math.sin(time * 12) * 0.018 : 0)
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, headPitch, 12, dt)
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, headYaw, 12, dt)
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, headRoll, 12, dt)

  rig.armL.rotation.x = THREE.MathUtils.damp(rig.armL.rotation.x, armLX, 14, dt)
  rig.armR.rotation.x = THREE.MathUtils.damp(rig.armR.rotation.x, armRX, 14, dt)
  rig.armL.rotation.z = THREE.MathUtils.damp(rig.armL.rotation.z, armLZ, 14, dt)
  rig.armR.rotation.z = THREE.MathUtils.damp(rig.armR.rotation.z, armRZ, 14, dt)

  rig.earL.rotation.set(rig.earRestL.x + (state === 'boost' ? -0.25 : 0), rig.earRestL.y, rig.earRestL.z + earBounce)
  rig.earR.rotation.set(rig.earRestR.x + (state === 'boost' ? -0.25 : 0), rig.earRestR.y, rig.earRestR.z - earBounce)

  const wagSpeed = state === 'victory' || state === 'mvp' || state === 'emote' ? 18 : boosting ? 16 : 6.5 + speedRatio * 6
  const wagAmp = state === 'victory' || state === 'mvp' || state === 'emote' ? 0.58 : boosting ? 0.42 : 0.22
  rig.tail.rotation.y = Math.sin(time * wagSpeed) * wagAmp

  if (rig.tongue) {
    rig.tongue.scale.y = 1.15 + Math.sin(time * (happy ? 16 : 8)) * 0.18
  }

  for (let i = 0; i < rig.scarfTails.length; i += 1) {
    const st = rig.scarfTails[i]
    st.rotation.y = Math.sin(time * (7 + speedRatio * 14) + i * 1.4) * (0.18 + speedRatio * 0.22)
    st.rotation.x = Math.cos(time * (6 + speedRatio * 12) + i) * 0.14 + speedRatio * 0.25
  }

  // Eye expression toggle (happy ^_^ vs glossy open eyes with natural blinks)
  rig.openEyes.visible = !happy
  rig.happyEyes.visible = happy
  rig.openEyes.scale.y = !happy && naturalBlink ? 0.12 : 1

  const bMat = rig.blushL.material as THREE.MeshStandardMaterial
  bMat.emissiveIntensity = blushGlow
}
