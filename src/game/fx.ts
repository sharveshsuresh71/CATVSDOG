import * as THREE from 'three'
import { ParticlePool } from '../engine/particles'
import { SkidMarks } from '../engine/trail'

/** Drift tier colours: sky blue → candy pink → golden rainbow. */
export const TIER_COLORS = ['#fff4d6', '#62d8ff', '#ff5fb4', '#ffd23f']

const C = (hex: string) => new THREE.Color(hex)
const tmp = new THREE.Vector3()
const tmpV = new THREE.Vector3()

/** Drifting particles that give each track its own atmosphere. */
export type AmbientTheme = {
  colors: string[]
  /** Vertical speed range (negative falls, positive rises). */
  rise: [number, number]
  sway: number
  life: [number, number]
  size: [number, number]
  drag: number
  spin: number
}

export const AMBIENT_THEMES: Record<string, AmbientTheme> = {
  'pet-city': { colors: ['#ffffff', '#fff4b8', '#d4f7ff'], rise: [0.3, 0.7], sway: 0.6, life: [3, 5], size: [0.12, 0.22], drag: 0.2, spin: 1 },
  'dog-park': { colors: ['#e0892f', '#c9652a', '#8bc34a', '#f2c14e'], rise: [-1.1, -0.6], sway: 1.8, life: [4, 6], size: [0.18, 0.28], drag: 0.6, spin: 3 },
  'cat-kingdom': { colors: ['#ffb3d6', '#d9b8ff', '#ffe0f0'], rise: [0.2, 0.45], sway: 1.2, life: [4, 6], size: [0.14, 0.2], drag: 0.5, spin: 2 },
  'candy-island': { colors: ['#ff9ec4', '#9ee7ff', '#fff3a0', '#b8ffd0'], rise: [0.6, 1.1], sway: 0.8, life: [2.5, 4], size: [0.1, 0.18], drag: 0.2, spin: 2 },
  'jungle-chaos': { colors: ['#e8ff6b', '#c8ff4d', '#fff58a'], rise: [0.05, 0.25], sway: 1.6, life: [3, 5], size: [0.1, 0.16], drag: 0.4, spin: 0.5 },
  'volcano-rush': { colors: ['#ff8a3d', '#ff5a2a', '#ffc24a'], rise: [1.2, 2.2], sway: 0.9, life: [1.8, 3], size: [0.1, 0.2], drag: 0.1, spin: 1.5 },
}

