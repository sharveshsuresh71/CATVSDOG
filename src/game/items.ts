import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { COLLISION, groups } from '../engine/kart'
import { RAPIER, type Physics } from '../engine/physics'
import { Trail } from '../engine/trail'
import { CONFIG, type ItemKind } from './config'
import type { Fx } from './fx'
import { Parts } from './kartModel'
import { rollItem } from './rules'
import type { Racer } from './racer'
import type { Track } from './track'

/**
 * Items: collectible candy crates plus themed projectiles, traps, shields and boosts. The scene
 * reports hits through the legacy `bee` / `taffy` callback categories so audio/UI stay decoupled.
 */
export type ItemHooks = {
  sfx(name: string, at: THREE.Vector3, gain?: number): void
  hit(victim: Racer, by: Racer | null, kind: 'bee' | 'taffy'): void
  blocked(victim: Racer): void
  got(racer: Racer): void
  vfx?(id: number, owner: Racer, target?: Racer | null): void
}

type Crate = { mesh: THREE.Group; pos: THREE.Vector3; respawn: number; spin: number }
type Shard = { mesh: THREE.Mesh; body: RAPIER.RigidBody; life: number }
type Trap = { mesh: THREE.Group; body: RAPIER.RigidBody; owner: Racer; life: number; armed: number; wobble: number }
/** Kept as `Bee` and in the `bees` array for the existing warning/AI integration; the visual is now a fish missile. */
type Bee = { mesh: THREE.Group; owner: Racer; target: Racer | null; pos: THREE.Vector3; life: number; trail: Trail }
type Bomb = { mesh: THREE.Group; body: RAPIER.RigidBody; owner: Racer; fuse: number }
type Pulse = { mesh: THREE.Mesh; life: number; duration: number }
type Slap = { mesh: THREE.Group; life: number; duration: number }

const crateGeo = new RoundedBoxGeometry(1.48, 1.48, 1.48, 3, 0.12)
const crateTrim = new THREE.MeshStandardMaterial({ color: '#ffe9ad', metalness: 0.62, roughness: 0.28 })
const crateInset = new THREE.MeshStandardMaterial({ color: '#33283c', metalness: 0.28, roughness: 0.38 })
const crateGem = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff1a6', emissiveIntensity: 0.65, metalness: 0.25, roughness: 0.2 })

function buildCrate(color: string): THREE.Group {
  const root = new THREE.Group()
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.22, emissive: color, emissiveIntensity: 0.12 })
  const body = new THREE.Mesh(crateGeo, paint)
  body.castShadow = true
  body.receiveShadow = true
  root.add(body)
  for (const side of [-1, 1]) {
    const badge = new THREE.Group()
    badge.position.z = side * 0.748
    if (side < 0) badge.rotation.y = Math.PI
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 10, 32), crateTrim)
    const inset = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), crateInset)
    inset.position.z = 0.008
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), crateGem)
    gem.position.z = 0.045
    badge.add(bezel, inset, gem)
    root.add(badge)
    const badgeX = new THREE.Group()
    badgeX.position.x = side * 0.748
    badgeX.rotation.y = side * Math.PI / 2
    const bx = bezel.clone()
    const ix = inset.clone(); ix.position.z = 0.008
    const gx = gem.clone(); gx.position.z = 0.045
    badgeX.add(bx, ix, gx)
    root.add(badgeX)
  }
  return root
}

const fishGeo = (() => {
  const p = new Parts()
  p.add(new THREE.IcosahedronGeometry(0.47, 1), '#ff8c49', [0, 0, 0], [0, 0, 0], [1.15, 0.75, 1.5])
  p.add(new THREE.ConeGeometry(0.35, 0.62, 5), '#ffcf55', [0, 0, -0.72], [Math.PI / 2, 0, 0])
  p.add(new THREE.ConeGeometry(0.2, 0.45, 4), '#ffb044', [0, 0.4, -0.03], [0.5, 0, 0])
  p.add(new THREE.ConeGeometry(0.17, 0.38, 4), '#ffb044', [0, -0.3, -0.02], [-0.5, 0, 0])
  p.add(new THREE.SphereGeometry(0.09, 8, 6), '#ffffff', [0.27, 0.14, 0.42])
  p.add(new THREE.SphereGeometry(0.04, 6, 5), '#26213a', [0.3, 0.14, 0.49])
  p.add(new THREE.SphereGeometry(0.09, 8, 6), '#ffffff', [-0.27, 0.14, 0.42])
  p.add(new THREE.SphereGeometry(0.04, 6, 5), '#26213a', [-0.3, 0.14, 0.49])
  return p.mesh().geometry
})()

