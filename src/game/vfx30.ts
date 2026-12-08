import * as THREE from 'three'
import type { Fx } from './fx'
import type { Racer } from './racer'
import type { Track } from './track'

export type VfxId =
  | 1 | 2 | 3 | 4 | 5 | 6
  | 7 | 8 | 9 | 10 | 11 | 12
  | 13 | 14 | 15 | 16 | 17 | 18
  | 19 | 20 | 21 | 22 | 23 | 24
  | 25 | 26 | 27 | 28 | 29 | 30

export type ScreenVfxKind = 'time-freeze' | 'time-rewind' | 'hyperdrive' | 'multiverse-rift' | 'prism-flash'

export type VfxDef = {
  id: VfxId
  name: string
  category: 'A' | 'B' | 'C' | 'D' | 'E'
  location: string
  team: 'cat' | 'dog' | 'shared'
}

export const VFX_CATALOG: VfxDef[] = [
  { id: 1, name: 'Thunder Paw Boost', category: 'A', location: 'exhaust', team: 'shared' },
  { id: 2, name: 'Golden Turbo Flames', category: 'A', location: 'exhaust+wheels', team: 'shared' },
  { id: 3, name: 'Lightning Speed Trail', category: 'A', location: 'behind', team: 'shared' },
  { id: 4, name: 'Paw Spark Drift', category: 'A', location: 'wheels', team: 'shared' },
  { id: 5, name: 'Rainbow Paw Trail', category: 'A', location: 'behind+wheels', team: 'shared' },
  { id: 6, name: 'Shadow Dash', category: 'A', location: 'around', team: 'shared' },
  { id: 7, name: 'Ninja Cat Shadow', category: 'B', location: 'around', team: 'cat' },
  { id: 8, name: 'Nine Lives Shield', category: 'B', location: 'around', team: 'cat' },
  { id: 9, name: 'Cosmic Cat Portal', category: 'B', location: 'track', team: 'cat' },
  { id: 10, name: 'Purrfect Laser', category: 'B', location: 'front', team: 'cat' },
  { id: 11, name: 'Magic Yarn Tornado', category: 'B', location: 'behind', team: 'cat' },
  { id: 12, name: 'Moonlight Claw Slash', category: 'B', location: 'front', team: 'cat' },
  { id: 13, name: 'Firehound Rocket', category: 'C', location: 'behind+exhaust', team: 'dog' },
  { id: 14, name: 'Thunder Bark Shockwave', category: 'C', location: 'around', team: 'dog' },
  { id: 15, name: 'Golden Bone Magnet', category: 'C', location: 'front', team: 'dog' },
  { id: 16, name: 'Puppy Guardian Shield', category: 'C', location: 'around', team: 'dog' },
  { id: 17, name: 'Meteor Bone Strike', category: 'C', location: 'opponent', team: 'dog' },
  { id: 18, name: 'Super Dog Howl', category: 'C', location: 'around', team: 'dog' },
  { id: 19, name: 'Dragon Flame Burst', category: 'D', location: 'exhaust+behind', team: 'shared' },
  { id: 20, name: 'Absolute Zero Freeze', category: 'D', location: 'opponent+track', team: 'shared' },
  { id: 21, name: 'Time Freeze', category: 'D', location: 'screen', team: 'shared' },
  { id: 22, name: 'Time Rewind', category: 'D', location: 'around+screen', team: 'shared' },
  { id: 23, name: 'Hyperdrive Tunnel', category: 'D', location: 'around+screen', team: 'shared' },
  { id: 24, name: 'Black Hole Gravity', category: 'D', location: 'track', team: 'shared' },
  { id: 25, name: 'Phoenix Paw Rebirth', category: 'E', location: 'behind+exhaust', team: 'shared' },
  { id: 26, name: 'Lava Track Eruption', category: 'E', location: 'track+wheels', team: 'shared' },
  { id: 27, name: 'Multiverse Dimension Rift', category: 'E', location: 'track+screen', team: 'shared' },
  { id: 28, name: 'Prism Energy Explosion', category: 'E', location: 'collision+screen', team: 'shared' },
  { id: 29, name: 'Legendary Final Lap', category: 'E', location: 'around', team: 'shared' },
  { id: 30, name: 'Cat vs Dog Champion Celebration', category: 'E', location: 'finish', team: 'shared' },
]

export type Vfx30Hooks = {
  screenEffect?: (kind: ScreenVfxKind, duration: number, tint?: string) => void
  onHitRival?: (victim: Racer, by: Racer | null, label: string) => void
  onToast?: (msg: string) => void
}

type ActiveEffect = {
  id: VfxId
  mesh: THREE.Group
  age: number
  duration: number
  owner?: Racer
  target?: Racer | null
  worldAnchor: THREE.Vector3
  kind:
    | 'aura' | 'ring' | 'portal' | 'laser' | 'tornado' | 'claw'
    | 'meteor' | 'freeze' | 'tunnel' | 'blackhole' | 'lava'
    | 'rift' | 'prism' | 'finallap' | 'celebration' | 'magnet' | 'phoenix'
  speedMul?: number
  hitApplied?: boolean
}