function makeShapeTexture(kind: 'paw' | 'bone' | 'spark'): THREE.CanvasTexture {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.clearRect(0, 0, size, size)
  g.fillStyle = '#ffffff'
  if (kind === 'paw') {
    // Central pad + 4 toe beans
    g.beginPath()
    g.ellipse(32, 40, 14, 11, 0, 0, Math.PI * 2)
    g.fill()
    for (const [x, y, rx, ry, rot] of [
      [14, 24, 5.2, 7.2, -0.35],
      [25, 16, 5.2, 7.5, -0.12],
      [39, 16, 5.2, 7.5, 0.12],
      [50, 24, 5.2, 7.2, 0.35],
    ]) {
      g.beginPath()
      g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'bone') {
    g.fillRect(18, 26, 28, 12)
    for (const [x, y] of [
      [16, 23], [16, 41], [48, 23], [48, 41],
    ]) {
      g.beginPath()
      g.arc(x, y, 7.5, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.4, 'rgba(255,255,255,0.75)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class Fx {
  readonly glow: ParticlePool
  readonly puffs: ParticlePool
  readonly bits: ParticlePool
  readonly paws: ParticlePool
  readonly bones: ParticlePool
  readonly skids = new SkidMarks(900)
  private readonly ambient: ParticlePool
  private ambientTimer = 0
  private theme: AmbientTheme = AMBIENT_THEMES['pet-city']
  private scale = 1

  constructor(scene: THREE.Scene) {
    this.glow = new ParticlePool(new THREE.OctahedronGeometry(0.5, 0), 900, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    this.puffs = new ParticlePool(new THREE.IcosahedronGeometry(0.5, 0), 500, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.85, depthWrite: false, flatShading: true, roughness: 1 }))
    this.bits = new ParticlePool(new THREE.BoxGeometry(0.5, 0.12, 0.3), 500, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.5 }))
    const shapeGeo = new THREE.PlaneGeometry(0.85, 0.85)
    shapeGeo.rotateX(-Math.PI / 4)
    this.paws = new ParticlePool(shapeGeo, 320, new THREE.MeshBasicMaterial({ map: makeShapeTexture('paw'), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }))
    this.bones = new ParticlePool(shapeGeo, 320, new THREE.MeshBasicMaterial({ map: makeShapeTexture('bone'), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }))
    this.ambient = new ParticlePool(new THREE.OctahedronGeometry(0.5, 0), 160, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    scene.add(this.glow.mesh, this.puffs.mesh, this.bits.mesh, this.paws.mesh, this.bones.mesh, this.ambient.mesh, this.skids.mesh)
  }

  /** Quality scaling for particle counts (0.4 on low). */
  setDensity(scale: number): void {
    this.scale = scale
  }

  private n(count: number): number {
    const v = count * this.scale
    return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0)
  }

  teamParticle(team: 'cat' | 'dog', at: THREE.Vector3, vel: THREE.Vector3, color: string, size = 0.55, life = 0.65): void {
    const pool = team === 'cat' ? this.paws : this.bones
    pool.spawn({
      pos: at,
      vel,
      life,
      size,
      endSize: size * 0.25,
      color: C(color),
      gravity: -2.2,
      drag: 1.8,
      spin: (Math.random() - 0.5) * 4,
    })
  }

  sparks(at: THREE.Vector3, side: THREE.Vector3, tier: number, intensity = 1, tint?: string, team?: 'cat' | 'dog'): void {
    const color = C(tint ?? TIER_COLORS[Math.min(3, tier)])
    for (let i = 0; i < this.n(6 * intensity); i += 1) {
      tmpV.set(side.x * (3 + Math.random() * 4) + (Math.random() - 0.5) * 2.6, 2.5 + Math.random() * 4.5, side.z * (3 + Math.random() * 4) + (Math.random() - 0.5) * 2.6)
      this.glow.spawn({ pos: at, vel: tmpV, life: 0.34 + Math.random() * 0.24, size: tier >= 3 ? 0.39 : 0.31, endSize: 0.04, color: tier >= 3 && Math.random() < 0.4 ? C(['#7ef9ff', '#ff7ae0', '#b2ff7a'][i % 3]) : color, gravity: -18, drag: 1.7 })
      if (team && i === 0 && tier > 0) {
        const teamColor = team === 'cat' ? (tier >= 2 ? '#c084fc' : '#67e8f9') : (tier >= 2 ? '#fbbf24' : '#fb923c')
        this.teamParticle(team, at, tmpV.clone().multiplyScalar(0.5), teamColor, 0.48, 0.45)
      }
    }
  }

  dust(at: THREE.Vector3, color = '#fff0f6', count = 1, spread = 1): void {
    for (let i = 0; i < this.n(count); i += 1) {
      tmpV.set((Math.random() - 0.5) * 2 * spread, 0.6 + Math.random() * 1.5, (Math.random() - 0.5) * 2 * spread)
      this.puffs.spawn({ pos: tmp.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)), vel: tmpV, life: 0.35 + Math.random() * 0.25, size: 0.22 + Math.random() * 0.12, endSize: 0.8, color: C(color), gravity: 0.5, drag: 2.5 })
    }
  }

  flame(at: THREE.Vector3, back: THREE.Vector3, hot = false, intensity = 1, specialColor?: string, profileId?: string): void {
    const power = THREE.MathUtils.clamp(intensity, 0.7, 2.2)
    const count = profileId === 'rocket' ? 9 : profileId === 'legendary' ? 8 : 6
    for (let i = 0; i < this.n(count * power); i += 1) {
      tmpV.copy(back).multiplyScalar((4 + Math.random() * 5.5) * power).add(
        tmp.set((Math.random() - 0.5) * 1.25 * power, 0.5 + Math.random() * 1.05, (Math.random() - 0.5) * 1.25 * power),
      )
      let c: THREE.Color
      if (profileId === 'legendary') {
        c = C(i % 3 === 0 ? '#ffd45c' : i % 3 === 1 ? '#d578ff' : '#fff8d9')
      } else if (profileId === 'master') {
        c = C(i % 3 === 0 ? '#42f2d8' : i % 3 === 1 ? '#94ffef' : '#ffffff')
      } else if (profileId === 'rocket') {
        c = C(i % 3 === 0 ? '#ff6a2b' : i % 3 === 1 ? '#ffd85c' : '#fff7e0')
      } else if (profileId === 'speed') {
        c = C(i % 3 === 0 ? '#36e5ff' : i % 3 === 1 ? '#ffe06a' : '#ffffff')
      } else if (profileId === 'monster') {
        c = C(i % 3 === 0 ? '#c9ff47' : i % 3 === 1 ? '#ffa238' : '#fff3b0')
      } else if (profileId === 'sports') {
        c = C(i % 3 === 0 ? '#7ce8ff' : i % 3 === 1 ? '#38b6ff' : '#ffffff')
      } else {
        c = specialColor
          ? C(Math.random() < 0.35 ? '#ffffff' : specialColor)
          : hot
            ? C(Math.random() < 0.5 ? '#ff3b2f' : '#ffb13b')
            : C(Math.random() < 0.5 ? '#ffd84d' : '#ff8a3d')
      }
      this.glow.spawn({
        pos: at,
        vel: tmpV,
        life: profileId === 'rocket' ? 0.3 + Math.random() * 0.22 : 0.24 + Math.random() * 0.2,
        size: (profileId === 'rocket' ? 0.5 : 0.42) + power * 0.16,
        endSize: 0.025,
        color: c,
        gravity: profileId === 'legendary' ? 3.5 : 2,
        drag: profileId === 'speed' ? 1.7 : 2.2,
      })
    }
  }

  /** Burst of sugar confetti (crate break, finish). */
  confetti(at: THREE.Vector3, count = 26, power = 1, palette = ['#ff6fa8', '#7fe0ff', '#ffe066', '#b58cff', '#6ff0b0', '#ffffff']): void {
    for (let i = 0; i < this.n(count); i += 1) {
      tmpV.set((Math.random() - 0.5) * 12 * power, (3 + Math.random() * 7) * power, (Math.random() - 0.5) * 12 * power)
      this.bits.spawn({ pos: at, vel: tmpV, life: 0.9 + Math.random() * 0.8, size: 0.6 + Math.random() * 0.4, endSize: 0.2, color: C(palette[i % palette.length]), gravity: -16, drag: 1.4, spin: 10 })
    }
  }

  ring(at: THREE.Vector3, color: string, count = 18, speed = 9, y = 0.5): void {
    for (let i = 0; i < this.n(count); i += 1) {
      const a = (i / count) * Math.PI * 2
      tmpV.set(Math.cos(a) * speed, y + Math.random(), Math.sin(a) * speed)
      this.glow.spawn({ pos: at, vel: tmpV, life: 0.4 + Math.random() * 0.2, size: 0.34, endSize: 0.05, color: C(color), gravity: -3, drag: 3 })
    }
  }

  pollen(at: THREE.Vector3): void {
    this.ring(at, '#ffe066', 22, 10, 2)
    for (let i = 0; i < this.n(10); i += 1) this.dust(at, i % 2 ? '#ffe98a' : '#fff6c2', 1, 1.8)
  }

  goo(at: THREE.Vector3, colors = ['#7ef0c0', '#ff9ec4']): void {
    for (let i = 0; i < this.n(14); i += 1) {
      tmpV.set((Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8)
      this.puffs.spawn({ pos: at, vel: tmpV, life: 0.6 + Math.random() * 0.4, size: 0.5, endSize: 0.3, color: C(colors[i % 2]), gravity: -20, drag: 1 })
    }
  }

  bubblePop(at: THREE.Vector3): void {
    this.ring(at, '#9ff4ff', 24, 8, 1)
    this.ring(at, '#ffb0e8', 16, 6, 3)
  }

  landing(at: THREE.Vector3, impact: number): void {
    const n = Math.min(14, Math.floor(impact))
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2
      this.puffs.spawn({ pos: at, vel: tmpV.set(Math.cos(a) * 5, 0.6, Math.sin(a) * 5), life: 0.35, size: 0.22, endSize: 0.85, color: C('#fff0f6'), gravity: 0, drag: 3 })
    }
  }

  wallHit(at: THREE.Vector3, normal: THREE.Vector3): void {
    for (let i = 0; i < this.n(10); i += 1) {
      tmpV.copy(normal).multiplyScalar(4 + Math.random() * 4).add(new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4))
      this.glow.spawn({ pos: at, vel: tmpV, life: 0.3, size: 0.26, endSize: 0.05, color: C(i % 2 ? '#ffffff' : '#ffe066'), gravity: -20, drag: 1.5 })
    }
  }

  /** Floating sugar sparkles near the camera for atmosphere. */
  setAmbientTheme(theme: AmbientTheme): void {
    this.theme = theme
  }

  updateAmbient(dt: number, focus: THREE.Vector3): void {
    const t = this.theme
    this.ambientTimer += dt * this.scale
    while (this.ambientTimer > 0.06) {
      this.ambientTimer -= 0.06
      const p = new THREE.Vector3(focus.x + (Math.random() - 0.5) * 70, focus.y + Math.random() * 14, focus.z + (Math.random() - 0.5) * 70)
      const rise = t.rise[0] + Math.random() * (t.rise[1] - t.rise[0])
      const sway = t.sway
      this.ambient.spawn({
        pos: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * sway, rise, (Math.random() - 0.5) * sway),
        life: t.life[0] + Math.random() * (t.life[1] - t.life[0]),
        size: t.size[0] + Math.random() * (t.size[1] - t.size[0]),
        endSize: 0,
        color: C(t.colors[Math.floor(Math.random() * t.colors.length)]),
        drag: t.drag,
        spin: t.spin,
      })
    }
  }

  update(dt: number): void {
    this.glow.update(dt)
    this.puffs.update(dt)
    this.bits.update(dt)
    this.paws.update(dt)
    this.bones.update(dt)
    this.ambient.update(dt)
  }

  clear(): void {
    this.glow.clear()
    this.puffs.clear()
    this.bits.clear()
    this.paws.clear()
    this.bones.clear()
    this.skids.clear()
  }
}
