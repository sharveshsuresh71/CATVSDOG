import * as THREE from 'three'
import { Sequencer, type Audio, type LoopVoice } from '../engine/audio'
import type { ChordCommand, ChordKind, Input } from '../engine/input'
import { Physics } from '../engine/physics'
import type { Renderer } from '../engine/renderer'
import type { Quality } from '../engine/save'
import { SplineDriver, type Obstacle } from '../engine/splineAi'
import { EnvironmentController } from '../environment/EnvironmentController'
import { ChaseCamera } from './camera'
import { CAT_DOG_ROSTER, characterById, type Character } from './characters'
import { CONFIG, type ItemKind } from './config'
import { AMBIENT_THEMES, Fx } from './fx'
import { animateChibi, type ChibiRacer } from './chibi'
import { Items } from './items'
import { buildKart, KART_PROFILES, updateKartSpecialFx, type KartCustomization, type KartProfileId, type KartView } from './kartModel'
import { driverFor, makeAnimatedRider, makeChibiRider, seatRiderOnKart, type AnimatedRider, type DriverModels } from './animated-rider'
import { modeUsesItems, type GameMode } from './modes'
import { DIFFICULTY_PROFILES, rivalsFor, type Difficulty } from './difficulty'
import { powerFor, type PowerVfx } from './powers'
import { RACE_SONG, RESULTS_SONG, TITLE_SONG } from './music'
import { Racer } from './racer'
import { advance, catchUp, currentLap, estimateFinish, standings } from './rules'
import { buildScenery, type Scenery } from './scenery'
import { registerSounds } from './sounds'
import { Track, WALL } from './track'
import type { TrackId } from './track-data'
import { emoteProfileFor } from './cute-pets'
import {
  DEFAULT_VFX_LOADOUT,
  EpicVfxManager,
  VFX_CATEGORIES,
  VFX_CATEGORY_META,
  draftOpponentLoadouts,
  normalizeVfxLoadout,
  skillBonusFor,
  vfxById,
  type VfxCategory,
  type VfxLoadout,
} from './epic-vfx'
import {
  EMOTE_CATALOG,
  STUNT_CATALOG,
  emoteByChord,
  emoteById,
  evaluateStuntPose,
  stuntByChord,
  stuntById,
  stuntKeyHint,
  stuntsInCategory,
  type GameEmoteDef,
  type StuntCategory,
  type StuntDef,
} from './stunts'
import { applyPoseToRemote, disposeRemoteFriendKart, spawnRemoteFriendKart, updateRemoteFriendKart, type RemoteFriendKart } from './remote-karts'
import type { CoopPose, CoopRaceEvent, CoopRoom } from '../net/coop-client'

export type Mode = 'title' | 'select' | 'playing' | 'paused' | 'ended'
export type Phase = 'intro' | 'countdown' | 'racing' | 'done'

export type HudState = {
  phase: Phase
  place: number
  total: number
  lap: number
  laps: number
  time: number
  lastLap: number
  item: ItemKind | null
  itemsEnabled: boolean
  rolling: boolean
  shield: number
  driftTier: number
  driftCharge: number
  drifting: boolean
  speed: number
  boost: boolean
  wrongWay: boolean
  beeWarning: boolean
  map: { x: number; z: number; color: string; me: boolean; friend?: boolean; place: number }[]
  finished: boolean
  countdown: number
  nitro: number
  power: { name: string; color: string; ready: number } | null
  ultimate: { id: string; name: string; icon: string; color: string; category: string; ready: number } | null
  skills: {
    slot: number
    key: string
    id: string
    name: string
    icon: string
    color: string
    category: VfxCategory
    catShort: string
    catLabel: string
    bonusTag: string
    ready: number
    cooldownLeft: number
  }[]
  stunt: {
    id: string
    num: number
    name: string
    icon: string
    color: string
    ready: number
    points: number
    combo: number
    uniqueDone: number
    autoCycle: boolean
    keyHint: string
    activeName?: string
  } | null
  emote: { id: string; icon: string; name: string; ready: number } | null
  activeChord: ChordKind | null
  teamScore?: { cats: number; dogs: number }
  coopScore?: { squad: number; rivals: number; code: string; friends: number; subMode: 'coop-team' | 'vs-friends' }
}

export type ResultRow = { place: number; character: string; time: number; bestLap: number; me: boolean; estimated: boolean; label?: string; isFriend?: boolean }
export type RaceResult = { rows: ResultRow[]; place: number; time: number; bestLap: number; character: string; mode: GameMode; trackId: TrackId; coopSummary?: { code: string; subMode: 'coop-team' | 'vs-friends'; squadScore: number; rivalScore: number; won: boolean } }

export type Hint = 'drive' | 'drift' | 'driftRelease' | 'crate' | 'item' | 'shortcut' | 'none'

export type GameHooks = {
  banner(kind: 'lap' | 'final' | 'go' | 'finish' | 'wrong', vars?: Record<string, string | number>): void
  countdown(n: number): void
  hurt(kind: 'bee' | 'taffy' | 'blocked'): void
  hint(hint: Hint): void
  placeChange(up: boolean): void
  itemReady(kind: ItemKind): void
  toast(key: string, vars?: Record<string, string | number>): void
  finished(result: RaceResult): void
  replayEnded(): void
  coopRaceEvent?(kind: CoopRaceEvent['kind'], extra?: { vfxId?: string; stuntId?: string; emoteId?: string; time?: number }): void
}

const SKILLS = [0.66, 0.58, 0.52, 0.46, 0.40]

export class Game {
  mode: Mode = 'title'
  phase: Phase = 'intro'
  reducedMotion = false
  sensitivity = 1
  readonly scene = new THREE.Scene()
  readonly cam = new ChaseCamera()
  readonly track: Track
  raceMode: GameMode = 'quick-race'
  racers: Racer[] = []
  ordered: Racer[] = []
  player?: Racer
  private physics: Physics
  private scenery: Scenery
  private environment!: EnvironmentController
  private fx: Fx
  private epicVfx: EpicVfxManager
  private equippedVfxId = ''
  private vfxLoadout: VfxLoadout = { ...DEFAULT_VFX_LOADOUT }
  private equippedStuntId = STUNT_CATALOG[0].id
  private stuntAutoCycle = true
  private stuntCycleIndex = 0
  private stuntCatIndex: Record<StuntCategory, number> = { flips: 0, rolls: 0, spins: 0, wheelies: 0, extreme: 0 }
  private stuntScore = 0
  private stuntCombo = 0
  private stuntComboTimer = 0
  private stuntUniqueDone = new Set<string>()
  private equippedEmoteId = ''
  private showroomStunt: { def: StuntDef; age: number; baseBodyY: number; baseRiderY: number } | null = null
  private showroomEmote: { def: GameEmoteDef; age: number; baseRiderY: number } | null = null
  private rivalToastCooldown = 0
  private preRaceFxTimer = 0
  private fireworkTimer = 0
  private remoteFriends = new Map<string, RemoteFriendKart>()
  private coopRoom: CoopRoom | null = null
  private localCoopClientId = ''
  private items!: Items
  private readonly music: Sequencer
  private time = 0
  private raceTime = 0
  private phaseTime = 0
  private countdownShown = 4
  private throttleSince: number | null = null
  private hitstop = 0
  private attractTarget = 0
  /** Test/demo hook: the player's kart is driven by the spline AI. */
  autopilot = false
  private playerSteer = 0
  private difficulty: Difficulty = 'easy'
  private attractSwitch = 0
  private tutorial = false
  private tutorialStep: Hint = 'none'
  private hintTimer = 0
  private wrongTimer = 0
  private resultTimer = -1
  private finishedResult?: RaceResult
  private lastPlace = 0
  private engine?: LoopVoice
  private squeal?: LoopVoice
  private wind?: LoopVoice
  private buzz?: LoopVoice
  private showroom?: { view: KartView; rider?: AnimatedRider; id: string; charId: string }
  private selectSnap = false
  private showroomReach = 3
  private showroomHeight = 1.2
  private readonly showroomAt: THREE.Vector3
  private trick = new Map<Racer, number>()
  private launched = new Set<Racer>()
  private resultsShown = false
  private playerDriver = new SplineDriver({ skill: 0.8, lane: 0, bravery: 0.6, wobble: 0 })
  private readonly driverModels?: DriverModels
  private eliminationTimer = 0
  private podium?: THREE.Group
  /** Podium characters for places 1 to 3, animated by updatePodium. */
  private podiumActors: { rider?: AnimatedRider; chibi?: ChibiRacer; place: number; charId: string }[] = []
  /** Race replay: poses recorded at 30 Hz from the start of the race, and the playback clock while it plays. */
  private replayFrames: { t: number; pos: Float32Array; yaw: Float32Array }[] = []
  private replayAccum = 0
  private replayPlay: { t: number } | null = null
  private podiumStart = 0

