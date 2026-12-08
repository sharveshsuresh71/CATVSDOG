import * as THREE from 'three'
import { applyAnimalTrait, applyKartPerk } from './powers'
import { KartController, type KartEvent, type KartInput } from '../engine/kart'
import type { Physics } from '../engine/physics'
import { SplineDriver } from '../engine/splineAi'
import { Trail } from '../engine/trail'
import type { Character } from './characters'
import { specFor, type ItemKind } from './config'
import { makeAnimatedRider, makeChibiRider, seatRiderOnKart, type AnimatedRider, type DriverAsset } from './animated-rider'
import { TIER_COLORS, type Fx } from './fx'
import { buildKart, kartProfileById, kartScaleFor, updateKartSpecialFx, type KartCustomization, type KartView, type KartProfileId } from './kartModel'
import { createProgress, type Progress } from './rules'
import { Tracker, type Track } from './track'
import { evaluateStuntPose, type GameEmoteDef, type StuntDef } from './stunts'

/**
 * One competitor: the reusable KartController (physics/handling) plus everything the race adds on
 * top — track tracking, lap progress, held item, shield, respawn state and the animated view.
 * AI racers also own a SplineDriver; the player is driven by Input in game.ts.
 */
export class Racer {
  readonly kart: KartController
  readonly view: KartView
  readonly tracker = new Tracker()
  readonly driver?: SplineDriver
  readonly events: KartEvent[] = []
  progress: Progress
  place = 1
  item: ItemKind | null = null
  /** Seconds until this racer's active power is ready again. */
  powerCooldown = 0
  /** Seconds until this racer's equipped 30-VFX ultimate is ready again (legacy alias for shortest slot). */
  vfxCooldown = 0
  /** This racer's 5 drafted universe skills ordered [marvel, dc, movies, series, anime]. */
  vfxLoadout: string[] = []
  /** Independent cooldown seconds left for each of the 5 skill slots. */
  vfxCooldowns: number[] = [0, 0, 0, 0, 0]
  /** Short global cooldown (s) between consecutive skill casts so SFX/FX layer cleanly. */
  vfxGlobalCooldown = 0
  /** Next slot pointer used when tapping F / touch VFX quick-cycle button. */
  vfxNextIndex = 0
  /** AI: seconds until this rival considers casting one of its 5 exclusive drafted skills. */
  aiVfxDelay = 6
  /** Seconds until the next stunt can be triggered. */
  stuntCooldown = 0
  /** Currently playing 3D stunt + elapsed timer. */
  activeStunt: { def: StuntDef; age: number } | null = null
  /** Seconds until the next manual cute emote burst. */
  emoteCooldown = 0
  /** Active global emote micro-motion overlay. */
  activeEmote: { def: GameEmoteDef; age: number } | null = null
  /** Active pre-race waiting pose on the starting grid. */
  preRacing = false
  /** Seconds left on this racer's power trail, and its colour. */
  powerTrail = 0
  powerTrailColor = '#ffffff'
  /** Seconds left on the item roulette (item is revealed at 0). */
  roulette: number = 0
  rouletteItem: ItemKind | null = null
  shieldTime = 0
  cheeseShieldTime = 0
  respawnTime = 0
  /** AI: time until it considers using its item. */
  aiItemDelay = 0
  aiUseShortcut = false
  /** AI is committed to the shortcut spline. */
  shortRoute = false
  /** Seconds the AI has been (nearly) stationary while racing. */
  aiStuck = 0
  /** Racer that the bee we threw is chasing etc. — used for UI warnings. */
  incomingBee = 0
  finishPlace = 0
  nitroCharge = 100
  nitroWasActive = false
  magnetTime = 0
  eliminated = false
  goo = 0
  wrongWay = 0
  hitFlash = 0
  input: KartInput = { throttle: 0, brake: 0, steer: 0, drift: false }
  readonly trails: Trail[]
  private wheelSpin = 0
  private lean = 0
  private pitch = 0
  private squash = 0
  private squashVel = 0
  private attackPose = 0
  private hitPose = 0
  private lastRear: (THREE.Vector3 | null)[] = [null, null]
  private readonly goo3d: THREE.Mesh
  private readonly cheeseGuard: THREE.Group
  private readonly rp = new THREE.Vector3()
  private readonly tmpFwd = new THREE.Vector3()
  private readonly tmpRight = new THREE.Vector3()
  private readonly tmpWp = new THREE.Vector3()
  private readonly tmpBack = new THREE.Vector3()
  private readonly tmpPush = new THREE.Vector3()
  private readonly tmpYawEuler = new THREE.Euler()
  private readonly animatedRider?: AnimatedRider
  private readonly baseBodyY: number
  private readonly baseRiderY: number
  private celebrating = false