const CAT_COLORS = { primary: '#9d4edd', secondary: '#22d3ee', silver: '#e2e8f0' }
const DOG_COLORS = { primary: '#ff7b29', secondary: '#ffd447', blue: '#38bdf8' }
const RAINBOW = ['#ff5fa2', '#ff9e44', '#ffd84d', '#5de89b', '#5cc8ff', '#a87dff']

const tmpVec = new THREE.Vector3()
const tmpBack = new THREE.Vector3()
const tmpEuler = new THREE.Euler()

function teamColors(racer?: Racer) {
  return racer?.character.group === 'dog'
    ? { a: DOG_COLORS.primary, b: DOG_COLORS.secondary, c: DOG_COLORS.blue, team: 'dog' as const }
    : { a: CAT_COLORS.primary, b: CAT_COLORS.secondary, c: CAT_COLORS.silver, team: 'cat' as const }
}

/**
 * Manages all 30 numbered Cat vs Dog VFX with world-fixed hazards, per-wheel sparks,
 * kart-following shields/auras, projectile strikes, and non-obscuring screen overlays.
 */
export class Vfx30Manager {
  readonly group = new THREE.Group()
  private readonly active: ActiveEffect[] = []
  private readonly shadowRings = new Map<number, THREE.Group>()
  private finalLapLeaderId: number | null = null
  private timeFreezeTimer = 0
  private timeFreezeCaster: Racer | null = null
  private celebrationSpawned = false

  constructor(
    scene: THREE.Scene,
    private readonly fx: Fx,
    private readonly track: Track,
    private readonly hooks: Vfx30Hooks = {},
  ) {
    this.group.name = 'vfx30-layer'
    scene.add(this.group)
  }

  get isTimeFrozen(): boolean {
    return this.timeFreezeTimer > 0
  }

  reset(): void {
    for (const e of this.active) this.removeEffect(e)
    this.active.length = 0
    for (const g of this.shadowRings.values()) {
      this.group.remove(g)
      this.disposeGroup(g)
    }
    this.shadowRings.clear()
    this.finalLapLeaderId = null
    this.timeFreezeTimer = 0
    this.timeFreezeCaster = null
    this.celebrationSpawned = false
  }

  /** Continuous frame hook for movement, wheel sparks, trails, magnet pickup, time freeze & final lap crown. */
  step(dt: number, racers: Racer[], ordered: Racer[], phase: string, lapsTotal: number): void {
    if (this.timeFreezeTimer > 0) {
      this.timeFreezeTimer = Math.max(0, this.timeFreezeTimer - dt)
      for (const r of racers) {
        if (r !== this.timeFreezeCaster && !r.finished && !r.eliminated) {
          r.kart.speedScale = Math.min(r.kart.speedScale, 0.42)
        }
      }
    }

    // Track Final Lap (#29) around leader once anyone reaches final lap
    if (phase === 'racing' && ordered.length > 0) {
      const leader = ordered[0]
      if (leader && !leader.finished && leader.progress.lapsDone >= lapsTotal - 1) {
        if (this.finalLapLeaderId !== leader.id) {
          this.finalLapLeaderId = leader.id
          this.trigger(29, leader, ordered)
        }
      }
    }

    for (const r of racers) {
      if (r.eliminated || r.respawnTime > 0) continue
      const colors = teamColors(r)
      const k = r.kart
      const absSpeed = Math.abs(k.speed)

      // #3 Lightning Speed Trail behind moving kart at high speed
      if (k.grounded && absSpeed > k.spec.maxSpeed * 0.88 && Math.random() < dt * 18) {
        tmpBack.copy(k.forward).multiplyScalar(-1)
        const behind = r.position.clone().addScaledVector(k.forward, -1.6).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.35, (Math.random() - 0.5) * 0.9))
        this.fx.glow.spawn({
          pos: behind,
          vel: tmpBack.clone().multiplyScalar(5 + Math.random() * 4),
          life: 0.28,
          size: 0.24,
          endSize: 0.03,
          color: new THREE.Color(colors.b),
          drag: 1.5,
        })
      }