  constructor(private readonly renderer: Renderer, private readonly input: Input, private readonly audio: Audio, private readonly hooks: GameHooks, quality: Quality, trackId: TrackId = 'pet-city', driverModels?: DriverModels) {
    this.driverModels = driverModels
    this.physics = new Physics(-26)
    this.track = new Track(this.physics, trackId)
    this.scene.add(this.track.group)
    this.scenery = buildScenery(this.scene, this.track, renderer.shadowMapSize, renderer.gl)
    this.fx = new Fx(this.scene)
    this.epicVfx = new EpicVfxManager(this.scene)
    this.fx.setAmbientTheme(AMBIENT_THEMES[trackId])
    this.environment = new EnvironmentController(this.scene, this.track, this.scenery, this.audio, this.fx, quality)
    this.setQuality(quality)
    this.items = new Items(this.scene, this.physics, this.track, this.fx, {
      sfx: (name, at, gain) => this.sfxAt(name, at, gain),
      hit: (victim, by, kind) => this.onHit(victim, by, kind),
      blocked: victim => {
        this.sfxAt('shieldPop', victim.position)
        if (victim.isPlayer) this.hooks.hurt('blocked')
      },
      got: r => {
        if (r.isPlayer) {
          this.hooks.hint(this.tutorial && this.tutorialStep === 'crate' ? 'item' : 'none')
          if (this.tutorial && this.tutorialStep === 'crate') this.tutorialStep = 'item'
        }
      },
    })
    registerSounds(audio)
    this.music = new Sequencer(audio)
    // Showroom podium grounded neatly on the flattened lawn terrace beside the start straight.
    const smp = this.track.main.at(this.track.length - 60)
    const lawnPos = smp.pos.clone().addScaledVector(smp.right, -(WALL + 16))
    const groundY = smp.pos.y - 0.12
    this.showroomAt = lawnPos.clone().setY(groundY + 0.45)
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.3, 0.45, 32),
      new THREE.MeshPhysicalMaterial({ color: '#2b323d', roughness: 0.35, metalness: 0.55, clearcoat: 0.6 }),
    )
    podium.position.set(lawnPos.x, groundY + 0.225, lawnPos.z)
    podium.receiveShadow = true
    podium.castShadow = true
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.85, 0.12, 12, 48),
      new THREE.MeshBasicMaterial({ color: '#42f2d8', toneMapped: false }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(lawnPos.x, groundY + 0.44, lawnPos.z)
    this.scene.add(podium, ring)
    this.startAttract()
  }

  // â”€â”€â”€ lifecycle â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  private clearRemoteFriends(): void {
    for (const rk of this.remoteFriends.values()) disposeRemoteFriendKart(rk, this.scene)
    this.remoteFriends.clear()
  }

  private clearRace(): void {
    for (const r of this.racers) {
      this.scene.remove(r.view.root, r.view.shadow, ...r.trails.map(t => t.mesh))
      r.kart.dispose()
    }
    this.clearRemoteFriends()
    this.racers = []
    this.ordered = []
    this.player = undefined
    this.items.reset()
    this.fx.clear()
    this.epicVfx.clear()
    this.trick.clear()
    this.launched.clear()
  }

  dispose(): void {
    this.removeShowroom()
    this.removePodium()
    this.clearRace()
    this.epicVfx.dispose()
    this.environment?.dispose()
    this.stopLoops()
    this.music.stop()
    this.physics.dispose()
    this.scene.clear()
  }

  setEquippedVfx(vfxId: string): void {
    this.equippedVfxId = vfxId
    if (vfxId) {
      const def = vfxById(vfxId)
      this.vfxLoadout = { ...this.vfxLoadout, [def.category]: def.id }
    }
  }

  setVfxLoadout(loadout: Partial<Record<string, string>> | null | undefined, legacySingleVfxId?: string): void {
    this.vfxLoadout = normalizeVfxLoadout(loadout, legacySingleVfxId ?? this.equippedVfxId)
  }

  getVfxLoadout(): VfxLoadout {
    return { ...this.vfxLoadout }
  }

  /** Summary of each AI rival's exclusive 5-skill draft (strictly excluding player's 5 picks). */
  getOpponentDraftSummary(): { charId: string; name: string; skills: string[] }[] {
    return this.racers
      .filter(r => !r.isPlayer && r.vfxLoadout.length === 5)
      .map(r => ({ charId: r.character.id, name: r.character.id, skills: [...r.vfxLoadout] }))
  }

  activeVfxIdFor(characterId: string): string {
    if (this.equippedVfxId) return vfxById(this.equippedVfxId).id
    const defaultCat = vfxById(emoteProfileFor(characterId).defaultVfxId).category
    return this.vfxLoadout[defaultCat] ?? emoteProfileFor(characterId).defaultVfxId
  }

  setStuntPrefs(stuntId?: string, autoCycle?: boolean): void {
    if (stuntId) {
      const def = stuntById(stuntId)
      this.equippedStuntId = def.id
      const idx = STUNT_CATALOG.findIndex(s => s.id === def.id)
      if (idx >= 0) this.stuntCycleIndex = idx
    }
    if (typeof autoCycle === 'boolean') this.stuntAutoCycle = autoCycle
  }

  setEquippedEmote(emoteId?: string): void {
    this.equippedEmoteId = emoteId ? emoteById(emoteId).id : ''
  }

  /** Live 3D showroom preview of any of the 10 adorable global emotes (or the pet's default emote). */
  previewShowroomEmote(emoteId?: string): void {
    if (!this.showroom) return
    const targetId = emoteId ?? this.equippedEmoteId
    this.showroom.rider?.triggerEmote('emote', 2.2)
    if (targetId) {
      const def = emoteById(targetId)
      const baseRiderY = this.showroomEmote?.baseRiderY ?? this.showroom.rider?.root.position.y ?? 0
      this.showroomEmote = { def, age: 0, baseRiderY }
      this.epicVfx.spawnCuteBurst(
        this.showroomAt.clone().add(new THREE.Vector3(0, 1.38, 0)),
        def.shape,
        def.colors,
        22,
        1.18,
      )
      this.audio.play('hop', { rate: def.pitch })
      return
    }
    const prof = emoteProfileFor(this.showroom.charId)
    this.epicVfx.spawnCuteBurst(
      this.showroomAt.clone().add(new THREE.Vector3(0, 1.35, 0)),
      prof.shape,
      prof.preRaceColors,
      20,
      1.15,
    )
    this.audio.play('hop', { rate: 1.35 })
  }

  /** Live 3D showroom preview of ANY of the 30 default stunts right on the turntable kart! */
  previewShowroomStunt(stuntId: string): void {
    if (!this.showroom) return
    const def = stuntById(stuntId)
    const baseBodyY = this.showroomStunt?.baseBodyY ?? this.showroom.view.body.position.y
    const baseRiderY = this.showroomStunt?.baseRiderY ?? this.showroomEmote?.baseRiderY ?? this.showroom.rider?.root.position.y ?? 0
    this.showroomStunt = { def, age: 0, baseBodyY, baseRiderY }
    this.showroom.rider?.triggerEmote('boost', def.duration + 0.35)
    this.fx.ring(this.showroomAt.clone().add(new THREE.Vector3(0, 0.25, 0)), def.color, 9, 8, 0.7)
    this.epicVfx.spawnCuteBurst(
      this.showroomAt.clone().add(new THREE.Vector3(0, 1.1, 0)),
      def.particle,
      [def.color, '#ffffff', '#ffd84d'],
      14,
      0.95,
    )
    this.audio.play('hop', { rate: 1.35 })
  }

  /** Live 3D showroom preview of ANY of the 30 cinematic VFX right around the selected pet! */
  previewShowroomVfx(vfxId: string): void {
    if (!this.showroom) return
    this.showroom.rider?.triggerEmote('boost', 1.4)
    const yaw = this.showroom.view.root.rotation.y
    this.epicVfx.trigger(
      vfxId,
      this.showroomAt.clone().add(new THREE.Vector3(0, 0.2, 0)),
      yaw,
      () => (this.showroom ? { pos: this.showroomAt.clone().add(new THREE.Vector3(0, 0.2, 0)), yaw: this.showroom.view.root.rotation.y } : null),
      0.85,
    )
    this.audio.play('boost', { rate: 1.15 })
  }

  /** Configure remote Co-op friends for the active race room. */
  setCoopSession(room: CoopRoom | null, localClientId: string): void {
    this.coopRoom = room
    this.localCoopClientId = localClientId
    if (!room) {
      this.clearRemoteFriends()
      return
    }
    const isTeammate = room.subMode === 'coop-team'
    const keepIds = new Set<string>()
    for (const p of room.players) {
      if (p.clientId === localClientId) continue
      keepIds.add(p.clientId)
      const existing = this.remoteFriends.get(p.clientId)
      if (existing) {
        existing.connected = p.connected
        existing.finished = p.finished
        existing.finishTime = p.finishTime
      } else if (this.mode === 'playing') {
        const slot = this.track.gridSlot(Math.min(7, p.slot))
        const rk = spawnRemoteFriendKart(p, slot, isTeammate)
        this.scene.add(rk.view.root, rk.view.shadow)
        this.remoteFriends.set(p.clientId, rk)
      }
    }
    for (const [id, rk] of this.remoteFriends.entries()) {
      if (!keepIds.has(id)) {
        disposeRemoteFriendKart(rk, this.scene)
        this.remoteFriends.delete(id)
      }
    }
  }

  applyRemotePose(pose: CoopPose): void {
    const rk = this.remoteFriends.get(pose.clientId)
    if (!rk) return
    rk.connected = true
    applyPoseToRemote(rk, pose)
  }

  applyRemoteEvent(event: CoopRaceEvent): void {
    const rk = this.remoteFriends.get(event.clientId)
    if (!rk) return
    const prof = emoteProfileFor(rk.characterId)
    if (event.kind === 'emote') {
      const def = event.emoteId ? emoteById(event.emoteId) : null
      rk.rider.triggerEmote('emote', def?.duration ?? 2.0)
      this.epicVfx.spawnCuteBurst(
        rk.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
        def ? def.shape : prof.shape,
        def ? def.colors : prof.preRaceColors,
        18,
        1.05,
        () => ({ pos: rk.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), yaw: rk.yaw }),
      )
    } else if (event.kind === 'stunt') {
      const st = stuntById(event.stuntId)
      rk.rider.triggerEmote('boost', st.duration + 0.3)
      this.fx.ring(rk.pos, st.color, 9, 8, 0.7)
      this.epicVfx.spawnCuteBurst(
        rk.pos.clone().add(new THREE.Vector3(0, 1.1, 0)),
        st.particle,
        [st.color, '#ffffff', '#ffd84d'],
        12,
        0.9,
      )
    } else if (event.kind === 'vfx' || event.kind === 'power') {
      const id = event.vfxId ?? prof.defaultVfxId
      rk.rider.triggerEmote('boost', 1.2)
      this.epicVfx.trigger(id, rk.pos.clone(), rk.yaw, () => ({ pos: rk.pos.clone(), yaw: rk.yaw }))
    } else if (event.kind === 'finish') {
      rk.finished = true
      rk.finishTime = event.time ?? this.raceTime
      rk.rider.triggerEmote('victory', 999)
      this.epicVfx.spawnCuteBurst(rk.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), prof.shape, prof.victoryColors, 24, 1.25)
      this.hooks.toast('toast.coopFinish', { name: event.name })
    }
  }

  /** Local player snapshot used by 20 Hz WebSocket Co-op synchronization. */
  playerPoseSnapshot(): Omit<CoopPose, 'clientId' | 't'> | null {
    const p = this.player
    if (!p || this.mode !== 'playing') return null
    return {
      x: p.position.x,
      y: p.position.y,
      z: p.position.z,
      yaw: p.kart.yaw,
      speed: p.kart.speed,
      steer: p.input.steer,
      driftTier: p.kart.driftTier,
      boost: p.kart.boostTime > 0,
      lap: currentLap(p.progress),
      progressU: p.progress.u,
      place: p.finished ? p.finishPlace : p.place,
    }
  }

  /** Fires the racer's unique pet superpower (Q) plus a paired cinematic 3D VFX! */
  private usePower(r: Racer): boolean {
    const power = powerFor(r.character.id)
    if (!power || !modeUsesItems(this.raceMode) || r.powerCooldown > 0 || r.eliminated || r.finished || r.respawnTime > 0) return false
    r.powerCooldown = power.cooldown
    r.powerTrail = 1.6
    r.powerTrailColor = power.color
    const e = power.effect
    if (e.boost) r.kart.boost(e.boost[0], e.boost[1])
    if (e.shield) r.shieldTime = Math.max(r.shieldTime, e.shield)
    if (e.cheese) r.cheeseShieldTime = Math.max(r.cheeseShieldTime, e.cheese)
    if (e.cancelDrift) r.kart.cancelDrift()
    if (e.fire) this.items.fire(r, e.fire, this.ordered)
    this.powerVfx(r, power.vfx, power.color)
    const prof = emoteProfileFor(r.character.id)
    this.epicVfx.trigger(prof.defaultVfxId, r.position.clone(), r.kart.yaw, () => ({ pos: r.position.clone(), yaw: r.kart.yaw }), 0.78)
    r.triggerEmote(0.9)
    this.audio.play(`power_${power.vfx}`)
    if (r.isPlayer) {
      this.cam.punch(0.55)
      this.hooks.coopRaceEvent?.('power', { vfxId: prof.defaultVfxId })
    }
    return true
  }

  /** Fires a specific slot (0..4) from the player's 5 picked universe skills (keys 1–5 / HUD bar). */
  triggerPlayerSkill(slotIndex: number): boolean {
    const p = this.player
    if (!p || this.mode !== 'playing' || (this.phase !== 'racing' && this.raceMode !== 'practice')) return false
    return this.useSkillSlot(p, slotIndex)
  }

  /** Fires the next ready skill from the player's 5-skill deck (F key / gamepad / touch VFX button). */
  triggerPlayerUltimate(): boolean {
    const p = this.player
    if (!p || this.mode !== 'playing' || (this.phase !== 'racing' && this.raceMode !== 'practice')) return false
    const total = p.vfxLoadout.length || VFX_CATEGORIES.length
    for (let offset = 0; offset < total; offset += 1) {
      const idx = (p.vfxNextIndex + offset) % total
      if ((p.vfxCooldowns[idx] ?? 0) <= 0) {
        const fired = this.useSkillSlot(p, idx)
        if (fired) p.vfxNextIndex = (idx + 1) % total
        return fired
      }
    }
    return false
  }

  private skillCooldownDuration(vfxId: string): number {
    // Independent cooldown per slot (~12–15s) so cycling all 5 skills feels lively and strategic.
    return vfxById(vfxId).cooldown + 4
  }

  private isFriendly(a: Racer, b: Racer): boolean {
    if (a === b) return true
    if (this.raceMode === 'cat-vs-dog' && a.character.group === b.character.group) return true
    return false
  }

  private useSkillSlot(r: Racer, slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= VFX_CATEGORIES.length) return false
    if (r.eliminated || r.respawnTime > 0 || r.vfxGlobalCooldown > 0) return false
    if ((r.vfxCooldowns[slotIndex] ?? 0) > 0) return false
    const vfxId = r.vfxLoadout[slotIndex] ?? this.vfxLoadout[VFX_CATEGORIES[slotIndex]]
    const def = vfxById(vfxId)
    const bonus = skillBonusFor(def)
    const cd = this.skillCooldownDuration(def.id)
    r.vfxCooldowns[slotIndex] = cd
    r.vfxGlobalCooldown = 0.75
    r.vfxCooldown = Math.min(...r.vfxCooldowns)
    r.powerTrail = 1.55
    r.powerTrailColor = def.color

    if (this.phase === 'racing') {
      const boostMul = (def.boostMul ?? 1.24) + (bonus.extraBoostMul ?? 0)
      const boostSec = def.boostSec ?? 1.15
      r.kart.boost(boostSec, boostMul)
      if (bonus.shieldSec) {
        r.shieldTime = Math.max(r.shieldTime, bonus.shieldSec)
      }
      if (bonus.nitroGain) {
        r.nitroCharge = Math.min(100, r.nitroCharge + bonus.nitroGain)
      }
      if (bonus.shockRadius) {
        const radSq = bonus.shockRadius * bonus.shockRadius
        this.fx.ring(r.position, def.color, bonus.shockRadius * 2.1, 12, 0.85)
        for (const other of this.racers) {
          if (this.isFriendly(r, other) || other.eliminated || other.finished || other.respawnTime > 0) continue
          if (other.position.distanceToSquared(r.position) <= radSq) {
            if (other.shielded) {
              this.sfxAt('shieldPop', other.position)
              if (other.isPlayer) this.hooks.hurt('blocked')
            } else {
              other.kart.spinOut(0.42, 0.76)
              other.reactHit()
            }
          }
        }
      }
    }

    this.epicVfx.trigger(def.id, r.position.clone(), r.kart.yaw, () => ({ pos: r.position.clone(), yaw: r.kart.yaw }), r.isPlayer ? 1.05 : 0.92)
    r.triggerEmote(1.05)
    if (r.isPlayer) {
      this.audio.play('boost', { rate: 1.18 + slotIndex * 0.04 })
      this.cam.punch(bonus.kind === 'warp' ? 0.92 : 0.72)
      this.cam.addTrauma(bonus.kind === 'blast' ? 0.34 : 0.22)
      this.hooks.toast('toast.vfx', { icon: def.icon, name: `${def.name} · ${bonus.tag}` })
      this.hooks.coopRaceEvent?.('vfx', { vfxId: def.id })
    } else if (this.player && r.position.distanceToSquared(this.player.position) < 48 * 48) {
      this.sfxAt('boost', r.position, 0.52)
      if (this.rivalToastCooldown <= 0) {
        this.rivalToastCooldown = 5.5
        this.hooks.toast('toast.rivalVfx', {
          name: r.character.id.toUpperCase(),
          icon: def.icon,
          skill: def.name,
        })
      }
    }
    return true
  }

  /** Executes any of the 30 default 3D stunts (T/V/Z, ramp trick, or clicking the Stunt Column). */
  triggerPlayerStunt(stuntId?: string): boolean {
    const p = this.player
    if (!p || this.mode !== 'playing' || (this.phase !== 'racing' && this.raceMode !== 'practice')) return false
    if (p.eliminated || p.respawnTime > 0 || p.stuntCooldown > 0) return false
    let def: StuntDef
    if (stuntId) {
      def = stuntById(stuntId)
      this.equippedStuntId = def.id
      const idx = STUNT_CATALOG.findIndex(s => s.id === def.id)
      if (idx >= 0) this.stuntCycleIndex = (idx + 1) % STUNT_CATALOG.length
    } else if (this.stuntAutoCycle) {
      def = STUNT_CATALOG[this.stuntCycleIndex % STUNT_CATALOG.length]
      this.equippedStuntId = def.id
      this.stuntCycleIndex = (this.stuntCycleIndex + 1) % STUNT_CATALOG.length
    } else {
      def = stuntById(this.equippedStuntId)
    }
    return this.performStunt(p, def)
  }

  private performStunt(r: Racer, def: StuntDef, rampBonus = false): boolean {
    if (r.eliminated || r.respawnTime > 0) return false
    r.activeStunt = { def, age: 0 }
    r.stuntCooldown = Math.max(1.15, def.duration + 0.55)
    r.powerTrail = Math.max(r.powerTrail, def.duration + 0.25)
    r.powerTrailColor = def.color
    r.bounce(-0.55)
    r.triggerEmote(def.duration + 0.25)
    if (this.phase === 'racing') {
      const mul = rampBonus ? def.boostMul + 0.08 : def.boostMul
      const sec = rampBonus ? def.boostSec + 0.22 : def.boostSec
      r.kart.boost(sec, mul)
      r.nitroCharge = Math.min(100, r.nitroCharge + def.nitroGain + (rampBonus ? 8 : 0))
    }
    this.fx.ring(r.position, def.color, rampBonus ? 14 : 10, 9, 0.72)
    this.epicVfx.spawnCuteBurst(
      r.position.clone().add(new THREE.Vector3(0, 1.15, 0)),
      def.particle,
      [def.color, '#ffffff', '#ffd84d'],
      rampBonus ? 16 : 11,
      0.92,
      () => ({ pos: r.position.clone().add(new THREE.Vector3(0, 0.9, 0)), yaw: r.kart.yaw }),
    )
    if (r.isPlayer) {
      this.stuntCombo = this.stuntComboTimer > 0 ? this.stuntCombo + 1 : 1
      this.stuntComboTimer = 6.0
      const earned = Math.round(def.points * (rampBonus ? 1.5 : 1) * (1 + Math.min(4, this.stuntCombo - 1) * 0.25))
      this.stuntScore += earned
      this.stuntUniqueDone.add(def.id)
      this.audio.play('hop', { rate: 1.32 + Math.min(0.45, this.stuntCombo * 0.06) })
      this.cam.punch(rampBonus ? 0.55 : 0.36)
      const comboText = this.stuntCombo > 1 ? ` ×${this.stuntCombo}` : ''
      this.hooks.toast('toast.stunt', {
        icon: def.icon,
        num: def.num,
        name: def.name,
        key: stuntKeyHint(def),
        pts: `+${earned}${comboText}`,
      })
      this.hooks.coopRaceEvent?.('stunt', { stuntId: def.id })
    }
    return true
  }

  /** Executes a modifier chord (T/Y/U/B/V + 1..6 for 30 stunts, X + 1..9/0 for 10 emotes, or quick-tap). */
  private handleChordCommand(cmd: ChordCommand, mode: 'race' | 'grid' | 'showroom'): void {
    if (cmd.chord === 'emotes') {
      const target = cmd.slot >= 0 ? emoteByChord(cmd.slot)?.id : undefined
      if (mode === 'showroom') {
        if (target) this.equippedEmoteId = target
        this.previewShowroomEmote(target)
      } else {
        this.triggerPlayerEmote(target)
      }
      return
    }
    if (mode === 'grid') return
    const cat: StuntCategory = cmd.chord
    let def: StuntDef | null = null
    if (cmd.slot >= 0) {
      def = stuntByChord(cat, cmd.slot)
    } else {
      const list = stuntsInCategory(cat)
      if (list.length > 0) {
        const idx = this.stuntCatIndex[cat] % list.length
        def = list[idx]
        this.stuntCatIndex[cat] = (idx + 1) % list.length
      }
    }
    if (!def) return
    if (mode === 'showroom') {
      this.equippedStuntId = def.id
      this.previewShowroomStunt(def.id)
    } else {
      this.triggerPlayerStunt(def.id)
    }
  }

  /** Triggers any of the 10 selectable adorable emotes (X / G key / Emote Column / HUD button). */
  triggerPlayerEmote(emoteId?: string): boolean {
    const p = this.player
    if (!p || this.mode !== 'playing') return false
    if (!emoteId && p.emoteCooldown > 0) return false
    if (emoteId && p.emoteCooldown > 1.2) return false
    const targetId = emoteId || this.equippedEmoteId
    if (emoteId) this.equippedEmoteId = emoteById(emoteId).id
    p.emoteCooldown = 1.8
    if (targetId) {
      const def = emoteById(targetId)
      p.activeEmote = { def, age: 0 }
      p.triggerEmote(def.duration)
      this.epicVfx.spawnCuteBurst(
        p.position.clone().add(new THREE.Vector3(0, 1.38, 0)),
        def.shape,
        def.colors,
        20,
        1.08,
        () => ({ pos: p.position.clone().add(new THREE.Vector3(0, 0.88, 0)), yaw: p.kart.yaw }),
      )
      this.audio.play('hop', { rate: def.pitch })
      this.hooks.toast('toast.emote', { text: `${def.icon} ${def.line}` })
      this.hooks.coopRaceEvent?.('emote', { emoteId: def.id })
      return true
    }
    const prof = emoteProfileFor(p.character.id)
    const fallback = EMOTE_CATALOG[0]
    p.activeEmote = { def: fallback, age: 0 }
    p.triggerEmote(2.0)
    this.epicVfx.spawnCuteBurst(
      p.position.clone().add(new THREE.Vector3(0, 1.35, 0)),
      prof.shape,
      prof.preRaceColors,
      18,
      1.05,
      () => ({ pos: p.position.clone().add(new THREE.Vector3(0, 0.85, 0)), yaw: p.kart.yaw }),
    )
    this.audio.play('hop', { rate: 1.45 })
    this.hooks.toast('toast.emote', { text: `${prof.greeting}` })
    this.hooks.coopRaceEvent?.('emote')
    return true
  }

  /** Allows clicking the HUD power slot directly. */
  triggerPlayerPower(): boolean {
    if (!this.player || this.mode !== 'playing' || this.phase !== 'racing') return false
    return this.usePower(this.player)
  }

  /** Each power has its own visual: burst, frost, smoke, gold sparkle, slam, sled spray, zoom flames or bounce. */
  private powerVfx(r: Racer, vfx: PowerVfx, color: string): void {
    const at = r.position
    const back = r.kart.forward.clone().multiplyScalar(-1)
    switch (vfx) {
      case 'burst': this.fx.ring(at, color, 26, 10, 1); this.fx.dust(at, color, 18, 2.4); break
      case 'frost': this.fx.ring(at, color, 22, 7, 1); this.fx.pollen(at); this.fx.bubblePop(at); break
      case 'smoke': this.fx.dust(at, '#4b4a5e', 28, 2.8); this.fx.ring(at, color, 14, 6, 0.6); break
      case 'gold': this.fx.confetti(at.clone().setY(at.y + 1), 18, 0.7, ['#ffd84d', '#fff3b0', '#ffffff']); break
      case 'sparkle': this.fx.confetti(at.clone().setY(at.y + 1), 14, 0.5, [color, '#ffffff']); this.fx.ring(at, color, 16, 6, 1); break
      case 'slam': this.fx.landing(at, 1.4); this.fx.ring(at, color, 20, 9, 0.4); break
      case 'sled': this.fx.sparks(at, back, 3, 1.5); this.fx.dust(at, '#e7f4ff', 14, 2); break
      case 'zoom': this.fx.flame(at, back, true); this.fx.ring(at, color, 16, 9, 0.6); break
      case 'bounce': this.fx.pollen(at); this.fx.ring(at, color, 16, 6, 0.8); break
    }
  }

  private powerHud(p: Racer): { name: string; color: string; ready: number } | null {
    const power = powerFor(p.character.id)
    if (!power) return null
    const ready = p.powerCooldown <= 0 ? 1 : 1 - p.powerCooldown / power.cooldown
    return { name: power.name, color: power.color, ready }
  }

  private skillsHud(p: Racer): HudState['skills'] {
    return VFX_CATEGORIES.map((cat, slot) => {
      const id = p.vfxLoadout[slot] ?? this.vfxLoadout[cat]
      const def = vfxById(id)
      const meta = VFX_CATEGORY_META[cat]
      const bonus = skillBonusFor(def)
      const maxCd = this.skillCooldownDuration(def.id)
      const left = Math.max(0, p.vfxCooldowns[slot] ?? 0)
      const ready = left <= 0 ? 1 : Math.max(0, Math.min(1, 1 - left / maxCd))
      return {
        slot,
        key: String(slot + 1),
        id: def.id,
        name: def.name,
        icon: def.icon,
        color: def.color,
        category: cat,
        catShort: meta.short,
        catLabel: meta.label,
        bonusTag: bonus.tag,
        ready,
        cooldownLeft: left,
      }
    })
  }

  private ultimateHud(p: Racer): HudState['ultimate'] {
    const slots = this.skillsHud(p)
    const nextReady = slots.find((_, i) => slots[(p.vfxNextIndex + i) % slots.length].ready >= 1)
    const target = nextReady
      ? slots[(p.vfxNextIndex + slots.indexOf(nextReady)) % slots.length]
      : slots.reduce((best, s) => (s.ready > best.ready ? s : best), slots[0])
    return {
      id: target.id,
      name: target.name,
      icon: target.icon,
      color: target.color,
      category: target.catLabel,
      ready: target.ready,
    }
  }

  private spawn(playerChar: Character | null, kartId: KartProfileId = 'sports', customization?: KartCustomization): void {
    this.clearRace()
    this.items.setEnabled(modeUsesItems(this.raceMode))
    // The chosen difficulty sets the opponent pool and its pecking order.
    let others = rivalsFor(this.difficulty, playerChar)
    if (playerChar && this.raceMode === 'cat-vs-dog') {
      const teammates = others.filter(c => c.group === playerChar.group)
      const rivals = others.filter(c => c.group !== playerChar.group)
      others = [...teammates.slice(0, 3), ...rivals.slice(0, 4)]
    }
    // Player starts 4th on the grid; AI skill decreases toward the back.
    const joyride = this.raceMode === 'practice'
    const isCoopVsOnly = this.raceMode === 'coop' && this.coopRoom?.subMode === 'vs-friends' && (this.coopRoom?.players.length ?? 0) >= 2
    const remoteSlots = new Set<number>()
    let localSlot = joyride ? 0 : 3
    if (this.raceMode === 'coop' && this.coopRoom) {
      const me = this.coopRoom.players.find(p => p.clientId === this.localCoopClientId)
      localSlot = Math.min(7, me?.slot ?? 0)
      for (const p of this.coopRoom.players) {
        if (p.clientId !== this.localCoopClientId) remoteSlots.add(Math.min(7, p.slot))
      }
    }
    const playerSlot = localSlot
    const racerCount = joyride ? 1 : isCoopVsOnly ? 1 : CONFIG.race.racers
    let k = 0
    for (let i = 0; i < racerCount; i += 1) {
      if (!isCoopVsOnly && remoteSlots.has(i)) continue
      const ch = playerChar && (isCoopVsOnly || i === playerSlot) ? playerChar : (others[k++ % others.length] ?? CAT_DOG_ROSTER[i % CAT_DOG_ROSTER.length])
      const isPlayer = !!playerChar && (isCoopVsOnly || i === playerSlot)
      const aiIndex = isPlayer ? 0 : Math.min(SKILLS.length - 1, i > playerSlot ? i - 1 : i)
      const skillScale = DIFFICULTY_PROFILES[this.difficulty].skillScale
      const aiKart = KART_PROFILES[(i + 1) % KART_PROFILES.length].id
      const profile = isPlayer ? kartId : aiKart
      const paint = isPlayer ? customization : undefined
      const asset = driverFor(this.driverModels, ch)
      const slotIndex = isCoopVsOnly ? playerSlot : i
      const r = new Racer(this.racers.length, ch, isPlayer, this.physics, this.track, this.track.gridSlot(slotIndex), Math.min(0.99, SKILLS[aiIndex] * skillScale), profile, paint, asset)
      this.scene.add(r.view.root, r.view.shadow, ...r.trails.map(t => t.mesh))
      if (isPlayer) {
        this.player = r
        // Each pet brings one signature sabotage move into the race. Crates then grant normal items.
        const petPower: Record<string, ItemKind> = { tiger: 'paw', snowball: 'thunder', shadow: 'fish', orangecat: 'bone', ninjacat: 'banana', goldenretriever: 'fish', bulldog: 'paw', husky: 'thunder', corgi: 'banana', dalmatian: 'bone' }
        r.item = petPower[ch.id] ?? 'paw'
      }
      r.aiUseShortcut = Math.random() < CONFIG.ai.shortcutChance[Math.min(4, aiIndex)]
      this.racers.push(r)
    }
    // Exclusive 5-skill draft: player keeps their 5 picked universe skills (1 each from Marvel, DC,
    // Movies, Series, Anime); every AI opponent drafts 5 OTHER skills strictly excluding player picks!
    const playerDeck = VFX_CATEGORIES.map(cat => this.vfxLoadout[cat])
    const aiRacers = this.racers.filter(r => !r.isPlayer)
    const opponentDecks = draftOpponentLoadouts(this.vfxLoadout, aiRacers.length)
    let aiDeckIdx = 0
    for (const r of this.racers) {
      r.vfxCooldowns = [0, 0, 0, 0, 0]
      r.vfxCooldown = 0
      r.vfxGlobalCooldown = 0
      r.vfxNextIndex = 0
      if (r.isPlayer) {
        r.vfxLoadout = [...playerDeck]
      } else {
        const opp = opponentDecks[aiDeckIdx++]
        r.vfxLoadout = VFX_CATEGORIES.map(cat => opp[cat])
        r.aiVfxDelay = 4.5 + (aiDeckIdx * 1.4) + Math.random() * 3.5
      }
    }
    this.rivalToastCooldown = 2.0
    this.stuntScore = 0
    this.stuntCombo = 0
    this.stuntComboTimer = 0
    this.stuntUniqueDone.clear()
    // Spawn interpolated 3D karts for all remote friends currently in the Co-op room.
    if (this.raceMode === 'coop' && this.coopRoom) {
      const isTeammate = this.coopRoom.subMode === 'coop-team'
      for (const p of this.coopRoom.players) {
        if (p.clientId === this.localCoopClientId) continue
        const rk = spawnRemoteFriendKart(p, this.track.gridSlot(Math.min(7, p.slot)), isTeammate)
        this.scene.add(rk.view.root, rk.view.shadow)
        this.remoteFriends.set(p.clientId, rk)
      }
    }
    this.ordered = [...this.racers]
    this.updateStandings()
  }

  /** Title background: an AI-only race with a roaming camera. */
  startAttract(): void {
    this.mode = 'title'
    this.raceMode = 'quick-race'
    this.spawn(null)
    this.phase = 'racing'
    this.raceTime = 0
    for (const r of this.racers) r.kart.boost(0.5 + Math.random())
    this.cam.mode = 'orbit'
    this.cam.setOrbitAngle(Math.PI + 0.46)
    this.cam.snap()
    this.removeShowroom()
    this.removePodium()
    this.stopLoops()
    if (this.audio.running) this.music.start(TITLE_SONG)
  }

  playTitleMusic(): void {
    this.music.start(TITLE_SONG)
  }

  /** Character select: kart turntable on the podium. */
  showSelect(id: string, kartId: KartProfileId = 'sports', customization?: KartCustomization): void {
    this.mode = 'select'
    this.selectSnap = true
    const key = `${id}:${kartId}:${customization?.paint ?? ''}:${customization?.accent ?? ''}`
    if (this.showroom?.id === key) return
    this.removeShowroom()
    const character = characterById(id)
    const view = buildKart(character, kartId, customization)
    const asset = driverFor(this.driverModels, character)
    const rider = (asset ? makeAnimatedRider(character, asset) : undefined) ?? makeChibiRider(character)
    view.driver.visible = false
    // Keep the showroom seat bounds based on the vehicle body, not the hidden fallback driver.
    view.body.remove(view.driver)
    seatRiderOnKart(rider, view.body, kartId)
    view.root.position.copy(this.showroomAt)
    view.root.traverse(o => ((o as THREE.Mesh).castShadow = true))
    view.root.updateMatrixWorld(true)
    // The sedan and the monster truck differ in size a lot; frame the camera from the body bounds.
    const box = new THREE.Box3().setFromObject(view.body)
    const size = box.getSize(new THREE.Vector3())
    this.showroomReach = Math.max(size.x, size.z)
    this.showroomHeight = size.y
    this.scene.add(view.root)
    this.showroom = { view, rider, id: key, charId: character.id }
    const prof = emoteProfileFor(character.id)
    rider.triggerEmote('emote', 1.8)
    this.epicVfx.spawnCuteBurst(
      this.showroomAt.clone().add(new THREE.Vector3(0, 1.35, 0)),
      prof.shape,
      prof.preRaceColors,
      16,
      1.05,
    )
    this.fx.confetti(this.showroomAt.clone().setY(this.showroomAt.y + 2.6), 10, 0.6)
  }

  private removeShowroom(): void {
    this.showroomStunt = null
    this.showroomEmote = null
    if (!this.showroom) return
    this.scene.remove(this.showroom.view.root)
    this.showroom = undefined
  }

  private removePodium(): void {
    this.podiumActors = []
    if (!this.podium) return
    this.scene.remove(this.podium)
    this.podium = undefined
  }

  startRace(characterId: string, tutorial: boolean, kartId: KartProfileId = 'sports', raceMode: GameMode = 'quick-race', customization?: KartCustomization, difficulty: Difficulty = 'easy'): void {
    this.removeShowroom()
    this.removePodium()
    this.raceMode = raceMode
    this.difficulty = difficulty
    this.spawn(characterById(characterId), kartId, customization)
    this.audio.play(`theme_${characterId}`)
    this.mode = 'playing'
    this.phase = 'intro'
    this.phaseTime = 0
    this.raceTime = 0
    this.countdownShown = 4
    this.throttleSince = null
    this.resultTimer = -1
    this.resultsShown = false
    this.finishedResult = undefined
    this.eliminationTimer = 28
    this.replayFrames = []
    this.replayAccum = 0
    this.replayPlay = null
    this.tutorial = tutorial
    this.tutorialStep = tutorial ? 'drive' : 'none'
    this.lastPlace = this.player!.place
    this.preRaceFxTimer = 0.25
    this.fireworkTimer = 0
    for (const r of this.racers) r.preRacing = true
    this.cam.mode = 'flyby'
    this.cam.resetTime()
    this.cam.snap()
    for (const l of this.scenery.startLights) (l.material as THREE.MeshBasicMaterial).color.set('#2b181b')
    this.music.stop()
    this.startLoops()
  }

  skipIntro(): void {
    if (this.mode === 'playing' && this.phase === 'intro' && this.phaseTime > 0.4) this.phaseTime = 99
  }

  pause(): void {
    if (this.mode !== 'playing' && this.mode !== 'ended') return
    this.mode = 'paused'
    this.audio.duck(0.6)
    this.engine?.silence()
    this.squeal?.silence()
    this.wind?.silence()
    this.buzz?.silence()
  }

  resume(): void {
    if (this.mode !== 'paused') return
    this.mode = this.resultsShown ? 'ended' : 'playing'
    this.audio.duck(0)
  }

  toTitle(): void {
    this.audio.duck(0)
    this.startAttract()
    this.music.start(TITLE_SONG)
  }

  setQuality(q: Quality): void {
    this.renderer.applyQuality(q)
    this.scenery.setShadowMap(this.renderer.shadowMapSize)
    this.fx.setDensity(q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1)
    this.environment?.setQuality(q)
  }

  private startLoops(): void {
    this.stopLoops()
    if (!this.audio.running) return
    this.engine = this.audio.loop('tone', 'sawtooth', 'lowpass')
    this.squeal = this.audio.loop('noise', 'sine', 'bandpass')
    this.wind = this.audio.loop('noise', 'sine', 'lowpass')
    this.buzz = this.audio.loop('tone', 'square', 'bandpass')
  }

  private stopLoops(): void {
    for (const l of [this.engine, this.squeal, this.wind, this.buzz]) l?.stop()
    this.engine = this.squeal = this.wind = this.buzz = undefined
  }

  // â”€â”€â”€ simulation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  step(dt: number): void {
    if (this.mode === 'paused') return
    if (this.replayPlay) {
      this.stepReplay(dt)
      return
    }
    this.time += dt
    if (this.hitstop > 0) {
      this.hitstop -= dt
      return
    }
    if (this.mode === 'select') {
      this.phaseTime += dt
      return
    }
    // Joyride keeps full driving physics but deliberately disables lap timing, AI rivals and race finish logic.
    const joyriding = this.raceMode === 'practice' && this.phase === 'racing'
    const racing = this.raceMode !== 'practice' && (this.phase === 'racing' || this.phase === 'done')
    this.phaseTime += dt
    if (this.mode === 'playing' && this.phase === 'intro') {
      if (this.input.consume('confirm') || this.input.consume('item')) this.skipIntro()
      if (this.phaseTime > 3.2) {
        this.phase = 'countdown'
        this.phaseTime = 0
        this.cam.mode = 'chase'
        this.cam.snap()
        if (this.tutorial) this.hooks.hint('drive')
      }
    }
    if (this.mode === 'playing' && this.phase === 'countdown') this.stepCountdown()
    if (racing) this.raceTime += dt
    if (this.raceMode === 'elimination' && this.phase === 'racing') {
      this.eliminationTimer -= dt
      if (this.eliminationTimer <= 0) {
        const victim = this.racers.filter(r => !r.finished && !r.eliminated).sort((a, b) => a.progress.u - b.progress.u)[0]
        if (victim) {
          victim.eliminated = true
          this.hooks.toast('toast.eliminated', { name: `char.${victim.character.id}.name` })
          this.fx.ring(victim.position, '#ff6a5c', 18, 7, 0.8)
          if (victim.isPlayer) {
            victim.finishPlace = CONFIG.race.racers
            this.onPlayerFinish()
          } else victim.kart.spinOut(0.8, 0.5)
        }
        this.eliminationTimer = 22
      }
    }

    // Pre-race adorable per-character emotes & floating cute signature bursts on the starting grid!
    if (this.mode === 'playing' && (this.phase === 'intro' || this.phase === 'countdown')) {
      this.preRaceFxTimer -= dt
      if (this.preRaceFxTimer <= 0) {
        this.preRaceFxTimer = 0.85
        for (const r of this.racers) {
          if (r.isPlayer || Math.random() < 0.45) {
            const prof = emoteProfileFor(r.character.id)
            this.epicVfx.spawnCuteBurst(
              r.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
              prof.shape,
              prof.preRaceColors,
              r.isPlayer ? 12 : 6,
              r.isPlayer ? 0.95 : 0.72,
            )
          }
        }
      }
      if (this.input.consume('emote')) this.triggerPlayerEmote()
      let gridChord = this.input.consumeChordCommand()
      while (gridChord) {
        this.handleChordCommand(gridChord, 'grid')
        gridChord = this.input.consumeChordCommand()
      }
    }

    this.rivalToastCooldown = Math.max(0, this.rivalToastCooldown - dt)
    if (this.stuntComboTimer > 0) {
      this.stuntComboTimer = Math.max(0, this.stuntComboTimer - dt)
      if (this.stuntComboTimer <= 0) this.stuntCombo = 0
    }
    const obstacles = [...this.items.obstacles(), ...this.track.routeObstacles]
    for (const r of this.racers) {
      r.preRacing = this.mode === 'playing' && (this.phase === 'intro' || this.phase === 'countdown')
      r.powerCooldown = Math.max(0, r.powerCooldown - dt)
      r.stuntCooldown = Math.max(0, r.stuntCooldown - dt)
      r.vfxGlobalCooldown = Math.max(0, r.vfxGlobalCooldown - dt)
      for (let s = 0; s < r.vfxCooldowns.length; s += 1) {
        if (r.vfxCooldowns[s] > 0) r.vfxCooldowns[s] = Math.max(0, r.vfxCooldowns[s] - dt)
      }
      r.vfxCooldown = r.vfxCooldowns.length ? Math.min(...r.vfxCooldowns) : 0
      r.emoteCooldown = Math.max(0, r.emoteCooldown - dt)
      if (r.powerTrail > 0) {
        r.powerTrail -= dt
        if (Math.random() < dt * 22) {
          const back = r.position.clone().addScaledVector(r.kart.forward, -1.1)
          back.y += 0.3
          this.fx.dust(back, r.powerTrailColor, 2, 0.7)
        }
      }
      if (r.eliminated) {
        r.input = { throttle: 0, brake: 1, steer: 0, drift: false }
        r.kart.step(dt, r.input, r.events)
        continue
      }
      if (r.respawnTime > 0) {
        r.respawnTime -= dt
        const spot = this.track.respawn(r.tracker.loc)
        r.kart.teleport(spot.pos.setY(spot.pos.y + (r.respawnTime > 0.3 ? 1.2 : 0)), spot.yaw)
        r.input = { throttle: 0, brake: 0, steer: 0, drift: false }
        continue
      }
      if (!racing && !joyriding) {
        // Grid: rev in place.
        r.input = { throttle: 0, brake: 0, steer: 0, drift: false }
      } else if (r.isPlayer && !r.finished && !this.autopilot) {
        const a = this.input.axes
        const target = THREE.MathUtils.clamp(a.steer * (0.75 + this.sensitivity * 0.25), -1, 1)
        // Ramp toward the requested lock (digital keys feel smooth; analog sticks barely notice).
        // Returning to centre and reversing are faster than winding on.
        const rate = Math.abs(target) < Math.abs(this.playerSteer) || target * this.playerSteer < 0 ? 12 : 7.5
        this.playerSteer += THREE.MathUtils.clamp(target - this.playerSteer, -rate * dt, rate * dt)
        r.input = { throttle: a.throttle, brake: a.brake, steer: this.playerSteer, drift: this.input.held('drift') }
        this.cam.lookBack = this.input.held('lookBack')
        this.updateNitro(r, dt, (racing || joyriding) && this.input.held('nitro'))
        if (racing && this.input.consume('power')) this.usePower(r)
        if (racing || joyriding) {
          if (this.input.consume('skill1')) this.useSkillSlot(r, 0)
          if (this.input.consume('skill2')) this.useSkillSlot(r, 1)
          if (this.input.consume('skill3')) this.useSkillSlot(r, 2)
          if (this.input.consume('skill4')) this.useSkillSlot(r, 3)
          if (this.input.consume('skill5')) this.useSkillSlot(r, 4)
          if (this.input.consume('ultimate')) this.triggerPlayerUltimate()
          if (this.input.consume('stunt')) this.triggerPlayerStunt()
          let raceChord = this.input.consumeChordCommand()
          while (raceChord) {
            this.handleChordCommand(raceChord, 'race')
            raceChord = this.input.consumeChordCommand()
          }
        }
        if (this.input.consume('emote')) this.triggerPlayerEmote()
        if (this.input.consume('item') && modeUsesItems(this.raceMode)) {
          const used = this.items.use(r, this.ordered)
          if (used) {
            r.reactAttack()
            this.hooks.coopRaceEvent?.('item')
          }
          if (used && this.tutorial && this.tutorialStep === 'item') this.advanceTutorial('shortcut')
        }
        // Air trick: tap drift while airborne off a ramp.
        if (this.launched.has(r) && r.kart.airTime > 0.1 && this.input.consume('drift') && !this.trick.has(r)) this.startTrick(r)
      } else {
        this.driveAi(r, obstacles, dt)
        if (racing && r.powerCooldown <= 0 && Math.random() < dt * 0.22) this.usePower(r)
        if (racing && !r.finished && r.vfxLoadout.length === VFX_CATEGORIES.length) {
          r.aiVfxDelay -= dt
          if (r.aiVfxDelay <= 0 && r.vfxGlobalCooldown <= 0) {
            const nearPlayer = !this.player || r.position.distanceToSquared(this.player.position) < 62 * 62
            const readySlots: number[] = []
            for (let s = 0; s < r.vfxLoadout.length; s += 1) {
              if ((r.vfxCooldowns[s] ?? 0) <= 0) readySlots.push(s)
            }
            if (readySlots.length > 0 && (nearPlayer || Math.random() < 0.35)) {
              const slot = readySlots[(r.vfxNextIndex + Math.floor(Math.random() * readySlots.length)) % readySlots.length]
              this.useSkillSlot(r, slot)
              r.vfxNextIndex = (slot + 1) % VFX_CATEGORIES.length
              r.aiVfxDelay = 6.5 + Math.random() * 5.5
            } else {
              r.aiVfxDelay = 2.0 + Math.random() * 2.0
            }
          }
        }
        const wantsNitro = racing && r.kart.grounded && r.nitroCharge > 0 && r.kart.speed > 11 && Math.random() < dt * 0.65
        this.updateNitro(r, dt, wantsNitro)
      }
      if (r.isPlayer && !r.finished) r.kart.speedScale = 1
      r.kart.step(dt, r.input, r.events)
    }
    if (!racing) this.input.consume('drift')
    this.physics.step(dt)

    for (const r of this.racers) {
      r.kart.postStep(r.events)
      const loc = this.track.locate(r.position, r.tracker)
      if (racing && !r.eliminated) {
        const { state, events } = advance(r.progress, loc.mainS, this.track.length, this.raceTime)
        r.progress = state
        for (const e of events) this.onProgress(r, e.type, e.type === 'lap' ? e.lap : 0)
      }
      if (r.position.y < loc.height - 8 || loc.distance > WALL + 8) this.startRespawn(r)
      this.handleEvents(r)
    }
    this.kartContacts()
    this.updateStandings()
    this.items.step(dt, this.racers, this.ordered)
    if (this.player && racing && !this.player.eliminated) this.playerChecks(dt)
    if (this.resultTimer > 0) {
      this.resultTimer -= dt
      if (this.resultTimer <= 0 && this.finishedResult) {
        this.mode = 'ended'
        this.resultsShown = true
        this.hooks.finished(this.finishedResult)
        this.music.start(RESULTS_SONG)
      }
    }
    // Stop recording once the results screen is up, so the buffer does not keep growing.
    if (racing && this.mode !== 'ended') this.recordReplay(dt)
    if (this.mode === 'title') this.attractStep(dt)
    this.input.consume('confirm')
  }

  /** Sample every racer's pose at 30 Hz for the replay. */
  private recordReplay(dt: number): void {
    const frame = 1 / 30
    this.replayAccum += dt
    while (this.replayAccum >= frame) {
      this.replayAccum -= frame
      const pos = new Float32Array(this.racers.length * 3)
      const yaw = new Float32Array(this.racers.length)
      this.racers.forEach((r, i) => {
        pos[i * 3] = r.position.x
        pos[i * 3 + 1] = r.position.y
        pos[i * 3 + 2] = r.position.z
        yaw[i] = r.kart.yaw
      })
      this.replayFrames.push({ t: this.replayFrames.length * frame, pos, yaw })
    }
  }

  /** Replay the finished race. Confirm or Item returns to the results. */
  startReplay(): void {
    if (this.replayFrames.length < 2) return
    this.replayPlay = { t: 0 }
    this.music.stop()
    this.hooks.toast('toast.replay')
  }

  private stepReplay(dt: number): void {
    const play = this.replayPlay
    if (!play) return
    this.time += dt
    play.t += dt
    const last = this.replayFrames[this.replayFrames.length - 1].t
    if (play.t >= last || this.input.consume('confirm') || this.input.consume('item')) this.stopReplay()
  }

  private stopReplay(): void {
    if (!this.replayPlay) return
    this.replayPlay = null
    this.music.start(RESULTS_SONG)
    this.hooks.replayEnded()
  }

  /** Place every racer at its recorded pose and follow the player with a chase camera. */
  private renderReplay(dt: number): void {
    const play = this.replayPlay
    if (!play || this.replayFrames.length < 2) return
    const frames = this.replayFrames
    const f = Math.min(frames.length - 2, Math.floor(play.t * 30))
    const a = frames[f]
    const b = frames[f + 1]
    const k = THREE.MathUtils.clamp(play.t * 30 - f, 0, 1)
    const poses: { pos: THREE.Vector3; yaw: number }[] = []
    this.racers.forEach((r, i) => {
      const pos = new THREE.Vector3(
        a.pos[i * 3] + (b.pos[i * 3] - a.pos[i * 3]) * k,
        a.pos[i * 3 + 1] + (b.pos[i * 3 + 1] - a.pos[i * 3 + 1]) * k,
        a.pos[i * 3 + 2] + (b.pos[i * 3 + 2] - a.pos[i * 3 + 2]) * k,
      )
      const turn = Math.atan2(Math.sin(b.yaw[i] - a.yaw[i]), Math.cos(b.yaw[i] - a.yaw[i]))
      const yaw = a.yaw[i] + turn * k
      const speed = Math.hypot(b.pos[i * 3] - a.pos[i * 3], b.pos[i * 3 + 2] - a.pos[i * 3 + 2]) * 30
      r.replayPose(pos, yaw, speed, dt)
      poses.push({ pos, yaw })
    })
    const focus = poses[Math.max(0, this.racers.indexOf(this.player!))] ?? poses[0]
    if (focus) {
      const fwd = new THREE.Vector3(Math.sin(focus.yaw), 0, Math.cos(focus.yaw))
      const desired = focus.pos.clone().addScaledVector(fwd, -9).add(new THREE.Vector3(0, 4, 0))
      this.cam.camera.position.lerp(desired, 1 - Math.exp(-6 * dt))
      this.cam.camera.lookAt(focus.pos.x, focus.pos.y + 1, focus.pos.z)
    }
    this.fx.update(dt)
    this.scenery.update(this.time, dt, focus?.pos ?? this.track.main.at(0).pos)
    this.renderer.render(this.scene, this.cam.camera)
  }

  private stepCountdown(): void {
    const left = CONFIG.race.countdown + 0.6 - this.phaseTime
    const n = Math.ceil(left)
    const holding = this.input.axes.throttle > 0.5
    if (holding && this.throttleSince === null) this.throttleSince = left
    if (!holding) this.throttleSince = null
    if (n < this.countdownShown && n >= 1 && n <= 3) {
      this.countdownShown = n
      this.hooks.countdown(n)
      this.audio.play('count')
      const light = this.scenery.startLights[3 - n]
      ;(light.material as THREE.MeshBasicMaterial).color.set('#ff4f6d')
    }
    if (left <= 0) {
      this.phase = 'racing'
      this.phaseTime = 0
      this.hooks.countdown(0)
      this.hooks.banner('go')
      this.audio.play('go')
      for (const l of this.scenery.startLights) (l.material as THREE.MeshBasicMaterial).color.set('#62ff9a')
      this.music.tempoScale = 1
      this.music.start(RACE_SONG)
      const p = this.player!
      if (this.throttleSince !== null) {
        if (this.throttleSince <= CONFIG.race.startBoostWindow) {
          p.kart.boost(1.1, 1.1)
          this.hooks.toast('toast.startBoost')
          this.audio.play('boost')
          this.cam.punch(0.8)
          this.epicVfx.trigger('hyper-warp', p.position.clone(), p.kart.yaw, () => ({ pos: p.position.clone(), yaw: p.kart.yaw }), 0.78)
        } else if (this.throttleSince > CONFIG.race.stallBefore) {
          p.kart.stunTime = 0.7
          this.hooks.toast('toast.stall')
          this.audio.play('stall')
        }
      }
      for (const r of this.racers) if (!r.isPlayer && Math.random() < 0.45 + (r.driver?.skill.skill ?? 0) * 0.3) r.kart.boost(0.9, 1.08)
      if (this.tutorial) this.hooks.hint('drive')
    }
  }

  private driveAi(r: Racer, obstacles: Obstacle[], dt: number): void {
    const driver = r.driver ?? this.playerDriver
    const k = r.kart
    const loc = r.tracker.loc
    // Choose path: commit to the shortcut shortly before the branch, leave at its end.
    const onShort = loc.path === 'short'
    const nearBranch = this.track.main.delta(this.track.shortMap.start, loc.s)
    if (!r.shortRoute && (onShort || (r.aiUseShortcut && loc.path === 'main' && nearBranch > -45 && nearBranch < 1))) {
      r.shortRoute = true
      driver.resetTracking()
    }
    if (r.shortRoute) {
      const cs = this.track.short.closest(k.position)
      // Missed the mouth (still on the main road well past the fork): give up the shortcut.
      const missed = loc.path === 'main' && nearBranch > 34 && nearBranch < 200
      if (cs.s > this.track.short.length - 4 || cs.distance > 30 || missed) {
        r.shortRoute = false
        driver.resetTracking()
      }
    }
    const path = r.shortRoute ? this.track.short : this.track.main
    // Failsafe: an AI wedged somewhere for several seconds gets the standard respawn.
    r.aiStuck = Math.abs(k.speed) < 3 && this.phase === 'racing' ? r.aiStuck + dt : Math.max(0, r.aiStuck - dt * 2)
    if (r.aiStuck > 3.5) {
      r.aiStuck = 0
      r.shortRoute = false
      this.startRespawn(r)
      return
    }
    const nearby: Obstacle[] = obstacles.slice()
    for (const o of this.racers) if (o !== r && o.position.distanceToSquared(k.position) < 20 * 20) nearby.push({ position: o.position, radius: 1.1, hazard: false })
    // Line up with crates when empty-handed.
    driver.laneBias = 0
    if (modeUsesItems(this.raceMode) && !r.item && r.roulette <= 0 && path === this.track.main) {
      for (const c of this.items.crates) {
        if (c.respawn > 0) continue
        const d = c.pos.distanceTo(k.position)
        if (d < 34 && d > 4) {
          const cl = this.track.main.closest(c.pos, r.tracker.hintMain)
          if (this.track.main.delta(loc.s, cl.s) > 0) {
            driver.laneBias = (cl.lateral - loc.lateral) * 0.6
            break
          }
        }
      }
    }
    const pose = {
      position: k.position,
      yaw: k.yaw,
      speed: k.speed,
      maxSpeed: k.spec.maxSpeed * k.speedScale * (k.boostTime > 0 ? 1.25 : 1),
      turnRate: k.spec.turnRate,
      drifting: k.drifting,
      driftDir: k.driftDir,
      driftTier: k.driftTier,
      grounded: k.grounded,
    }
    r.input = driver.update(dt, path, pose, nearby)
    // Rubber band (mild) relative to the player; none in attract mode.
    const ref = this.player && !this.player.finished ? this.player : null
    const base = r.isPlayer ? 0.96 : 0.955 + (r.driver?.skill.skill ?? 0.7) * 0.05
    k.speedScale = ref && !r.isPlayer ? base * catchUp(ref.progress.u - r.progress.u) : base
    // Re-decide the shortcut once per lap.
    if (Math.abs(this.track.main.delta(0, loc.s)) < 1) r.aiUseShortcut = Math.random() < CONFIG.ai.shortcutChance[Math.floor((r.driver?.skill.skill ?? 0.7) * 4.9) % 5]
    // Ramp tricks.
    if (this.launched.has(r) && k.airTime > 0.15 && k.airTime < 0.2 && !this.trick.has(r) && Math.random() < (r.driver?.skill.skill ?? 0.5) * 0.25) this.startTrick(r)
  }

  private updateNitro(r: Racer, dt: number, active: boolean): void {
    if (active && r.nitroCharge > 0) {
      r.nitroCharge = Math.max(0, r.nitroCharge - dt * 30)
      r.kart.boost(dt * 1.8, 1.18)
    } else {
      r.nitroCharge = Math.min(100, r.nitroCharge + dt * (r.kart.drifting ? 10 : 6))
    }
  }

  private startTrick(r: Racer): void {
    this.trick.set(r, 0)
    const def = r.isPlayer
      ? STUNT_CATALOG[(this.stuntCycleIndex++) % STUNT_CATALOG.length]
      : STUNT_CATALOG[(r.id * 5 + Math.floor(this.time)) % STUNT_CATALOG.length]
    if (r.isPlayer) this.equippedStuntId = def.id
    this.performStunt(r, def, true)
  }

  private startRespawn(r: Racer): void {
    if (r.respawnTime > 0) return
    r.respawnTime = CONFIG.race.respawnSeconds
    r.kart.cancelDrift()
    this.fx.ring(r.position, '#ffffff', 16, 6)
    if (r.isPlayer) {
      this.audio.play('respawn')
      this.hooks.toast('toast.respawn')
    }
  }

  private handleEvents(r: Racer): void {
    const me = r.isPlayer
    const near = this.player ? r.position.distanceTo(this.player.position) < 45 : false
    for (const e of r.events) {
      switch (e.type) {
        case 'hop':
          r.bounce(-0.6)
          if (me) this.audio.play('hop')
          break
        case 'driftStart':
          if (me && this.tutorial && this.tutorialStep === 'drift') this.advanceTutorial('driftRelease')
          break
        case 'driftTier':
          if (me) {
            this.audio.play('tier', { rate: [1, 1, 1.25, 1.5][e.tier] })
            this.input.rumble(0.1 * e.tier, 0.3, 80)
          }
          break
        case 'driftEnd':
          break
        case 'boost':
          if (near) this.fx.ring(r.view.root.position, e.source === 'pad' ? '#b7ff70' : '#ffb34d', 14, 7, 0.45)
          if (me && e.source === 'drift' && e.seconds >= 1.15) {
            this.epicVfx.trigger('time-flux', r.position.clone(), r.kart.yaw, () => ({ pos: r.position.clone(), yaw: r.kart.yaw }), 0.65)
          }
          if (me) {
            this.audio.play(e.source === 'pad' ? 'pad' : 'boost', { rate: e.source === 'drift' ? 0.8 + e.seconds * 0.3 : 1 })
            this.cam.punch(e.source === 'drift' ? 0.3 + e.seconds * 0.35 : 0.5)
            this.input.rumble(0.3, 0.5, 160)
            if (e.source === 'drift' && this.tutorial && this.tutorialStep === 'driftRelease') this.advanceTutorial('crate')
          }
          break
        case 'land': {
          this.launched.delete(r)
          const trick = this.trick.get(r)
          if (trick !== undefined) {
            this.trick.delete(r)
            r.kart.boost(0.9, 1.1)
            if (me) {
              this.audio.play('boost')
              this.hooks.toast('toast.trick')
              this.cam.punch(0.5)
            }
          }
          if (e.airTime > 0.35) {
            r.bounce(Math.min(2.5, e.impact * 0.12))
            if (near) this.fx.landing(r.view.root.position, e.impact)
            if (me) {
              this.audio.play('land', { gain: Math.min(1, e.impact / 10) })
              this.cam.addTrauma(Math.min(0.35, e.impact * 0.025))
              this.input.rumble(0.5, 0.2, 120)
            }
          }
          break
        }
        case 'bump': {
          const other = this.racers.find(o => o !== r && o.position.distanceTo(r.position) < 2.4)
          if (near && e.strength > 5) this.fx.wallHit(r.position.clone().addScaledVector(e.normal, -0.8), e.normal)
          if (me) {
            this.audio.play(other ? 'bump' : 'wall', { gain: Math.min(1, e.strength / 12) }, 0.12)
            this.cam.addTrauma(Math.min(0.4, e.strength * 0.03))
            this.input.rumble(0.4, 0.4, 100)
          }
          break
        }
        case 'takeoff':
          this.launched.add(r)
          break
      }
    }
    r.events.length = 0
    // Trick barrel-roll progress (0..1 over 0.4 s).
    const t = this.trick.get(r)
    if (t !== undefined) this.trick.set(r, Math.min(1, t + 1 / 60 / 0.4))
  }

  private kartContacts(): void {
    // Shielded or pepper-boosted karts send others flying on contact.
    for (let i = 0; i < this.racers.length; i += 1)
      for (let j = i + 1; j < this.racers.length; j += 1) {
        const a = this.racers[i]
        const b = this.racers[j]
        const d = a.position.distanceTo(b.position)
        if (d > 1.9) continue
        const power = (r: Racer) => (r.shielded ? 1 : 0) + (r.kart.boostPower > 1.15 && r.kart.boostTime > 0 ? 1 : 0)
        const pa = power(a)
        const pb = power(b)
        if (pa === pb) continue
        const [strong, weak] = pa > pb ? [a, b] : [b, a]
        if (weak.kart.spinTime > 0 || weak.shielded) continue
        const dir = weak.position.clone().sub(strong.position).setY(0).normalize()
        weak.kart.impulse(dir.multiplyScalar(9).add(new THREE.Vector3(0, 4, 0)))
        weak.kart.spinOut(0.7, 0.55)
        weak.bounce(1)
        this.fx.ring(weak.position, '#ffffff', 12, 6)
        this.sfxAt('bump', weak.position)
        if (weak.isPlayer) {
          this.cam.addTrauma(0.5)
          this.hooks.hurt('bee')
        }
      }
  }

  private onHit(victim: Racer, by: Racer | null, kind: 'bee' | 'taffy'): void {
    victim.reactHit()
    by?.reactAttack()
    if (victim.isPlayer) {
      this.hooks.hurt(kind)
      this.audio.play('hitMe')
      this.cam.addTrauma(0.75)
      this.hitstop = 0.07
      this.input.rumble(1, 0.8, 300)
    } else if (by?.isPlayer) {
      this.hooks.toast(kind === 'bee' ? 'toast.beeHit' : 'toast.taffyHit', { name: `char.${victim.character.id}.name` })
      this.hitstop = 0.04
    }
  }

  private onProgress(r: Racer, type: 'lap' | 'finish', lap: number): void {
    if (type === 'finish') {
      r.finishPlace = this.racers.filter(o => o.finished).length
      r.celebrate()
      if (r.isPlayer) this.onPlayerFinish()
      return
    }
    if (!r.isPlayer) return
    if (lap === CONFIG.race.laps) {
      this.hooks.banner('final')
      this.audio.play('finalLap')
      this.music.tempoScale = 1.08
      // Final-lap stadium sky fireworks celebration!
      const colors = ['#ffd84d', '#ff5fa2', '#42f2d8']
      for (let i = 0; i < 3; i += 1) {
        const fwPos = r.position.clone().addScaledVector(r.kart.forward, 24 + i * 8).add(new THREE.Vector3((i - 1) * 10, 14 + (i % 2) * 4, 0))
        this.epicVfx.spawnFirework(fwPos, colors[i], '#ffffff')
      }
    } else {
      this.hooks.banner('lap', { lap, laps: CONFIG.race.laps })
      this.audio.play('lap')
    }
  }

  private onPlayerFinish(): void {
    const p = this.player!
    this.phase = 'done'
    this.cam.mode = 'orbit'
    this.cam.resetTime()
    this.hooks.banner('finish', { place: p.finishPlace })
    this.audio.play(p.finishPlace <= 3 ? 'finish' : 'lose')
    this.music.stop()
    this.fx.confetti(p.position.clone().setY(p.position.y + 2), 70, 1.5)
    // Lavish per-character cute victory effect + signature 30-VFX burst + fireworks!
    const prof = emoteProfileFor(p.character.id)
    this.epicVfx.spawnCuteBurst(p.position.clone().add(new THREE.Vector3(0, 1.8, 0)), prof.shape, prof.victoryColors, 32, 1.4)
    const victoryVfx = p.vfxLoadout[Math.floor(Math.random() * Math.max(1, p.vfxLoadout.length))] ?? this.activeVfxIdFor(p.character.id)
    this.epicVfx.trigger(victoryVfx, p.position.clone(), p.kart.yaw, undefined, 1.25)
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2
      this.epicVfx.spawnFirework(
        p.position.clone().add(new THREE.Vector3(Math.cos(a) * 14, 15 + (i % 2) * 4, Math.sin(a) * 14)),
        prof.victoryColors[i % prof.victoryColors.length],
        '#ffffff',
      )
    }
    this.hooks.coopRaceEvent?.('finish', { time: p.progress.finishTime || this.raceTime })
    this.resultTimer = CONFIG.race.resultsDelay
    this.hooks.hint('none')
    this.tutorial = false
    // Freeze results at the moment the player crosses; include remote Co-op friends too.
    const rows: ResultRow[] = this.racers.map(r => {
      const remaining = CONFIG.race.laps * this.track.length - r.progress.u
      const time = r.finished ? r.progress.finishTime : r.eliminated ? this.raceTime + 400 + r.id : estimateFinish(this.raceTime, remaining, Math.max(16, r.kart.spec.maxSpeed * 0.82))
      const laps = r.progress.lapTimes
      return { place: 0, character: r.character.id, time, bestLap: laps.length ? Math.min(...laps) : 0, me: r.isPlayer, estimated: !r.finished && !r.eliminated }
    })
    for (const rk of this.remoteFriends.values()) {
      const remaining = Math.max(0, CONFIG.race.laps * this.track.length - rk.progressU)
      const time = rk.finished && rk.finishTime > 0 ? rk.finishTime : estimateFinish(this.raceTime, remaining, Math.max(18, Math.abs(rk.speed) || 22))
      rows.push({ place: 0, character: rk.characterId, time, bestLap: 0, me: false, estimated: !rk.finished, label: rk.name, isFriend: true })
    }
    rows.sort((a, b) => a.time - b.time)
    rows.forEach((row, i) => (row.place = i + 1))
    const mine = rows.find(r => r.me)!
    let coopSummary: RaceResult['coopSummary']
    if (this.raceMode === 'coop' && this.coopRoom) {
      const pts = (place: number) => Math.max(1, rows.length + 1 - place)
      const squadScore = rows.filter(r => r.me || r.isFriend).reduce((s, r) => s + pts(r.place), 0)
      const rivalScore = rows.filter(r => !r.me && !r.isFriend).reduce((s, r) => s + pts(r.place), 0)
      coopSummary = {
        code: this.coopRoom.code,
        subMode: this.coopRoom.subMode,
        squadScore,
        rivalScore,
        won: this.coopRoom.subMode === 'coop-team' ? squadScore >= rivalScore : mine.place === 1,
      }
    }
    this.finishedResult = { rows, place: mine.place, time: mine.time, bestLap: mine.bestLap, character: p.character.id, mode: this.raceMode, trackId: this.track.trackId, coopSummary }
    this.podiumStart = this.time
    this.buildPodium(rows)
  }

  /**
   * Podium: place 1 on the tallest centre step, 2 on the left and 3 on the right. Each character
   * stands on its step, with its own kart parked on the ground in front. Rows are sorted by finish
   * time, so row 0 is the winner.
   */
  private buildPodium(rows: ResultRow[]): void {
    this.removePodium()
    const p = this.player
    if (!p) return
    const center = p.position.clone().addScaledVector(p.kart.forward, 7)
    center.y = this.track.locate(center, p.tracker).height
    const group = new THREE.Group()
    group.position.copy(center)
    const steps: Record<number, { x: number; height: number; colour: string }> = {
      1: { x: 0, height: 1.18, colour: '#ffd84d' },
      2: { x: -2.8, height: 0.76, colour: '#d9e7f4' },
      3: { x: 2.8, height: 0.54, colour: '#e89a61' },
    }
    rows.slice(0, 3).forEach((row, index) => {
      const place = index + 1
      const ch = characterById(row.character)
      const racer = this.racers.find(candidate => candidate.character.id === row.character)
      const step = steps[place]
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, step.height, 2.1), new THREE.MeshPhysicalMaterial({ color: step.colour, roughness: 0.35, metalness: 0.45, clearcoat: 0.5 }))
      base.position.set(step.x, step.height / 2, 0)
      base.castShadow = true
      base.receiveShadow = true
      group.add(base)
      const animated = makeChibiRider(ch)
      animated.drive.stop()
      animated.victory.reset().play()
      animated.triggerEmote(place === 1 ? 'mvp' : 'victory', 999)
      animated.root.scale.setScalar(1.26)
      animated.root.position.set(step.x, step.height, 0)
      animated.root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
      group.add(animated.root)
      const kart = buildKart(ch, racer?.kartId ?? 'sports')
      kart.root.position.set(step.x, 0, 3.2)
      kart.root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
      group.add(kart.root)
      this.podiumActors.push({ rider: animated, place, charId: ch.id })
    })
    this.scene.add(group)
    this.podium = group
  }

  /** Podium replay: every winner dances with unique adorable cute effects + fireworks! */
  private updatePodium(dt: number): void {
    if (this.phase !== 'done' || this.podiumActors.length === 0) return
    const t = this.time - this.podiumStart
    for (const actor of this.podiumActors) {
      const winner = actor.place === 1
      if (actor.rider) {
        actor.rider.mixer.timeScale = winner ? 1.55 : 1.0
        actor.rider.mixer.update(dt)
        actor.rider.updateVisual(this.time + actor.place * 0.7, dt, {
          stateOverride: winner ? 'mvp' : 'victory',
        })
      } else if (actor.chibi) {
        animateChibi(actor.chibi, t, winner ? 'mvp' : 'cheer')
      }
      const targetRoot = actor.rider?.root ?? actor.chibi?.root
      if (targetRoot && Math.random() < dt * (winner ? 2.6 : 0.9)) {
        const at = targetRoot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.8, 0))
        const prof = emoteProfileFor(actor.charId)
        this.epicVfx.spawnCuteBurst(at, prof.shape, prof.victoryColors, winner ? 12 : 6, winner ? 1.05 : 0.75)
        if (winner) this.fx.confetti(at.clone().add(new THREE.Vector3(0, 1.2, 0)), 8, 0.6)
      }
    }
    this.fireworkTimer -= dt
    if (this.podium && this.fireworkTimer <= 0) {
      this.fireworkTimer = 1.6
      const winProf = emoteProfileFor(this.podiumActors[0]?.charId ?? 'tiger')
      const a = Math.random() * Math.PI * 2
      this.epicVfx.spawnFirework(
        this.podium.position.clone().add(new THREE.Vector3(Math.cos(a) * 14, 13 + Math.random() * 6, Math.sin(a) * 14)),
        winProf.victoryColors[Math.floor(Math.random() * winProf.victoryColors.length)],
        '#ffffff',
      )
    }
  }

  private playerChecks(dt: number): void {
    const p = this.player!
    if (p.place !== this.lastPlace && this.phase === 'racing') {
      if (this.phaseTime > 2) {
        this.hooks.placeChange(p.place < this.lastPlace)
        if (p.place < this.lastPlace) this.audio.play('overtake')
      }
      this.lastPlace = p.place
    }
    // Wrong way.
    const loc = p.tracker.loc
    const spline = loc.path === 'main' ? this.track.main : this.track.short
    const t = spline.at(loc.s).tan
    const fwd = p.kart.forward
    const backwards = fwd.x * t.x + fwd.z * t.z < -0.4 && Math.abs(p.kart.speed) > 3
    this.wrongTimer = backwards ? this.wrongTimer + dt : Math.max(0, this.wrongTimer - dt * 3)
    p.wrongWay = this.wrongTimer > 1.4 ? 1 : 0
    // Tutorial pacing.
    if (this.tutorial) {
      this.hintTimer += dt
      if (this.tutorialStep === 'drive' && this.phase === 'racing' && this.phaseTime > 3) this.advanceTutorial('drift')
      if (this.tutorialStep === 'shortcut' && this.hintTimer > 7) this.advanceTutorial('none')
      if (this.tutorialStep === 'crate' && p.item) this.advanceTutorial('item')
    }
    if (p.item && !p.rouletteItem && p.roulette <= 0 && !(p as unknown as { _announced?: boolean })._announced) {
      ;(p as unknown as { _announced?: boolean })._announced = true
      this.hooks.itemReady(p.item)
      this.audio.play('itemReady')
    }
    if (!p.item) (p as unknown as { _announced?: boolean })._announced = false
  }

  private advanceTutorial(next: Hint): void {
    this.tutorialStep = next
    this.hintTimer = 0
    this.hooks.hint(next)
    if (next === 'none') this.tutorial = false
  }

  private updateStandings(): void {
    const ids = standings(this.racers.map(r => ({ id: r.id, u: r.eliminated ? -1e9 : r.progress.u, finished: r.finished, finishTime: r.progress.finishTime })))
    this.ordered = ids.map(id => this.racers[id])
    this.ordered.forEach((r, i) => (r.place = i + 1))
  }

  private attractStep(dt: number): void {
    this.attractSwitch -= dt
    if (this.attractSwitch <= 0) {
      this.attractSwitch = 7
      this.attractTarget = (this.attractTarget + 1 + Math.floor(Math.random() * 3)) % this.racers.length
      this.cam.snap()
    }
    // Keep the demo race going forever.
    for (const r of this.racers) if (r.progress.lapsDone >= CONFIG.race.laps - 1) r.progress = { ...r.progress, lapsDone: 0, u: r.progress.u - this.track.length * (CONFIG.race.laps - 1) }
  }

  // â”€â”€â”€ rendering â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  render(alpha: number, frameSeconds: number): void {
    const dt = Math.min(frameSeconds, 0.05)
    if (this.replayPlay) {
      this.renderReplay(dt)
      return
    }
    const focusRacer = this.mode === 'title' ? this.racers[this.attractTarget] : this.player
    const camPos = this.cam.camera.position
    for (const r of this.racers) {
      const near = r.position.distanceToSquared(camPos) < 110 * 110
      r.animate(alpha, dt, this.time, this.fx, near)
      const blink = r.respawnTime > 0 && Math.floor(this.time * 16) % 2 === 0
      r.view.root.visible = !blink
      const trick = this.trick.get(r)
      if (trick !== undefined && !r.activeStunt) r.view.body.rotation.z += easeTrick(trick) * Math.PI * 2 * (r.id % 2 ? 1 : -1)
    }
    this.items.animate(dt, this.time)
    this.track.updateVisuals(this.time)
    const activeDt = this.mode === 'paused' ? 0 : dt
    this.fx.update(activeDt)
    this.epicVfx.update(activeDt)
    const isPreRace = this.mode === 'playing' && (this.phase === 'intro' || this.phase === 'countdown')
    for (const rk of this.remoteFriends.values()) updateRemoteFriendKart(rk, activeDt, this.time, isPreRace)

    // Crowd: cheers harder during the race and goes wild once the finish is in.
    this.updatePodium(dt)

    if (this.phase === 'done' && this.podium) {
      const center = this.podium.position.clone().add(new THREE.Vector3(0, 1.1, 0))
      const angle = this.time * 0.18
      // MVP push-in: the camera closes from 13m to 9m over the first 2.5 seconds of the podium.
      const radius = 13 - Math.min(1, (this.time - this.podiumStart) / 2.5) * 4
      this.cam.camera.position.set(center.x + Math.sin(angle) * radius, center.y + 6.2, center.z + Math.cos(angle) * radius)
      this.cam.camera.lookAt(center)
      this.cam.camera.fov += (42 - this.cam.camera.fov) * (1 - Math.exp(-3 * dt))
      this.cam.camera.updateProjectionMatrix()
    } else if (this.mode === 'select') {
      if (this.showroom) {
        let showroomChord = this.input.consumeChordCommand()
        while (showroomChord) {
          this.handleChordCommand(showroomChord, 'showroom')
          showroomChord = this.input.consumeChordCommand()
        }
        this.showroom.view.root.rotation.y = this.time * 0.45
        this.showroom.view.head.rotation.y = Math.sin(this.time * 1.3) * 0.4
        if (this.showroomStunt) {
          this.showroomStunt.age += dt
          const st = this.showroomStunt.age / Math.max(0.2, this.showroomStunt.def.duration)
          if (st >= 1) {
            this.showroom.view.body.position.y = this.showroomStunt.baseBodyY
            this.showroom.view.body.rotation.set(0, 0, 0)
            this.showroom.view.body.scale.set(1, 1, 1)
            if (this.showroom.rider) {
              this.showroom.rider.root.position.y = this.showroomStunt.baseRiderY
              this.showroom.rider.root.rotation.set(0, 0, 0)
            }
            this.showroomStunt = null
          } else {
            const pose = evaluateStuntPose(this.showroomStunt.def, st)
            this.showroom.view.body.position.y = this.showroomStunt.baseBodyY + pose.dy * 0.85
            this.showroom.view.body.rotation.set(pose.rx, pose.ry, pose.rz)
            this.showroom.view.body.scale.set(pose.scaleX, pose.scaleY, pose.scaleX)
            if (this.showroom.rider) {
              this.showroom.rider.root.position.y = this.showroomStunt.baseRiderY + pose.riderJump
              this.showroom.rider.root.rotation.y = pose.riderSpin
            }
          }
        }
        if (this.showroomEmote && !this.showroomStunt) {
          this.showroomEmote.age += dt
          const et = this.showroomEmote.age / Math.max(0.4, this.showroomEmote.def.duration)
          if (et >= 1) {
            if (this.showroom.rider) {
              this.showroom.rider.root.position.y = this.showroomEmote.baseRiderY
              this.showroom.rider.root.rotation.set(0, 0, 0)
            }
            this.showroomEmote = null
          } else if (this.showroom.rider) {
            const env = Math.sin(et * Math.PI)
            const m = this.showroomEmote.def.motion
            this.showroom.rider.root.position.y = this.showroomEmote.baseRiderY + (m === 'hop' || m === 'bounce' ? Math.abs(Math.sin(et * Math.PI * 4)) * 0.22 * env : 0.08 * env)
            this.showroom.rider.root.rotation.set(
              m === 'bow' ? Math.sin(et * Math.PI * 2) * 0.36 * env : 0,
              m === 'twirl' ? et * Math.PI * 2 : 0,
              m === 'wiggle' || m === 'tilt' ? Math.sin(et * Math.PI * 6) * 0.25 * env : 0,
            )
          }
        }
        this.showroom.rider?.mixer.update(dt)
        this.showroom.rider?.updateVisual(this.time, dt, {
          stateOverride: this.showroom.rider.cute?.emoteTimer ? undefined : 'idle',
        })
        updateKartSpecialFx(this.showroom.view, this.time, 0.55, true, false)
      }
      const c = this.showroomAt.clone()
      const smp = this.track.main.at(this.track.length - 60)
      const side = smp.right.clone().multiplyScalar(-1)
      const reach = Math.max(3, this.showroomReach)
      const bodyH = Math.max(1.2, this.showroomHeight)
      const dist = Math.max(6.8, reach * 1.55 + 1.8)
      // Frame the rotating kart cleanly in the lower-right open stage away from UI panels.
      const camTarget = c.clone().add(new THREE.Vector3(0, Math.min(2.1, 0.8 + bodyH * 0.45), 0)).addScaledVector(smp.tan, -1.6)
      const desired = c.clone().addScaledVector(side, -dist).addScaledVector(smp.tan, -1.5).add(new THREE.Vector3(0, Math.max(2.3, bodyH * 1.2 + 0.9), 0))
      if (this.selectSnap) {
        this.selectSnap = false
        this.cam.camera.position.copy(desired)
        this.cam.camera.fov = 40
      }
      this.cam.camera.position.lerp(desired, 1 - Math.exp(-6 * dt))
      this.cam.camera.lookAt(camTarget)
      this.cam.camera.fov += (40 - this.cam.camera.fov) * (1 - Math.exp(-4 * dt))
      this.cam.camera.updateProjectionMatrix()
      this.cam.snap()
    } else if (focusRacer) {
      const k = focusRacer.kart
      const pos = focusRacer.view.root.position.clone().setY(focusRacer.view.root.position.y + k.spec.rideHeight)
      const v = k.velocity
      const velYaw = Math.hypot(v.x, v.z) > 2 ? Math.atan2(v.x, v.z) : k.yaw
      this.cam.reducedMotion = this.reducedMotion
      if (this.mode !== 'paused') this.cam.update(dt, pos, k.renderYaw(alpha), velYaw, k.speed, k.boostTime > 0, !k.grounded, focusRacer.tracker.loc.height)
    }
    const focus = this.phase === 'done' && this.podium ? this.podium.position : this.mode === 'select' ? this.showroomAt : (focusRacer?.position ?? this.track.main.at(0).pos)
    this.scenery.update(this.time, dt, focus)
    const activeRace = this.mode === 'playing' && this.phase === 'racing'
    this.environment.update(this.mode === 'paused' ? 0 : dt, this.time, focus, this.racers, activeRace)
    if (this.mode !== 'paused') this.fx.updateAmbient(dt, this.cam.camera.position)
    this.updateAudio()
    this.renderer.render(this.scene, this.cam.camera)
  }

  private updateAudio(): void {
    const p = this.player
    if (!p || this.mode !== 'playing' || !this.engine) return
    const k = p.kart
    const sp = Math.abs(k.speed)
    const boost = k.boostTime > 0
    const rpm = 55 + sp * 5.2 + (boost ? 24 : 0) + (this.phase === 'countdown' && this.input.axes.throttle > 0.5 ? 60 + Math.sin(this.time * 30) * 8 : 0)
    this.engine.set(rpm, 0.05 + Math.min(0.06, sp * 0.002) + (boost ? 0.02 : 0), 500 + sp * 45 + (boost ? 900 : 0))
    this.squeal?.set(0, k.drifting && k.grounded ? 0.05 + k.driftTier * 0.015 : 0, 1600 + k.driftTier * 500, 0, 3)
    this.wind?.set(0, Math.min(0.08, sp * 0.0025) * (boost ? 1.6 : 1), 300 + sp * 40)
    let buzzGain = 0
    for (const b of this.items.bees) {
      const d = b.pos.distanceTo(p.position)
      buzzGain = Math.max(buzzGain, Math.max(0, 1 - d / 50) * 0.06)
    }
    this.buzz?.set(210 + Math.sin(this.time * 40) * 8, buzzGain, 900, 0, 4)
  }

  private sfxAt(name: string, at: THREE.Vector3, gain = 1): void {
    const cam = this.cam.camera
    const d = at.distanceTo(cam.position)
    if (d > 80 || this.mode === 'title') return
    const rel = at.clone().sub(cam.position).normalize()
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)
    this.audio.play(name, { gain: gain * Math.max(0.15, 1 - d / 80), pan: rel.dot(right) * 0.7 })
  }

  // â”€â”€â”€ HUD â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  hud(): HudState {
    const p = this.player!
    const k = p.kart
    const prof = emoteProfileFor(p.character.id)
    const mapDots: HudState['map'] = this.racers.map(r => ({ x: r.position.x, z: r.position.z, color: r.character.ui, me: r.isPlayer, place: r.place }))
    for (const rk of this.remoteFriends.values()) {
      if (!rk.connected) continue
      mapDots.push({ x: rk.pos.x, z: rk.pos.z, color: '#42f2d8', me: false, friend: true, place: rk.place })
    }
    const allTotal = this.racers.length + [...this.remoteFriends.values()].filter(rk => rk.connected).length
    let coopScore: HudState['coopScore']
    if (this.raceMode === 'coop' && this.coopRoom) {
      const combined = [
        ...this.racers.map(r => ({ u: r.progress.u, squad: r.isPlayer })),
        ...[...this.remoteFriends.values()].filter(rk => rk.connected).map(rk => ({ u: rk.progressU, squad: true })),
      ].sort((a, b) => b.u - a.u)
      let squad = 0
      let rivals = 0
      combined.forEach((entry, idx) => {
        const pts = Math.max(1, combined.length - idx)
        if (entry.squad) squad += pts
        else rivals += pts
      })
      coopScore = {
        squad,
        rivals,
        code: this.coopRoom.code,
        friends: this.coopRoom.players.filter(pl => pl.connected).length,
        subMode: this.coopRoom.subMode,
      }
    }
    return {
      phase: this.phase,
      place: p.finished ? p.finishPlace : p.place,
      total: allTotal,
      lap: currentLap(p.progress),
      laps: CONFIG.race.laps,
      time: p.finished ? p.progress.finishTime : this.raceTime,
      lastLap: p.progress.lapTimes[p.progress.lapTimes.length - 1] ?? 0,
      item: p.item,
      itemsEnabled: modeUsesItems(this.raceMode),
      power: this.powerHud(p),
      ultimate: this.ultimateHud(p),
      skills: this.skillsHud(p),
      stunt: (() => {
        const nextDef = this.stuntAutoCycle
          ? STUNT_CATALOG[this.stuntCycleIndex % STUNT_CATALOG.length]
          : stuntById(this.equippedStuntId)
        const maxCd = Math.max(1.15, nextDef.duration + 0.55)
        return {
          id: nextDef.id,
          num: nextDef.num,
          name: nextDef.name,
          icon: nextDef.icon,
          color: nextDef.color,
          ready: p.stuntCooldown <= 0 ? 1 : Math.max(0, Math.min(1, 1 - p.stuntCooldown / maxCd)),
          points: this.stuntScore,
          combo: this.stuntCombo,
          uniqueDone: this.stuntUniqueDone.size,
          autoCycle: this.stuntAutoCycle,
          keyHint: stuntKeyHint(nextDef),
          activeName: p.activeStunt ? `${p.activeStunt.def.icon} ${p.activeStunt.def.name}` : undefined,
        }
      })(),
      emote: (() => {
        const chosen = this.equippedEmoteId ? emoteById(this.equippedEmoteId) : null
        return {
          id: chosen?.id ?? '',
          icon: chosen?.icon ?? '💖',
          name: chosen?.name ?? prof.emoteName,
          ready: p.emoteCooldown <= 0 ? 1 : Math.max(0, 1 - p.emoteCooldown / 1.8),
        }
      })(),
      activeChord: this.input.activeChord,
      nitro: p.nitroCharge / 100,
      rolling: p.roulette > 0,
      shield: p.shieldTime,
      driftTier: k.driftTier,
      driftCharge: k.driftCharge,
      drifting: k.drifting,
      speed: Math.abs(k.speed),
      boost: k.boostTime > 0,
      wrongWay: p.wrongWay > 0,
      beeWarning: p.incomingBee > 0,
      map: mapDots,
      finished: p.finished,
      countdown: this.phase === 'countdown' ? Math.max(0, CONFIG.race.countdown + 0.6 - this.phaseTime) : 0,
      ...(coopScore ? { coopScore } : {}),
      ...(this.raceMode === 'cat-vs-dog' ? { teamScore: {
        cats: this.racers.filter(r => r.character.group === 'cat').reduce((score, r) => score + Math.max(0, 8 - r.place), 0),
        dogs: this.racers.filter(r => r.character.group === 'dog').reduce((score, r) => score + Math.max(0, 8 - r.place), 0),
      } } : {}),
    }
  }
}

function easeTrick(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