const bananaGeo = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.1, 0.28, -0.35),
    new THREE.Vector3(-0.72, 0.42, -0.18),
    new THREE.Vector3(-0.15, 0.48, 0.02),
    new THREE.Vector3(0.45, 0.4, 0.19),
    new THREE.Vector3(1.05, 0.25, 0.42),
  ])
  return new THREE.TubeGeometry(curve, 18, 0.2, 7, false)
})()

const crateColors = ['#ff7ab6', '#7fd9ff', '#b58cff', '#ffb347']

export class Items {
  readonly crates: Crate[] = []
  readonly traps: Trap[] = []
  /** Fish missiles; this name remains stable for existing warning indicators. */
  readonly bees: Bee[] = []
  private readonly shards: Shard[] = []
  private readonly bombs: Bomb[] = []
  private readonly pulses: Pulse[] = []
  private readonly slaps: Slap[] = []
  private readonly group = new THREE.Group()
  private readonly shardGeo = new THREE.BoxGeometry(0.55, 0.55, 0.12)
  private readonly shardMats = ['#ff7ab6', '#7fe0ff', '#ffe066', '#b58cff'].map(c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.4, emissive: c, emissiveIntensity: 0.25 }))
  private time = 0
  private enabled = true

  constructor(scene: THREE.Scene, private readonly physics: Physics, track: Track, private readonly fx: Fx, private readonly hooks: ItemHooks) {
    scene.add(this.group)
    track.itemSpots.forEach((spot, i) => {
      const color = crateColors[i % crateColors.length]
      const g = buildCrate(color)
      g.position.copy(spot.pos)
      this.group.add(g)
      this.crates.push({ mesh: g, pos: spot.pos.clone(), respawn: 0, spin: i * 0.7 })
    })
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) this.reset()
    this.group.visible = enabled
  }

  reset(): void {
    for (const c of this.crates) {
      c.respawn = 0
      c.mesh.visible = true
      c.mesh.scale.setScalar(1)
    }
    for (const t of this.traps) this.removeTrap(t)
    this.traps.length = 0
    for (const b of this.bees) this.removeBee(b)
    this.bees.length = 0
    for (const bomb of this.bombs) this.removeBomb(bomb)
    this.bombs.length = 0
    for (const s of this.shards) this.removeShard(s)
    this.shards.length = 0
    for (const p of this.pulses) this.removePulse(p)
    this.pulses.length = 0
    for (const s of this.slaps) this.removeSlap(s)
    this.slaps.length = 0
    this.time = 0
  }

  /** Fixed-step simulation of crates, traps, projectiles, bombs, and shards. */
  step(dt: number, racers: Racer[], ordered: Racer[]): void {
    if (!this.enabled) return
    this.time += dt
    for (const c of this.crates) {
      if (c.respawn > 0) {
        c.respawn -= dt
        if (c.respawn <= 0) {
          c.mesh.visible = true
          c.mesh.scale.setScalar(0.01)
        }
        continue
      }
      for (const r of racers) {
        if (r.respawnTime > 0 || r.eliminated) continue
        const pickR = r.magnetTime > 0 ? 5.8 : 2.3
        if (r.position.distanceToSquared(c.pos) < pickR * pickR) {
          this.breakCrate(c, r)
          if (!r.item && r.roulette <= 0) {
            r.roulette = CONFIG.items.roulette
            r.rouletteItem = rollItem(r.place - 1, racers.length, Math.random)
            this.hooks.got(r)
          }
          break
        }
      }
    }

    for (const r of racers) {
      if (r.roulette > 0) {
        r.roulette -= dt
        if (r.roulette <= 0) {
          r.item = r.rouletteItem
          r.rouletteItem = null
          r.aiItemDelay = 0.6 + Math.random() * 2.2
        }
      }
      r.shieldTime = Math.max(0, r.shieldTime - dt)
      r.cheeseShieldTime = Math.max(0, r.cheeseShieldTime - dt)
      r.magnetTime = Math.max(0, r.magnetTime - dt)
      r.goo = Math.max(0, r.goo - dt)
      r.incomingBee = 0
    }

    for (let i = this.traps.length - 1; i >= 0; i -= 1) {
      const t = this.traps[i]
      t.life -= dt
      t.armed -= dt
      const tp = t.body.translation()
      if (t.life <= 0 || tp.y < -30) {
        this.removeTrap(t)
        this.traps.splice(i, 1)
        continue
      }
      for (const r of racers) {
        if (r.respawnTime > 0 || r.eliminated || (r === t.owner && t.armed > 0)) continue
        const dx = r.position.x - tp.x
        const dy = r.position.y - tp.y
        const dz = r.position.z - tp.z
        if (dx * dx + dz * dz < 1.75 * 1.75 && Math.abs(dy) < 2) {
          const at = new THREE.Vector3(tp.x, tp.y, tp.z)
          this.fx.goo(at, ['#ffd52e', '#ff9c24'])
          this.hooks.sfx('taffyHit', at)
          if (!this.absorbHit(r)) {
            r.kart.spinOut(CONFIG.items.trapStick, 0.45)
            r.goo = CONFIG.items.trapStick
            r.kart.impulse(new THREE.Vector3((Math.random() - 0.5) * 4, 5.5, (Math.random() - 0.5) * 4))
            r.bounce(1.2)
            this.hooks.hit(r, t.owner === r ? null : t.owner, 'taffy')
          }
          this.removeTrap(t)
          this.traps.splice(i, 1)
          break
        }
      }
    }

    for (let i = this.bombs.length - 1; i >= 0; i -= 1) {
      const bomb = this.bombs[i]
      bomb.fuse -= dt
      const p = bomb.body.translation()
      bomb.mesh.position.set(p.x, p.y, p.z)
      const q = bomb.body.rotation()
      bomb.mesh.quaternion.set(q.x, q.y, q.z, q.w)
      if (bomb.fuse <= 0) {
        this.explodeBomb(bomb, racers)
        this.removeBomb(bomb)
        this.bombs.splice(i, 1)
      }
    }

    for (let i = this.bees.length - 1; i >= 0; i -= 1) {
      const fish = this.bees[i]
      fish.life -= dt
      const ownerIndex = ordered.indexOf(fish.owner)
      if (ownerIndex > 0) fish.target = ordered[ownerIndex - 1].finished ? null : ordered[ownerIndex - 1]
      if (fish.target?.finished) fish.target = null
      if (fish.life <= 0) {
        this.fx.ring(fish.pos, '#ffcf55', 12, 5, 2)
        this.removeBee(fish)
        this.bees.splice(i, 1)
        continue
      }
      const target = fish.target
      if (target) target.incomingBee = Math.max(target.incomingBee, 1)
      const aim = target ? target.position.clone().add(new THREE.Vector3(0, 0.75, 0)) : fish.pos.clone().add(new THREE.Vector3(0, 0, 1))
      const delta = aim.sub(fish.pos)
      const distance = delta.length()
      if (distance > 0.001) fish.pos.addScaledVector(delta.multiplyScalar(1 / distance), Math.min(distance, CONFIG.items.beeSpeed * dt))
      if (target && distance < 1.8) {
        this.fx.pollen(target.position)
        this.hooks.sfx('beeHit', target.position)
        if (!this.absorbHit(target)) {
          target.kart.spinOut(CONFIG.items.beeSpin, 0.3)
          target.kart.impulse(new THREE.Vector3((Math.random() - 0.5) * 6, 7.5, (Math.random() - 0.5) * 6))
          target.bounce(1.6)
          this.hooks.hit(target, fish.owner, 'bee')
        }
        this.removeBee(fish)
        this.bees.splice(i, 1)
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i -= 1) {
      const s = this.shards[i]
      s.life -= dt
      if (s.life <= 0) {
        this.removeShard(s)
        this.shards.splice(i, 1)
      }
    }

    for (const r of racers) this.maybeUseAIItem(r, racers, ordered, dt)
  }

  /** Render-rate animation (spinning crates, wings, projectiles, shields, and visual slaps). */
  animate(dt: number, time: number): void {
    if (!this.enabled) return
    for (const [i, c] of this.crates.entries()) {
      if (!c.mesh.visible) continue
      c.mesh.rotation.y = time * 1.4 + c.spin
      c.mesh.rotation.x = Math.sin(time * 1.3 + c.spin) * 0.18
      c.mesh.position.y = c.pos.y + Math.sin(time * 2.2 + c.spin) * 0.22
      const s = c.mesh.scale.x
      if (s < 1) c.mesh.scale.setScalar(Math.min(1, s + dt * 4 * (1.2 - s)))
      const bodyMat = (c.mesh.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
      bodyMat.emissiveIntensity = 0.09 + Math.max(0, Math.sin(time * 4 + i)) * 0.08
    }
    for (const s of this.shards) {
      const t = s.body.translation()
      const r = s.body.rotation()
      s.mesh.position.set(t.x, t.y, t.z)
      s.mesh.quaternion.set(r.x, r.y, r.z, r.w)
      if (s.life < 0.5) s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.5))
    }
    for (const t of this.traps) {
      const p = t.body.translation()
      const r = t.body.rotation()
      t.mesh.position.set(p.x, p.y - 0.22, p.z)
      t.mesh.quaternion.set(r.x, r.y, r.z, r.w)
      const w = 1 + Math.sin(time * 5 + p.x) * 0.05
      t.mesh.scale.set(w, 1 / w, w)
      if (t.mesh.children[0]) t.mesh.children[0].rotation.y = Math.sin(time * 6 + p.z) * 0.2
    }
    for (const fish of this.bees) {
      fish.mesh.position.copy(fish.pos)
      const ahead = fish.target ? fish.target.position : fish.pos.clone().add(new THREE.Vector3(0, 0, 1))
      fish.mesh.lookAt(ahead.x, fish.pos.y, ahead.z)
      fish.mesh.rotation.x = Math.sin(time * 14) * 0.08
      fish.mesh.children[0] && (fish.mesh.children[0].rotation.z = Math.sin(time * 22) * 0.16)
      fish.trail.update(fish.pos, new THREE.Vector3(0, 1, 0), true)
      if (Math.random() < 0.5) this.fx.glow.spawn({ pos: fish.pos, vel: new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2), life: 0.35, size: 0.18, endSize: 0, color: new THREE.Color('#ffcf55'), drag: 2 })
    }
    for (let i = this.pulses.length - 1; i >= 0; i -= 1) {
      const p = this.pulses[i]
      p.life -= dt
      const t = 1 - Math.max(0, p.life) / p.duration
      p.mesh.scale.setScalar(0.1 + t * 8)
      ;(p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - t))
      if (p.life <= 0) {
        this.removePulse(p)
        this.pulses.splice(i, 1)
      }
    }
    for (let i = this.slaps.length - 1; i >= 0; i -= 1) {
      const s = this.slaps[i]
      s.life -= dt
      const t = 1 - Math.max(0, s.life) / s.duration
      s.mesh.scale.setScalar(0.3 + Math.sin(Math.min(1, t) * Math.PI) * 1.6)
      s.mesh.rotation.z = -0.8 + t * 1.6
      if (s.life <= 0) {
        this.removeSlap(s)
        this.slaps.splice(i, 1)
      }
    }
  }

  /** Use the held item; this entry point and its ordering argument are stable for the game scene. */
  use(r: Racer, ordered: Racer[]): ItemKind | null {
    if (!this.enabled) return null
    const kind = r.item
    if (!kind) return null
    r.item = null
    return this.fire(r, kind, ordered)
  }

  /** Fires an item effect from a racer. Held items and racer powers both go through here. */
  fire(r: Racer, kind: ItemKind, ordered: Racer[]): ItemKind {
    const k = r.kart
    const fwd = k.forward.clone()
    const isCat = r.character.group === 'cat'
    const idx = ordered.indexOf(r)
    const ahead = idx > 0 ? ordered[idx - 1] : null
    switch (kind) {
      case 'fish': {
        this.launchFish(r, ahead)
        this.hooks.sfx('beeLaunch', r.position)
        this.hooks.vfx?.(isCat ? 10 : 17, r, ahead)
        break
      }
      case 'bone':
        this.throwBone(r)
        this.hooks.sfx('taffyDrop', r.position)
        break
      case 'banana':
        this.dropBanana(r)
        this.hooks.sfx('taffyDrop', r.position)
        if (isCat) this.hooks.vfx?.(11, r)
        break
      case 'cheese':
        r.cheeseShieldTime = CONFIG.items.cheeseShieldSeconds
        this.fx.ring(r.position, '#ffd84d', 20, 7, 1)
        this.hooks.sfx('shieldUp', r.position)
        if (!isCat) r.magnetTime = Math.max(r.magnetTime, 4.0)
        this.hooks.vfx?.(isCat ? 6 : 15, r)
        break
      case 'bubble':
        r.shieldTime = CONFIG.items.shieldSeconds
        this.fx.ring(r.position, '#9ff4ff', 20, 7, 1)
        this.hooks.sfx('shieldUp', r.position)
        this.hooks.vfx?.(isCat ? 8 : 16, r)
        break
      case 'rocket':
        k.boost(CONFIG.items.rocketSeconds, CONFIG.items.rocketPower)
        k.cancelDrift()
        this.fx.ring(r.position.clone().addScaledVector(fwd, -1.5), '#ff663e', 18, 8, 0.5)
        this.hooks.sfx('pepper', r.position)
        this.hooks.vfx?.(isCat ? 19 : 13, r)
        break
      case 'paw':
        this.pawSlap(r, ordered)
        this.hooks.sfx('beeHit', r.position)
        this.hooks.vfx?.(isCat ? 12 : 18, r, ahead)
        break
      case 'thunder':
        k.boost(CONFIG.items.thunderSeconds, CONFIG.items.thunderPower)
        k.cancelDrift()
        this.fx.ring(r.position, '#a88bff', 34, 13, 2)
        this.fx.ring(r.position, '#fff08a', 22, 9, 1)
        this.addPulse(r.position, '#c0a5ff')
        this.hooks.sfx('pepper', r.position)
        this.hooks.vfx?.(isCat ? 21 : 14, r, ahead)
        break
    }
    return kind
  }

  /** Existing warning/AI helper; fish missiles are exposed through the original bee-named API. */
  beeFor(r: Racer): Bee | undefined {
    return this.bees.find(b => b.target === r)
  }

  obstacles(): { position: THREE.Vector3; radius: number; hazard: boolean }[] {
    const traps = this.traps.map(t => {
      const p = t.body.translation()
      return { position: new THREE.Vector3(p.x, p.y, p.z), radius: 1.3, hazard: true }
    })
    for (const b of this.bombs) {
      const p = b.body.translation()
      traps.push({ position: new THREE.Vector3(p.x, p.y, p.z), radius: 1.1, hazard: true })
    }
    return traps
  }

  private breakCrate(c: Crate, r: Racer): void {
    c.mesh.visible = false
    c.respawn = CONFIG.items.boxRespawn
    this.fx.confetti(c.pos, 22, 0.9)
    this.fx.ring(c.pos, '#ffffff', 12, 7, 0.5)
    this.hooks.sfx('crate', c.pos)
    const vel = r.kart.velocity
    for (let i = 0; i < 7; i += 1) {
      const mesh = new THREE.Mesh(this.shardGeo, this.shardMats[i % this.shardMats.length])
      mesh.position.copy(c.pos).add(new THREE.Vector3((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2))
      mesh.castShadow = true
      this.group.add(mesh)
      const body = this.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
          .setLinvel(vel.x * 0.7 + (Math.random() - 0.5) * 9, 4 + Math.random() * 6, vel.z * 0.7 + (Math.random() - 0.5) * 9)
          .setAngvel({ x: (Math.random() - 0.5) * 20, y: (Math.random() - 0.5) * 20, z: (Math.random() - 0.5) * 20 })
          .setLinearDamping(0.3),
      )
      this.physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.27, 0.27, 0.06).setRestitution(0.45).setFriction(0.6).setDensity(0.6).setCollisionGroups(groups(COLLISION.DEBRIS, COLLISION.GROUND | COLLISION.WALL)),
        body,
      )
      this.shards.push({ mesh, body, life: 1.8 + Math.random() * 0.6 })
    }
  }

  private dropBanana(r: Racer): void {
    const k = r.kart
    const fwd = k.forward
    const at = k.position.clone().addScaledVector(fwd, -2.6)
    at.y += 0.45
    const g = new THREE.Group()
    const banana = new THREE.Mesh(bananaGeo, new THREE.MeshStandardMaterial({ color: '#ffd52e', emissive: '#75500a', emissiveIntensity: 0.24, roughness: 0.35, flatShading: true }))
    banana.castShadow = true
    const endMat = new THREE.MeshStandardMaterial({ color: '#713d25', roughness: 0.8 })
    for (const x of [-1.1, 1.05]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 5), endMat)
      tip.position.set(x, 0.28, x < 0 ? -0.35 : 0.42)
      tip.rotation.z = x < 0 ? -Math.PI / 2 : Math.PI / 2
      g.add(tip)
    }
    g.add(banana)
    this.group.add(g)
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setLinvel(k.velocity.x * 0.25 - fwd.x * 2, 2.5, k.velocity.z * 0.25 - fwd.z * 2)
        .setLinearDamping(1.8)
        .setAngularDamping(4)
        .enabledRotations(false, true, false),
    )
    this.physics.world.createCollider(RAPIER.ColliderDesc.ball(0.5).setRestitution(0.2).setFriction(1).setCollisionGroups(groups(COLLISION.DEBRIS, COLLISION.GROUND | COLLISION.WALL)), body)
    this.traps.push({ mesh: g, body, owner: r, life: CONFIG.items.trapLife, armed: 0.8, wobble: 0 })
    if (this.traps.length > CONFIG.items.maxTraps) {
      const old = this.traps.shift()!
      this.removeTrap(old)
    }
  }

  private throwBone(r: Racer): void {
    const fwd = r.kart.forward
    const at = r.position.clone().addScaledVector(fwd, 1.2).add(new THREE.Vector3(0, 1.1, 0))
    const mesh = this.makeBone()
    mesh.position.copy(at)
    mesh.rotation.y = r.kart.yaw
    this.group.add(mesh)
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setLinvel(r.kart.velocity.x * 0.35 + fwd.x * 12, 6.2, r.kart.velocity.z * 0.35 + fwd.z * 12)
        .setAngvel({ x: 3, y: 8, z: 2 })
        .setLinearDamping(0.15)
        .setCcdEnabled(true),
    )
    this.physics.world.createCollider(RAPIER.ColliderDesc.ball(0.38).setRestitution(0.35).setFriction(0.5).setCollisionGroups(groups(COLLISION.DEBRIS, COLLISION.GROUND | COLLISION.WALL)), body)
    this.bombs.push({ mesh, body, owner: r, fuse: CONFIG.items.boneFuse })
  }

  private makeBone(): THREE.Group {
    const g = new THREE.Group()
    const boneMat = new THREE.MeshStandardMaterial({ color: '#fff0d1', roughness: 0.35, flatShading: true, emissive: '#8c744a', emissiveIntensity: 0.1 })
    const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.9, 4, 7), boneMat)
    shaft.rotation.x = Math.PI / 2
    g.add(shaft)
    for (const z of [-0.55, 0.55]) for (const s of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), boneMat)
      knob.position.set(s * 0.15, 0, z)
      g.add(knob)
    }
    g.scale.setScalar(0.95)
    return g
  }

  private explodeBomb(bomb: Bomb, racers: Racer[]): void {
    const bodyPos = bomb.body.translation()
    const at = new THREE.Vector3(bodyPos.x, bodyPos.y, bodyPos.z)
    this.fx.ring(at, '#fff0d1', 28, 12, 2)
    this.fx.ring(at, '#ff9b45', 22, 9, 1)
    this.fx.confetti(at, 14, 0.75, ['#fff0d1', '#ffb347', '#ffe066', '#ffffff'])
    this.hooks.sfx('taffyHit', at, 1.1)
    for (const r of racers) {
      if (r.respawnTime > 0 || r.finished || r.eliminated || r === bomb.owner) continue
      const diff = r.position.clone().sub(at)
      const distance = diff.length()
      if (distance > CONFIG.items.boneRadius) continue
      const falloff = 1 - distance / CONFIG.items.boneRadius
      if (this.absorbHit(r)) continue
      if (diff.lengthSq() < 0.01) diff.set(Math.random() - 0.5, 0, Math.random() - 0.5)
      diff.y = 0
      diff.normalize().multiplyScalar(5 + falloff * 8)
      diff.y = 4 + falloff * 5
      r.kart.spinOut(0.7 + falloff * 0.35, 0.45)
      r.kart.impulse(diff)
      r.bounce(1.3 + falloff)
      this.hooks.hit(r, bomb.owner, 'taffy')
    }
  }

  private launchFish(r: Racer, target: Racer | null): void {
    const g = new THREE.Group()
    const fish = new THREE.Mesh(fishGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.35, emissive: '#8e3d19', emissiveIntensity: 0.16 }))
    g.add(fish)
    g.scale.setScalar(1.15)
    const pos = r.position.clone().addScaledVector(r.kart.forward, 1.5).add(new THREE.Vector3(0, 1.45, 0))
    g.position.copy(pos)
    const trail = new Trail(22, 0.3, '#ffcf55', 0.75)
    this.group.add(g, trail.mesh)
    this.bees.push({ mesh: g, owner: r, target, pos, life: CONFIG.items.beeLife, trail })
  }

  private pawSlap(r: Racer, ordered: Racer[]): void {
    const fwd = r.kart.forward
    const range = CONFIG.items.pawRange
    const rivals = ordered.filter(o => o !== r && !o.finished && !o.eliminated && o.respawnTime <= 0)
    const target = rivals
      .map(o => ({ racer: o, distance: o.position.distanceTo(r.position) }))
      .filter(x => x.distance <= range && fwd.dot(x.racer.position.clone().sub(r.position).setY(0).normalize()) > -0.1)
      .sort((a, b) => a.distance - b.distance)[0]?.racer
    const at = target ? target.position.clone().add(new THREE.Vector3(0, 1, 0)) : r.position.clone().addScaledVector(fwd, 2.3).add(new THREE.Vector3(0, 1, 0))
    const paw = this.makePaw()
    paw.position.copy(at)
    paw.rotation.y = r.kart.yaw
    this.group.add(paw)
    this.slaps.push({ mesh: paw, life: 0.34, duration: 0.34 })
    this.fx.ring(at, '#ff8ab3', 16, 7, 2)
    if (!target) return
    if (this.absorbHit(target)) return
    const side = target.position.clone().sub(r.position).setY(0)
    if (side.lengthSq() < 0.01) side.copy(fwd)
    side.normalize().multiplyScalar(5)
    side.y = 6
    target.kart.spinOut(CONFIG.items.pawSpin, 0.35)
    target.kart.impulse(side)
    target.bounce(1.3)
    this.hooks.hit(target, r, 'bee')
  }

  private makePaw(): THREE.Group {
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: '#ff78a8', emissive: '#7d214f', emissiveIntensity: 0.18, roughness: 0.45, flatShading: true })
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mat)
    palm.scale.set(1.15, 0.35, 1)
    g.add(palm)
    for (const [x, z] of [[-0.48, 0.57], [-0.17, 0.75], [0.17, 0.75], [0.48, 0.57]]) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 5), mat)
      toe.position.set(x, 0, z)
      toe.scale.set(0.8, 0.36, 1.15)
      g.add(toe)
    }
    return g
  }

  private addPulse(at: THREE.Vector3, color: string): void {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.copy(at).setY(at.y + 0.25)
    this.group.add(mesh)
    this.pulses.push({ mesh, life: 0.7, duration: 0.7 })
  }

  private absorbHit(r: Racer): boolean {
    if (r.cheeseShieldTime > 0) {
      r.cheeseShieldTime = 0
      this.fx.ring(r.position, '#ffd84d', 20, 8, 2)
      this.fx.confetti(r.position, 8, 0.45, ['#ffd84d', '#fff0a8', '#ffffff'])
      this.hooks.blocked(r)
      return true
    }
    if (r.shieldTime > 0) {
      this.fx.bubblePop(r.position)
      this.hooks.blocked(r)
      return true
    }
    return false
  }

  private maybeUseAIItem(r: Racer, racers: Racer[], ordered: Racer[], dt: number): void {
    if (r.isPlayer || !r.item || r.finished || r.eliminated || r.respawnTime > 0) return
    r.aiItemDelay = Math.max(0, r.aiItemDelay - dt)
    if (r.aiItemDelay > 0) return
    const idx = ordered.indexOf(r)
    const ahead = idx > 0 ? ordered[idx - 1] : null
    const nearby = racers.filter(o => o !== r && !o.finished && o.respawnTime <= 0 && o.position.distanceTo(r.position) < CONFIG.items.pawRange)
    const behindThreat = racers.some(o => o !== r && r.progress.u - o.progress.u > 3 && r.progress.u - o.progress.u < 18)
    let use = false
    switch (r.item) {
      case 'fish': use = !!ahead && !ahead.finished && ahead.progress.u - r.progress.u < 160; break
      case 'bone': use = nearby.length > 0 || Math.random() < dt * 0.08; break
      case 'banana': use = behindThreat || Math.random() < dt * 0.05; break
      case 'cheese': use = r.incomingBee > 0 || Math.random() < dt * 0.12; break
      case 'bubble': use = r.incomingBee > 0 || Math.random() < dt * 0.12; break
      case 'rocket': use = (r.kart.grounded && r.kart.speed > 10) || Math.random() < dt * 0.05; break
      case 'paw': use = nearby.some(o => ahead === o) || Math.random() < dt * 0.06; break
      case 'thunder': use = (r.kart.grounded && r.kart.speed > 12) || Math.random() < dt * 0.04; break
    }
    if (use) this.use(r, ordered)
    else r.aiItemDelay = 0.25
  }

  private removeTrap(t: Trap): void {
    this.group.remove(t.mesh)
    this.disposeObject(t.mesh, new Set([bananaGeo]))
    if (this.physics.world.getRigidBody(t.body.handle)) this.physics.world.removeRigidBody(t.body)
  }

  private removeBee(b: Bee): void {
    this.group.remove(b.mesh, b.trail.mesh)
    this.disposeObject(b.mesh, new Set([fishGeo]))
  }

  private removeBomb(b: Bomb): void {
    this.group.remove(b.mesh)
    this.disposeObject(b.mesh)
    if (this.physics.world.getRigidBody(b.body.handle)) this.physics.world.removeRigidBody(b.body)
  }

  private removePulse(p: Pulse): void {
    this.group.remove(p.mesh)
    this.disposeObject(p.mesh)
  }

  private removeSlap(s: Slap): void {
    this.group.remove(s.mesh)
    this.disposeObject(s.mesh)
  }

  private disposeObject(root: THREE.Object3D, sharedGeometry: ReadonlySet<THREE.BufferGeometry> = new Set()): void {
    const materials = new Set<THREE.Material>()
    root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      if (!sharedGeometry.has(mesh.geometry)) mesh.geometry.dispose()
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material)
    })
    for (const material of materials) material.dispose()
  }

  private removeShard(s: Shard): void {
    this.group.remove(s.mesh)
    if (this.physics.world.getRigidBody(s.body.handle)) this.physics.world.removeRigidBody(s.body)
  }
}