      // #4 Paw Spark Drift under rear tires during drift
      if (k.drifting && k.grounded && Math.random() < dt * 14) {
        tmpEuler.set(0, k.yaw, 0)
        for (const sp of r.view.sparkPoints) {
          const wp = tmpVec.copy(sp).applyEuler(tmpEuler).add(r.view.root.position)
          const tint = colors.team === 'cat'
            ? (k.driftTier >= 2 ? CAT_COLORS.primary : CAT_COLORS.secondary)
            : (k.driftTier >= 2 ? DOG_COLORS.secondary : DOG_COLORS.primary)
          this.fx.teamParticle(colors.team, wp, new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.4 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5), tint, 0.42 + k.driftTier * 0.07, 0.38)
        }
      }

      // #5 Rainbow Paw Trail when tier-3 boost or high special boost is active
      if (k.boostTime > 0 && k.boostPower >= 1.18 && Math.random() < dt * 20) {
        const rb = RAINBOW[Math.floor(Math.random() * RAINBOW.length)]
        const behind = r.position.clone().addScaledVector(k.forward, -1.4).add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.35, (Math.random() - 0.5) * 1.1))
        this.fx.teamParticle(colors.team, behind, new THREE.Vector3(0, 0.8, 0), rb, 0.62, 0.55)
      }

      // #2 Golden Turbo Flames at exhaust + rear wheels when accelerating at high boost/max speed
      if (k.boostTime > 0 && k.grounded && Math.random() < dt * 16) {
        tmpEuler.set(0, k.yaw, 0)
        for (const sp of r.view.sparkPoints) {
          const wp = tmpVec.copy(sp).applyEuler(tmpEuler).add(r.view.root.position)
          this.fx.glow.spawn({
            pos: wp,
            vel: k.forward.clone().multiplyScalar(-3).add(new THREE.Vector3(0, 1.2, 0)),
            life: 0.22,
            size: 0.28,
            endSize: 0.02,
            color: new THREE.Color('#ffd84d'),
            drag: 2.2,
          })
        }
      }
    }

    this.stepActive(dt, racers, ordered)
  }

  /** Trigger any of the 30 effects cleanly by ID. */
  trigger(id: VfxId, owner: Racer, ordered: Racer[] = [], targetOverride?: Racer | null): void {
    const colors = teamColors(owner)
    const fwd = owner.kart.forward.clone()
    const back = fwd.clone().multiplyScalar(-1)
    const pos = owner.position.clone()
    const rivalAhead = targetOverride ?? ordered.find(r => r !== owner && !r.finished && !r.eliminated && r.place < owner.place) ?? ordered.find(r => r !== owner && !r.finished && !r.eliminated) ?? null

    switch (id) {
      case 1: {
        // Thunder Paw Boost (behind kart exhaust — nitro activation)
        const ex = pos.clone().addScaledVector(back, 1.4).add(new THREE.Vector3(0, 0.45, 0))
        this.fx.flame(ex, back, true, 1.35, colors.b, owner.kartId)
        for (let i = 0; i < 6; i += 1) {
          this.fx.teamParticle(colors.team, ex.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.1, (Math.random() - 0.5) * 0.8)), back.clone().multiplyScalar(4 + Math.random() * 3), colors.b, 0.58, 0.5)
        }
        break
      }
      case 2: {
        // Golden Turbo Flames (exhaust & rear wheels)
        const ex = pos.clone().addScaledVector(back, 1.4).add(new THREE.Vector3(0, 0.4, 0))
        this.fx.flame(ex, back, true, 1.6, '#ffd84d', owner.kartId)
        this.fx.ring(pos, '#ffd84d', 16, 8, 0.4)
        break
      }
      case 3: {
        // Lightning Speed Trail (behind kart)
        for (let i = 0; i < 12; i += 1) {
          this.fx.glow.spawn({
            pos: pos.clone().addScaledVector(back, 1.2 + i * 0.25).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8)),
            vel: back.clone().multiplyScalar(6),
            life: 0.45,
            size: 0.3,
            endSize: 0.04,
            color: new THREE.Color(i % 2 ? colors.b : '#ffffff'),
            drag: 1.4,
          })
        }
        break
      }
      case 4: {
        // Paw Spark Drift (under rear tires)
        const euler = new THREE.Euler(0, owner.kart.yaw, 0)
        for (const sp of owner.view.sparkPoints) {
          const wp = sp.clone().applyEuler(euler).add(owner.view.root.position)
          this.fx.sparks(wp, back, 3, 1.2, colors.a, colors.team)
        }
        break
      }
      case 5: {
        // Rainbow Paw Trail (behind kart)
        for (let i = 0; i < 14; i += 1) {
          this.fx.teamParticle(colors.team, pos.clone().addScaledVector(back, 1 + i * 0.2).add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.45, (Math.random() - 0.5) * 1.1)), back.clone().multiplyScalar(2.5), RAINBOW[i % RAINBOW.length], 0.65, 0.65)
        }
        break
      }
      case 6: {
        // Shadow Dash (around entire kart)
        this.spawnRingShell(6, owner, colors.a, colors.b, 0.85, 2.2)
        owner.kart.boost(0.85, 1.22)
        break
      }
      case 7: {
        // Ninja Cat Shadow (around cat kart)
        this.spawnRingShell(7, owner, '#4c1d95', '#22d3ee', 1.5, 2.5)
        this.fx.dust(pos, '#2e1065', 24, 2.4)
        for (let i = 0; i < 10; i += 1) this.fx.teamParticle('cat', pos.clone().add(new THREE.Vector3(0, 0.7, 0)), new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 2, (Math.random() - 0.5) * 7), '#a855f7', 0.6, 0.65)
        break
      }
      case 8: {
        // Nine Lives Shield (around cat kart)
        this.spawnNineLivesOrbs(8, owner, '#c084fc', '#22d3ee', 4.5)
        owner.shieldTime = Math.max(owner.shieldTime, 4.5)
        break
      }
      case 9: {
        // Cosmic Cat Portal (on track — teleport power-up)
        const entry = pos.clone()
        const loc = this.track.locate(entry, owner.tracker)
        const aheadS = loc.mainS + 34
        const exitPos = this.track.main.pointAt(aheadS, THREE.MathUtils.clamp(loc.lateral, -4.5, 4.5))
        const exitYaw = this.track.main.yawAt(aheadS)
        this.spawnPortal(9, entry, '#9333ea', '#22d3ee', 3.4)
        this.spawnPortal(9, exitPos, '#22d3ee', '#e2e8f0', 3.4)
        owner.kart.teleport(exitPos.clone().setY(exitPos.y + owner.kart.spec.rideHeight), exitYaw)
        owner.kart.boost(1.2, 1.2)
        break
      }
      case 10: {
        // Purrfect Laser (front of cat kart)
        this.spawnLaser(10, owner, '#22d3ee', '#c084fc')
        break
      }
      case 11: {
        // Magic Yarn Tornado (behind cat kart — spins up opponents)
        const anchor = pos.clone().addScaledVector(back, 3.2)
        this.spawnTornado(11, anchor, owner, '#c084fc', '#22d3ee', 4.5)
        break
      }
      case 12: {
        // Moonlight Claw Slash (in front of kart)
        this.spawnClawSlash(12, owner, '#e2e8f0', '#38bdf8')
        break
      }
      case 13: {
        // Firehound Rocket (behind dog kart)
        owner.kart.boost(1.6, 1.35)
        this.fx.flame(pos.clone().addScaledVector(back, 1.5), back, true, 1.9, '#ff7b29', owner.kartId)
        for (let i = 0; i < 10; i += 1) this.fx.teamParticle('dog', pos.clone().addScaledVector(back, 1.4), back.clone().multiplyScalar(5 + Math.random() * 4), i % 2 ? '#ffd447' : '#ff7b29', 0.62, 0.55)
        break
      }
      case 14: {
        // Thunder Bark Shockwave (around dog kart)
        this.spawnShockwave(14, owner, '#38bdf8', '#ffd447', 11, true)
        break
      }
      case 15: {
        // Golden Bone Magnet (around front of kart)
        this.spawnMagnetHalo(15, owner, '#ffd447', '#ff922b', 4.0)
        break
      }
      case 16: {
        // Puppy Guardian Shield (around dog kart)
        this.spawnNineLivesOrbs(16, owner, '#fbbf24', '#38bdf8', 4.5)
        owner.shieldTime = Math.max(owner.shieldTime, 4.5)
        break
      }
      case 17: {
        // Meteor Bone Strike (above opponent)
        const target = rivalAhead
        const dropPos = target ? target.position.clone() : pos.clone().addScaledVector(fwd, 18)
        this.spawnMeteorBone(17, dropPos, owner, target)
        break
      }
      case 18: {
        // Super Dog Howl (around dog kart — slows nearby rivals)
        this.spawnShockwave(18, owner, '#ffd447', '#38bdf8', 13, false)
        break
      }
      case 19: {
        // Dragon Flame Burst (behind exhaust)
        owner.kart.boost(1.4, 1.28)
        for (let i = 0; i < 18; i += 1) {
          const ang = (i / 18) * Math.PI * 4
          const dir = back.clone().multiplyScalar(6).add(new THREE.Vector3(Math.cos(ang) * 2.2, 0.8 + Math.sin(ang) * 1.4, Math.sin(ang) * 2.2))
          this.fx.glow.spawn({ pos: pos.clone().addScaledVector(back, 1.3), vel: dir, life: 0.48, size: 0.46, endSize: 0.05, color: new THREE.Color(i % 3 === 0 ? '#ff3b1f' : i % 3 === 1 ? '#ff9d2e' : '#ffe066'), drag: 1.8 })
        }
        break
      }
      case 20: {
        // Absolute Zero Freeze (around opponent & track surface)
        const target = rivalAhead
        const freezePos = target ? target.position.clone() : pos.clone().addScaledVector(fwd, 14)
        this.spawnIceFreeze(20, freezePos, owner, target)
        break
      }
      case 21: {
        // Time Freeze (entire screen/world)
        this.timeFreezeTimer = 2.8
        this.timeFreezeCaster = owner
        this.spawnShockwave(21, owner, '#7dd3fc', '#e0f2fe', 16, false)
        this.hooks.screenEffect?.('time-freeze', 2.8, '#38bdf8')
        break
      }
      case 22: {
        // Time Rewind (around player/kart & screen)
        this.spawnRingShell(22, owner, '#38bdf8', '#fde047', 1.4, 2.6)
        const safe = this.track.respawn(owner.tracker.loc, 0)
        owner.kart.teleport(safe.pos.clone().setY(safe.pos.y + owner.kart.spec.rideHeight), safe.yaw)
        owner.kart.boost(0.8, 1.15)
        this.hooks.screenEffect?.('time-rewind', 1.2, '#fde047')
        break
      }
      case 23: {
        // Hyperdrive Tunnel (around track/kart & screen)
        owner.kart.boost(2.2, 1.42)
        this.spawnHyperdriveTunnel(23, owner, 2.2)
        this.hooks.screenEffect?.('hyperdrive', 2.2, colors.b)
        break
      }
      case 24: {
        // Black Hole Gravity (fixed on track)
        const at = pos.clone().addScaledVector(fwd, 8)
        const loc = this.track.locate(at, owner.tracker)
        at.y = loc.height + 1.2
        this.spawnBlackHole(24, at, owner, 5.5)
        break
      }
      case 25: {
        // Phoenix Paw Rebirth (behind kart — comeback boost)
        owner.kart.boost(1.9, 1.38)
        this.spawnPhoenixWings(25, owner, 2.0)
        break
      }
      case 26: {
        // Lava Track Eruption (track surface — world fixed)
        const at = pos.clone().addScaledVector(fwd, 6)
        const loc = this.track.locate(at, owner.tracker)
        at.y = loc.height + 0.08
        this.spawnLavaEruption(26, at, owner, 5.0)
        break
      }
      case 27: {
        // Multiverse Dimension Rift (track + screen)
        const entry = pos.clone()
        const loc = this.track.locate(entry, owner.tracker)
        const targetPos = this.track.main.pointAt(loc.mainS + 42, 0)
        const yaw = this.track.main.yawAt(loc.mainS + 42)
        this.spawnPortal(27, entry, '#ec4899', '#38bdf8', 3.6)
        this.spawnPortal(27, targetPos, '#a855f7', '#fde047', 3.6)
        owner.kart.teleport(targetPos.clone().setY(targetPos.y + owner.kart.spec.rideHeight), yaw)
        owner.kart.boost(1.1, 1.25)
        this.hooks.screenEffect?.('multiverse-rift', 0.9, '#c084fc')
        break
      }
      case 28: {
        // Prism Energy Explosion (at collision point + brief prism screen flash)
        this.spawnPrismExplosion(28, pos.clone().add(new THREE.Vector3(0, 0.9, 0)))
        this.hooks.screenEffect?.('prism-flash', 0.55, '#f0abfc')
        break
      }
      case 29: {
        // Legendary Final Lap (around leading kart)
        this.spawnFinalLapCrown(29, owner, 8.0)
        break
      }
      case 30: {
        // Cat vs Dog Champion Celebration (finish line + winner)
        if (!this.celebrationSpawned) {
          this.celebrationSpawned = true
          this.spawnChampionCelebration(30, owner)
        } else {
          this.spawnChampionCelebration(30, owner)
        }
        break
      }
    }
  }

  private spawnRingShell(id: VfxId, owner: Racer, c1: string, c2: string, duration: number, radius: number): void {
    const g = new THREE.Group()
    for (let i = 0; i < 3; i += 1) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (0.7 + i * 0.14), 0.08, 8, 28),
        new THREE.MeshBasicMaterial({ color: i % 2 ? c2 : c1, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      m.rotation.set(i * 0.7, i * 1.1, 0)
      g.add(m)
    }
    g.position.copy(owner.position).setY(owner.position.y + 0.6)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: g.position.clone(), kind: 'aura' })
  }

  private spawnNineLivesOrbs(id: VfxId, owner: Racer, c1: string, c2: string, duration: number): void {
    const g = new THREE.Group()
    const orbCount = id === 8 ? 9 : 6
    const orbGeo = id === 8 ? new THREE.OctahedronGeometry(0.18, 1) : new THREE.BoxGeometry(0.24, 0.14, 0.36)
    for (let i = 0; i < orbCount; i += 1) {
      const a = (i / orbCount) * Math.PI * 2
      const orb = new THREE.Mesh(
        orbGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 ? c2 : c1, transparent: true, opacity: 0.9, toneMapped: false }),
      )
      orb.position.set(Math.cos(a) * 1.9, 0.5 + (i % 2) * 0.25, Math.sin(a) * 1.9)
      g.add(orb)
    }
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.06, 8, 36),
      new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    halo.rotation.x = Math.PI / 2
    halo.position.y = 0.55
    g.add(halo)
    g.position.copy(owner.position)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: g.position.clone(), kind: 'aura' })
  }

  private spawnPortal(id: VfxId, pos: THREE.Vector3, c1: string, c2: string, duration: number): void {
    const g = new THREE.Group()
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.24, 12, 36),
      new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 28),
      new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    g.add(outer, inner)
    g.position.copy(pos).setY(pos.y + 2.4)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, worldAnchor: g.position.clone(), kind: id === 27 ? 'rift' : 'portal' })
  }

  private spawnLaser(id: VfxId, owner: Racer, c1: string, c2: string): void {
    const g = new THREE.Group()
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 24, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    beam.rotation.x = Math.PI / 2
    beam.position.z = 13.5
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 24, 8),
      new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    core.rotation.x = Math.PI / 2
    core.position.z = 13.5
    g.add(beam, core)
    g.position.copy(owner.position).setY(owner.position.y + 0.75)
    g.rotation.y = owner.kart.yaw
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 0.65, owner, worldAnchor: g.position.clone(), kind: 'laser' })
  }

  private spawnTornado(id: VfxId, at: THREE.Vector3, owner: Racer, c1: string, c2: string, duration: number): void {
    const g = new THREE.Group()
    for (let i = 0; i < 6; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.75 + i * 0.28, 0.08, 8, 28),
        new THREE.MeshBasicMaterial({ color: i % 2 ? c2 : c1, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = i * 0.55
      g.add(ring)
    }
    g.position.copy(at)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: at.clone(), kind: 'tornado' })
  }

  private spawnClawSlash(id: VfxId, owner: Racer, c1: string, c2: string): void {
    const g = new THREE.Group()
    for (const offset of [-0.6, 0, 0.6]) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.09, 6, 20, Math.PI * 0.75),
        new THREE.MeshBasicMaterial({ color: offset === 0 ? c1 : c2, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      arc.position.set(offset, 0.8, 2.5)
      arc.rotation.set(0.3, Math.PI / 2, -0.35)
      g.add(arc)
    }
    g.position.copy(owner.position)
    g.rotation.y = owner.kart.yaw
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 0.55, owner, worldAnchor: g.position.clone(), kind: 'claw' })
  }

  private spawnShockwave(id: VfxId, owner: Racer, c1: string, c2: string, radius: number, knock: boolean): void {
    const g = new THREE.Group()
    for (let i = 0; i < 2; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.14 - i * 0.04, 8, 36),
        new THREE.MeshBasicMaterial({ color: i === 0 ? c1 : c2, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.35 + i * 0.35
      g.add(ring)
    }
    g.position.copy(owner.position)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 0.75, owner, worldAnchor: owner.position.clone(), kind: 'ring', speedMul: knock ? radius : -radius })
  }

  private spawnMagnetHalo(id: VfxId, owner: Racer, c1: string, c2: string, duration: number): void {
    const g = new THREE.Group()
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(1.3, 0.12, 8, 24, Math.PI * 1.25),
      new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    arc.rotation.x = Math.PI / 2
    arc.position.set(0, 0.8, 1.9)
    const tip = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.9, toneMapped: false }),
    )
    tip.position.set(0, 0.8, 3.1)
    g.add(arc, tip)
    g.position.copy(owner.position)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: g.position.clone(), kind: 'magnet' })
  }

  private spawnMeteorBone(id: VfxId, targetPos: THREE.Vector3, owner: Racer, target: Racer | null): void {
    const g = new THREE.Group()
    const boneMat = new THREE.MeshStandardMaterial({ color: '#ffd447', emissive: '#ff7b29', emissiveIntensity: 0.85, roughness: 0.25 })
    const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.35, 6, 8), boneMat)
    shaft.rotation.z = Math.PI / 2
    g.add(shaft)
    for (const x of [-0.75, 0.75]) for (const z of [-0.24, 0.24]) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), boneMat)
      k.position.set(x, 0, z)
      g.add(k)
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.2, 28),
      new THREE.MeshBasicMaterial({ color: '#ff7b29', transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -18 + 0.12
    g.add(ring)
    g.position.copy(targetPos).add(new THREE.Vector3(0, 18, 0))
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 0.95, owner, target, worldAnchor: targetPos.clone(), kind: 'meteor' })
  }

  private spawnIceFreeze(id: VfxId, at: THREE.Vector3, owner: Racer, target: Racer | null): void {
    const g = new THREE.Group()
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.85, 0),
      new THREE.MeshPhysicalMaterial({ color: '#bae6fd', emissive: '#0284c7', emissiveIntensity: 0.35, roughness: 0.08, transparent: true, opacity: 0.56, clearcoat: 1 }),
    )
    crystal.position.y = 1.3
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24),
      new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.55, depthWrite: false }),
    )
    patch.rotation.x = -Math.PI / 2
    patch.position.y = 0.06
    g.add(crystal, patch)
    g.position.copy(at)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 2.8, owner, target, worldAnchor: at.clone(), kind: 'freeze' })
    if (target && !target.shielded) {
      target.kart.speedScale = Math.min(target.kart.speedScale, 0.45)
      target.kart.spinOut(0.45, 0.25)
    }
  }

  private spawnHyperdriveTunnel(id: VfxId, owner: Racer, duration: number): void {
    const g = new THREE.Group()
    for (let i = 0; i < 5; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.08, 8, 32),
        new THREE.MeshBasicMaterial({ color: i % 2 ? '#38bdf8' : '#c084fc', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      ring.position.z = -3 + i * 2.2
      g.add(ring)
    }
    g.position.copy(owner.position).setY(owner.position.y + 0.8)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: g.position.clone(), kind: 'tunnel' })
  }

  private spawnBlackHole(id: VfxId, at: THREE.Vector3, owner: Racer, duration: number): void {
    const g = new THREE.Group()
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 16), new THREE.MeshBasicMaterial({ color: '#090612' }))
    const disk = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 3.8, 36),
      new THREE.MeshBasicMaterial({ color: '#9333ea', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    disk.rotation.x = -Math.PI / 2 + 0.18
    g.add(core, disk)
    g.position.copy(at)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: at.clone(), kind: 'blackhole' })
  }

  private spawnPhoenixWings(id: VfxId, owner: Racer, duration: number): void {
    const g = new THREE.Group()
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 2.5, 5),
        new THREE.MeshBasicMaterial({ color: '#ff6b2b', transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      wing.rotation.z = side * (Math.PI * 0.34)
      wing.rotation.x = -0.35
      wing.position.set(side * 1.45, 0.95, -0.75)
      g.add(wing)
    }
    g.position.copy(owner.position)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: g.position.clone(), kind: 'phoenix' })
  }

  private spawnLavaEruption(id: VfxId, at: THREE.Vector3, owner: Racer, duration: number): void {
    const g = new THREE.Group()
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 28),
      new THREE.MeshBasicMaterial({ color: '#ff4d1a', transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false }),
    )
    pool.rotation.x = -Math.PI / 2
    pool.position.y = 0.04
    const plume = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.35, 4.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ff9d2e', transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    plume.position.y = 2.0
    g.add(pool, plume)
    g.position.copy(at)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner, worldAnchor: at.clone(), kind: 'lava' })
  }

  private spawnPrismExplosion(id: VfxId, at: THREE.Vector3): void {
    const g = new THREE.Group()
    for (let i = 0; i < 3; i += 1) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.11, 8, 32),
        new THREE.MeshBasicMaterial({ color: RAINBOW[i * 2], transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      r.rotation.set(i * 0.9, i * 0.6, 0)
      g.add(r)
    }
    g.position.copy(at)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 0.85, worldAnchor: at.clone(), kind: 'prism' })
    this.fx.confetti(at, 28, 1.15, RAINBOW)
  }

  private spawnFinalLapCrown(id: VfxId, leader: Racer, duration: number): void {
    const g = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.08, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = 1.9
    g.add(ring)
    g.position.copy(leader.position)
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration, owner: leader, worldAnchor: g.position.clone(), kind: 'finallap' })
  }

  private spawnChampionCelebration(id: VfxId, winner: Racer): void {
    const start = this.track.main.at(0)
    const team = teamColors(winner)
    const g = new THREE.Group()
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 26, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: side < 0 ? team.a : team.b, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      )
      beam.position.copy(start.pos).addScaledVector(start.right, side * 9).setY(start.pos.y + 13)
      beam.rotation.z = side * 0.25
      g.add(beam)
    }
    this.group.add(g)
    this.active.push({ id, mesh: g, age: 0, duration: 7.5, owner: winner, worldAnchor: start.pos.clone(), kind: 'celebration' })
    this.fx.confetti(winner.position.clone().setY(winner.position.y + 2.8), 64, 1.5, [CAT_COLORS.primary, CAT_COLORS.secondary, DOG_COLORS.primary, DOG_COLORS.secondary, '#ffffff'])
  }

  private stepActive(dt: number, racers: Racer[], ordered: Racer[]): void {
    void ordered
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const e = this.active[i]
      e.age += dt
      const t = Math.min(1, e.age / e.duration)

      switch (e.kind) {
        case 'aura':
        case 'finallap':
        case 'magnet':
        case 'phoenix':
        case 'tunnel': {
          if (e.owner) {
            e.mesh.position.copy(e.owner.position)
            if (e.kind === 'tunnel' || e.kind === 'magnet' || e.kind === 'phoenix') {
              e.mesh.rotation.y = e.owner.kart.yaw
            } else {
              e.mesh.rotation.y += dt * (e.kind === 'aura' ? 2.6 : 1.9)
            }
          }
          if (e.kind === 'magnet' && e.owner) {
            // Pull nearby glow sparks into front of kart as visual magnetic charge
            if (Math.random() < dt * 16) {
              const tip = e.owner.position.clone().addScaledVector(e.owner.kart.forward, 2.2).add(new THREE.Vector3(0, 0.7, 0))
              this.fx.teamParticle('dog', tip.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 0.4, (Math.random() - 0.5) * 4)), e.owner.kart.forward.clone().multiplyScalar(-2), '#ffd447', 0.45, 0.35)
            }
          }
          if (e.kind === 'phoenix' && e.owner && Math.random() < dt * 20) {
            const back = e.owner.kart.forward.clone().multiplyScalar(-1)
            this.fx.teamParticle('cat', e.owner.position.clone().addScaledVector(back, 1.4), back.multiplyScalar(3), Math.random() < 0.5 ? '#ff7b29' : '#ffd84d', 0.56, 0.45)
          }
          break
        }
        case 'ring': {
          if (e.owner) e.mesh.position.copy(e.owner.position)
          const radius = Math.abs(e.speedMul ?? 10)
          const s = 0.8 + t * radius
          e.mesh.scale.setScalar(s)
          e.mesh.children.forEach(c => {
            const mat = (c as THREE.Mesh).material as THREE.MeshBasicMaterial
            mat.opacity = Math.max(0, 0.85 * (1 - t))
          })
          if (!e.hitApplied && e.owner) {
            e.hitApplied = true
            const knock = (e.speedMul ?? 0) > 0
            for (const r of racers) {
              if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
              if (r.position.distanceTo(e.owner.position) <= radius) {
                if (knock) {
                  const dir = r.position.clone().sub(e.owner.position).setY(0).normalize()
                  r.kart.impulse(dir.multiplyScalar(8).add(new THREE.Vector3(0, 4.5, 0)))
                  r.kart.spinOut(0.55, 0.35)
                } else {
                  r.kart.speedScale = Math.min(r.kart.speedScale, 0.65)
                }
                this.hooks.onHitRival?.(r, e.owner, e.id === 14 ? 'Thunder Bark' : 'Super Dog Howl')
              }
            }
          }
          break
        }
        case 'laser': {
          if (e.owner) {
            e.mesh.position.copy(e.owner.position).setY(e.owner.position.y + 0.75)
            e.mesh.rotation.y = e.owner.kart.yaw
            if (!e.hitApplied) {
              e.hitApplied = true
              const fwd = e.owner.kart.forward
              for (const r of racers) {
                if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
                const rel = r.position.clone().sub(e.owner.position)
                const dist = rel.length()
                if (dist < 26 && fwd.dot(rel.clone().normalize()) > 0.82) {
                  r.kart.spinOut(0.65, 0.4)
                  this.fx.ring(r.position, '#22d3ee', 16, 7, 1)
                  this.hooks.onHitRival?.(r, e.owner, 'Purrfect Laser')
                }
              }
            }
          }
          break
        }
        case 'claw': {
          if (e.owner) {
            e.mesh.position.copy(e.owner.position).addScaledVector(e.owner.kart.forward, t * 9)
            e.mesh.rotation.y = e.owner.kart.yaw
            if (!e.hitApplied) {
              e.hitApplied = true
              const fwd = e.owner.kart.forward
              for (const r of racers) {
                if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
                const rel = r.position.clone().sub(e.owner.position)
                if (rel.length() < 11 && fwd.dot(rel.clone().normalize()) > 0.45) {
                  r.kart.impulse(fwd.clone().multiplyScalar(5).add(new THREE.Vector3(0, 4.5, 0)))
                  r.kart.spinOut(0.55, 0.35)
                  this.hooks.onHitRival?.(r, e.owner, 'Moonlight Claw')
                }
              }
            }
          }
          break
        }
        case 'portal':
        case 'rift': {
          e.mesh.rotation.z += dt * 3.5
          e.mesh.scale.setScalar(Math.min(1, t * 4) * (t > 0.8 ? (1 - t) * 5 : 1))
          break
        }
        case 'tornado': {
          e.mesh.rotation.y += dt * 7
          for (const r of racers) {
            if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
            if (r.position.distanceTo(e.worldAnchor) < 4.2 && r.kart.spinTime <= 0) {
              r.kart.spinOut(0.7, 0.4)
              r.kart.impulse(new THREE.Vector3(0, 6.2, 0))
              this.hooks.onHitRival?.(r, e.owner ?? null, 'Magic Yarn Tornado')
            }
          }
          break
        }
        case 'meteor': {
          if (e.target) {
            e.worldAnchor.copy(e.target.position)
          }
          const fall = Math.min(1, t / 0.65)
          const y = THREE.MathUtils.lerp(18, 0.6, fall * fall)
          e.mesh.position.set(e.worldAnchor.x, e.worldAnchor.y + y, e.worldAnchor.z)
          e.mesh.children[0].rotation.y += dt * 12
          if (fall >= 1 && !e.hitApplied) {
            e.hitApplied = true
            this.fx.ring(e.worldAnchor, '#ff7b29', 26, 11, 1.5)
            this.fx.confetti(e.worldAnchor, 16, 0.9, ['#ffd447', '#ff7b29', '#38bdf8'])
            for (const r of racers) {
              if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
              if (r.position.distanceTo(e.worldAnchor) < 6.5) {
                r.kart.spinOut(0.75, 0.45)
                r.kart.impulse(new THREE.Vector3(0, 6.5, 0))
                this.hooks.onHitRival?.(r, e.owner ?? null, 'Meteor Bone Strike')
              }
            }
          }
          break
        }
        case 'freeze': {
          if (e.target && e.age < 1.2) {
            e.mesh.position.copy(e.target.position)
          }
          break
        }
        case 'blackhole': {
          e.mesh.rotation.y += dt * 4.5
          for (const r of racers) {
            if (r === e.owner || r.finished || r.eliminated) continue
            const toCenter = e.worldAnchor.clone().sub(r.position)
            const d = toCenter.length()
            if (d > 1.2 && d < 16) {
              r.kart.impulse(toCenter.normalize().multiplyScalar(dt * 18))
            }
          }
          break
        }
        case 'lava': {
          e.mesh.children[1].scale.set(1 + Math.sin(e.age * 16) * 0.12, 0.8 + Math.sin(e.age * 12) * 0.35, 1 + Math.cos(e.age * 16) * 0.12)
          for (const r of racers) {
            if (r === e.owner || r.finished || r.eliminated || r.shielded) continue
            if (r.position.distanceTo(e.worldAnchor) < 3.4 && r.kart.spinTime <= 0) {
              r.kart.spinOut(0.75, 0.45)
              r.kart.impulse(new THREE.Vector3(0, 5.5, 0))
              this.hooks.onHitRival?.(r, e.owner ?? null, 'Lava Eruption')
            }
          }
          break
        }
        case 'prism': {
          e.mesh.scale.setScalar(1 + t * 9)
          e.mesh.rotation.y += dt * 3
          break
        }
        case 'celebration': {
          e.mesh.rotation.y += dt * 0.65
          if (Math.random() < dt * 4 && e.owner) {
            const p = e.owner.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14, 6 + Math.random() * 6, (Math.random() - 0.5) * 14))
            this.fx.confetti(p, 16, 1.1, [CAT_COLORS.primary, CAT_COLORS.secondary, DOG_COLORS.primary, DOG_COLORS.secondary])
          }
          break
        }
      }

      if (e.age >= e.duration) {
        this.removeEffect(e)
        this.active.splice(i, 1)
      }
    }
  }

  private removeEffect(e: ActiveEffect): void {
    this.group.remove(e.mesh)
    this.disposeGroup(e.mesh)
  }

  private disposeGroup(g: THREE.Group): void {
    g.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.dispose()
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose()
    })
  }
}