  constructor(
    readonly id: number,
    readonly character: Character,
    readonly isPlayer: boolean,
    physics: Physics,
    track: Track,
    slot: { pos: THREE.Vector3; yaw: number; s: number },
    skill: number,
    readonly kartId: KartProfileId = 'sports',
    customization?: KartCustomization,
    _driverAsset?: DriverAsset,
  ) {
    const profile = kartProfileById(kartId)
    const stats = profile ? {
      speed: (character.stats.speed + profile.stats.speed) / 2,
      accel: (character.stats.accel + profile.stats.accel) / 2,
      handling: (character.stats.handling + profile.stats.handling) / 2,
      weight: (character.stats.weight + profile.stats.weight) / 2,
    } : character.stats
    const spec = applyAnimalTrait(applyKartPerk(specFor(stats), profile?.id), character.id)
    // Monster-sized kits: the collision ball and ride height grow with the visible kart.
    const kartScale = kartScaleFor(profile?.id)
    spec.radius *= kartScale
    spec.rideHeight *= kartScale
    this.kart = new KartController(physics, spec, slot.pos, slot.yaw, pos => track.surface(track.locate(pos, this.tracker)))
    this.view = buildKart(character, profile, customization)
    // Every racer rides a chibi humanoid with its species' head (see chibi.ts) in place of the procedural critter.
    this.animatedRider = (_driverAsset ? makeAnimatedRider(character, _driverAsset) : undefined) ?? makeChibiRider(character)
    this.view.driver.visible = false
    // Remove the hidden fallback before measuring the seat; otherwise its tall bounds lift the real rider into the roof.
    this.view.body.remove(this.view.driver)
    seatRiderOnKart(this.animatedRider, this.view.body, profile?.id)
    this.baseBodyY = this.view.body.position.y
    this.baseRiderY = this.animatedRider?.root.position.y ?? 0
    this.progress = createProgress(slot.s, track.length)
    if (!isPlayer) {
      this.driver = new SplineDriver({ skill, lane: ((id * 0.37) % 1) * 1.2 - 0.6, bravery: 0.4 + skill * 0.6, wobble: (1 - skill) * 0.5 })
    }
    this.trails = [new Trail(22, 0.35, character.ui, 0.9), new Trail(22, 0.35, character.ui, 0.9)]
    this.goo3d = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), new THREE.MeshStandardMaterial({ color: '#7ef0c0', transparent: true, opacity: 0.85, roughness: 0.2, flatShading: true }))
    this.goo3d.scale.set(1.3, 0.45, 1.5)
    this.goo3d.position.y = 0.4
    this.goo3d.visible = false
    this.view.root.add(this.goo3d)
    this.cheeseGuard = new THREE.Group()
    const cheese = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.2, 12),
      new THREE.MeshStandardMaterial({ color: '#ffd84d', emissive: '#9b5d08', emissiveIntensity: 0.22, roughness: 0.4, flatShading: true }),
    )
    cheese.scale.set(1.12, 1, 1.12)
    this.cheeseGuard.add(cheese)
    for (const [x, z, r] of [[-0.42, -0.32, 0.15], [0.28, -0.44, 0.12], [0.46, 0.26, 0.17], [-0.22, 0.4, 0.1]] as const) {
      const hole = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshStandardMaterial({ color: '#bd7a12', roughness: 0.8 }))
      hole.position.set(x, 0.115, z)
      hole.scale.y = 0.26
      this.cheeseGuard.add(hole)
    }
    this.cheeseGuard.position.y = 0.85
    this.cheeseGuard.visible = false
    this.view.root.add(this.cheeseGuard)
    this.view.root.traverse(o => {
      if ((o as THREE.Mesh).isMesh && o !== this.view.shield) o.castShadow = true
    })
  }

  /** Replay: put the view at a recorded pose. The simulation is not running, so this only drives the view. */
  replayPose(pos: THREE.Vector3, yaw: number, speed: number, dt: number): void {
    const v = this.view
    v.root.position.set(pos.x, pos.y - this.kart.spec.rideHeight, pos.z)
    v.root.rotation.set(0, yaw, 0)
    v.root.visible = true
    this.wheelSpin += (speed * dt) / 0.36
    for (const w of v.wheels) w.rotation.x = this.wheelSpin
    v.shadow.position.set(pos.x, pos.y - this.kart.spec.rideHeight + 0.06, pos.z)
    v.shadow.rotation.z = -yaw
    if (this.animatedRider) this.animatedRider.mixer.update(dt)
    updateKartSpecialFx(v, performance.now() * 0.001, THREE.MathUtils.clamp(Math.abs(speed) / 26, 0, 1.2), false, false)
  }

  get position(): THREE.Vector3 {
    return this.kart.position
  }

  get finished(): boolean {
    return this.progress.finished
  }

  get shielded(): boolean {
    return this.shieldTime > 0 || this.cheeseShieldTime > 0
  }

  /** Update the view from the simulation (interpolated) and spawn continuous effects. */
  animate(alpha: number, dt: number, time: number, fx: Fx, near: boolean): void {
    const k = this.kart
    const v = this.view
    this.attackPose = Math.max(0, this.attackPose - dt)
    this.hitPose = Math.max(0, this.hitPose - dt)
    if (this.animatedRider) {
      const pace = this.celebrating ? 1.65 : THREE.MathUtils.clamp(Math.abs(k.speed) / 12, 0.4, 1.6)
      this.animatedRider.mixer.timeScale = pace
      this.animatedRider.mixer.update(dt)
    }
    const p = k.renderPosition(alpha, this.rp)
    v.root.position.set(p.x, p.y - k.spec.rideHeight, p.z)
    const yaw = k.renderYaw(alpha)
    v.root.rotation.set(0, yaw, 0)
    // Align to the ground normal (pitch/roll), smoothed.
    const n = k.groundNormal
    const fwd = this.tmpFwd.set(Math.sin(yaw), 0, Math.cos(yaw))
    const right = this.tmpRight.set(-fwd.z, 0, fwd.x)
    const targetPitch = k.grounded ? -Math.asin(THREE.MathUtils.clamp(n.x * fwd.x + n.z * fwd.z, -0.6, 0.6)) : THREE.MathUtils.clamp(-k.velocity.y * 0.025, -0.35, 0.3)
    this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 10, dt)
    const steer = k.drifting ? k.driftDir * 0.6 + this.input.steer * 0.4 : this.input.steer
    const leanTarget = (k.drifting ? k.driftDir * 0.16 : steer * 0.09) * THREE.MathUtils.clamp(Math.abs(k.speed) / 20, 0, 1)
    this.lean = THREE.MathUtils.damp(this.lean, leanTarget, 8, dt)
    // Spring squash for hops/landings.
    this.squashVel += (-this.squash * 220 - this.squashVel * 14) * dt
    this.squash += this.squashVel * dt
    v.body.position.y = this.baseBodyY
    v.body.rotation.set(this.pitch, k.drifting ? -k.driftDir * 0.32 : 0, this.lean)
    v.body.rotation.y += k.spinAngle
    v.body.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.5)
    let riderJump = 0
    let riderSpin = 0
    if (this.activeStunt) {
      this.activeStunt.age += dt
      const t = this.activeStunt.age / Math.max(0.2, this.activeStunt.def.duration)
      if (t >= 1) {
        this.activeStunt = null
        this.bounce(0.32)
      } else {
        const pose = evaluateStuntPose(this.activeStunt.def, t)
        v.body.position.y = this.baseBodyY + pose.dy
        v.body.rotation.x += pose.rx
        v.body.rotation.y += pose.ry
        v.body.rotation.z += pose.rz
        v.body.scale.x *= pose.scaleX
        v.body.scale.y *= pose.scaleY
        v.body.scale.z *= pose.scaleX
        riderJump = pose.riderJump
        riderSpin = pose.riderSpin
      }
    }
    let emoPitch = 0
    let emoYaw = 0
    let emoRoll = 0
    if (this.activeEmote) {
      this.activeEmote.age += dt
      const et = this.activeEmote.age / Math.max(0.4, this.activeEmote.def.duration)
      if (et >= 1) {
        this.activeEmote = null
      } else {
        const env = Math.sin(et * Math.PI)
        switch (this.activeEmote.def.motion) {
          case 'bounce': riderJump += Math.abs(Math.sin(et * Math.PI * 4)) * 0.22 * env; break
          case 'hop': riderJump += Math.abs(Math.sin(et * Math.PI * 3)) * 0.28 * env; emoPitch = -0.15 * env; break
          case 'twirl': riderSpin += et * Math.PI * 2; riderJump += 0.12 * env; break
          case 'wiggle': emoRoll = Math.sin(et * Math.PI * 8) * 0.26 * env; emoYaw = Math.sin(et * Math.PI * 4) * 0.22 * env; break
          case 'bow': emoPitch = Math.sin(et * Math.PI * 2) * 0.36 * env; break
          case 'tilt': emoRoll = Math.sin(et * Math.PI * 3) * 0.28 * env; riderJump += 0.08 * env; break
        }
      }
    }
    // Wheels.
    this.wheelSpin += (k.speed * dt) / 0.36
    for (const w of v.wheels) w.rotation.x = this.wheelSpin
    for (const f of v.frontPivots) f.rotation.y = -steer * 0.42
    // Driver: lean into turns, bob with speed, look toward the drift.
    const hitT = this.hitPose > 0 ? this.hitPose / 0.35 : 0
    const attackT = this.attackPose > 0 ? this.attackPose / 0.25 : 0
    const speedRatio = THREE.MathUtils.clamp(Math.abs(k.speed) / Math.max(1, k.spec.maxSpeed), 0, 1.35)
    const boosting = k.boostTime > 0
    if (this.animatedRider) {
      this.animatedRider.root.position.y = this.baseRiderY + riderJump
      this.animatedRider.root.rotation.set(
        attackT * 0.14 - hitT * 0.22 + (boosting ? -0.08 : 0) + emoPitch,
        -steer * 0.16 + hitT * Math.sin(time * 28) * 0.12 + riderSpin + emoYaw,
        this.lean * 0.65 + emoRoll,
      )
      this.animatedRider.updateVisual(time, dt, {
        steer,
        speedRatio,
        boosting,
        stateOverride: this.celebrating
          ? (this.finishPlace === 1 ? 'mvp' : 'victory')
          : this.preRacing
            ? 'pre-race'
            : this.hitPose > 0
              ? 'hurt'
              : undefined,
      })
    }
    v.head.rotation.set(Math.sin(time * 9) * 0.03 * Math.min(1, Math.abs(k.speed) / 10) + hitT * 0.18, -steer * 0.35 + attackT * 0.28, this.lean * 1.5)
    v.driver.rotation.z = hitT * Math.sin(time * 36) * 0.16
    v.driver.position.z = attackT * 0.08
    v.driver.position.y = Math.abs(Math.sin(time * 14)) * 0.02 * Math.min(1, Math.abs(k.speed) / 12)
    updateKartSpecialFx(v, time, speedRatio, boosting, k.drifting)
    if (v.glow) {
      const glowMaterial = v.glow.material as THREE.MeshBasicMaterial
      glowMaterial.opacity = boosting ? 0.2 + 0.06 * Math.sin(time * 22) : 0.1 + 0.04 * Math.sin(time * 4)
    }
    if (v.tail) v.tail.rotation.x = -0.3 + Math.sin(time * 6) * 0.1 - Math.min(0.6, Math.abs(k.speed) / 40)
    // Shield bubble.
    v.shield.visible = this.shieldTime > 0
    if (v.shield.visible) {
      const m = v.shield.material as THREE.ShaderMaterial
      m.uniforms.uTime.value = time
      const flicker = this.shieldTime < 1.5 ? (Math.sin(time * 30) > 0 ? 1 : 0.3) : 1
      v.shield.scale.setScalar(flicker)
    }
    this.cheeseGuard.visible = this.cheeseShieldTime > 0
    this.cheeseGuard.rotation.y = time * 1.1
    if (this.cheeseGuard.visible) {
      const pulse = 1 + Math.sin(time * 9) * 0.035
      this.cheeseGuard.scale.set(pulse, 1, pulse)
    }
    this.goo3d.visible = this.goo > 0
    if (this.goo > 0) {
      const w = 1 + Math.sin(time * 12) * 0.06
      this.goo3d.scale.set(1.3 * w, 0.45 / w, 1.5)
    }
    v.shadow.position.set(p.x, p.y - k.spec.rideHeight + 0.06 - (k.grounded ? 0 : Math.min(6, k.airTime * 6)), p.z)
    v.shadow.visible = true
    const air = k.grounded ? 1 : Math.max(0.3, 1 - k.airTime)
    ;(v.shadow.material as THREE.MeshBasicMaterial).opacity = (v.shadow.userData.baseOpacity ?? 0.32) * air
    v.shadow.rotation.z = -yaw

    if (!near) {
      for (const t of this.trails) t.update(p, right, false)
      return
    }
    // Drift sparks + skid marks.
    this.tmpYawEuler.set(0, yaw, 0)
    const worldInto = (local: THREE.Vector3, out: THREE.Vector3) => out.copy(local).applyEuler(this.tmpYawEuler).add(v.root.position)
    if (k.drifting && k.grounded) {
      this.tmpPush.copy(right).multiplyScalar(-k.driftDir)
      v.sparkPoints.forEach((sp, i) => {
        const wp = worldInto(sp, this.tmpWp)
        if (k.driftTier > 0) fx.sparks(wp, this.tmpPush, k.driftTier, 0.8, kartProfileById(this.kartId)?.accent, this.character.group)
        else if (Math.random() < 0.12) fx.dust(wp, '#cbd1d3', 1, 0.6)
        if (Math.random() < 0.04) fx.dust(wp, '#abb4b8', 1, 0.28)
        const last = this.lastRear[i]
        if (last) fx.skids.add(last, wp)
        this.lastRear[i] = wp.clone()
      })
    } else this.lastRear = [null, null]
    // A hard stop scrubs the rear tyres and leaves a short puff of tyre smoke.
    if (k.grounded && this.input.brake > 0.68 && Math.abs(k.speed) > 10 && Math.random() < 0.18) {
      const rear = v.sparkPoints[Math.random() < 0.5 ? 0 : 1]
      fx.dust(worldInto(rear, this.tmpWp), '#bfc4c9', 1, 0.45)
    }
    // Offroad dust.
    if (k.grounded && k.surface.speedMul < 0.9 && Math.abs(k.speed) > 6 && Math.random() < 0.2) {
      fx.dust(worldInto(v.sparkPoints[Math.random() < 0.5 ? 0 : 1], this.tmpWp), k.surface.speedMul < 0.52 ? '#ffd1ec' : '#fff3d6', 1, 0.8)
    }
    // Boost flames + streaks.
    const profileAccent = kartProfileById(this.kartId)?.accent
    this.tmpBack.copy(fwd).multiplyScalar(-1)
    v.exhausts.forEach((e, i) => {
      const wp = worldInto(e, this.tmpWp)
      if (boosting) {
        const speedHeat = THREE.MathUtils.clamp(Math.abs(k.speed) / Math.max(1, k.spec.maxSpeed), 0.5, 1.25)
        fx.flame(wp, this.tmpBack, k.boostPower > 1.15, speedHeat * k.boostPower, profileAccent, this.kartId)
      }
      this.trails[i].color = boosting ? (profileAccent ?? (k.boostPower > 1.15 ? '#ff7b3d' : TIER_COLORS[Math.max(1, Math.min(3, Math.round((k.boostPower - 1) / 0.06)))])) : this.character.ui
      const spWorld = worldInto(v.sparkPoints[i], this.tmpWp).setY(v.root.position.y + 0.45)
      this.trails[i].update(spWorld, right, boosting)
    })
  }

  /** Visual squash impulse (positive = squash down). */
  bounce(amount: number): void {
    this.squashVel += amount * 6
  }

  /** Short visual poses driven by the existing item and collision mechanics. */
  reactAttack(): void {
    this.attackPose = 0.25
    this.animatedRider?.triggerEmote('emote', 0.45)
  }
  reactHit(): void {
    this.hitPose = 0.35
    this.animatedRider?.triggerEmote('hurt', 0.55)
  }

  triggerEmote(duration = 1.9): void {
    this.animatedRider?.triggerEmote('emote', duration)
    this.bounce(-0.5)
  }

  celebrate(): void {
    this.celebrating = true
    this.preRacing = false
    if (this.animatedRider) {
      this.animatedRider.drive.stop()
      this.animatedRider.victory.reset().fadeIn(0.2).play()
      this.animatedRider.triggerEmote(this.finishPlace === 1 ? 'mvp' : 'victory', 999)
    }
  }
}
