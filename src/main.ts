import './styles/main.css'
import assetLock from '../assets.lock.json'
import { Audio } from './engine/audio'
import { I18n, resolveLocale } from './engine/i18n'
import { Input } from './engine/input'
import { GameLoop } from './engine/loop'
import { SAVE_KEY, SaveStore, type SaveData } from './engine/save'
import type { Game, GameHooks, RaceResult } from './game/game'
import { awardRace, type RewardSummary } from './game/progression'
import { isGameMode, type GameMode } from './game/modes'
import { isDifficulty, type Difficulty } from './game/difficulty'
import { TRACKS, type TrackId } from './game/track-data'
import type { KartProfileId } from './game/kartModel'
import type { DriverModels } from './game/animated-rider'
import { tuning } from './game/tuning'
import { TouchControls } from './ui/touch'
import { Ui } from './ui/ui'
import { mountAppShell } from './ui/app-shell'
import { CoopClient, readRoomCodeFromUrl, type CoopRoom } from './net/coop-client'
import { emoteProfileFor } from './game/cute-pets'
import { normalizeVfxLoadout, type VfxLoadout } from './game/epic-vfx'

const ROSTER_IDS = ['tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat', 'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian'] as const
const KART_IDS: KartProfileId[] = ['speed', 'monster', 'rocket', 'sports', 'legendary', 'master']
const DEFAULT_TRACK: TrackId = 'pet-city'
const DEFAULT_KART: KartProfileId = 'sports'
const TRACK_ENVIRONMENT_FILES: Partial<Record<TrackId, string>> = {
  'dog-park': '/models/maps/scandinavia-mountains.glb',
}
const KART_MODEL_FILES: Record<KartProfileId, { file: string; baseScale: number; madKart?: boolean }> = {
  speed: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
  monster: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
  rocket: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
  sports: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
  legendary: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
  master: { file: '/models/karts/mad-kart.glb', baseScale: 1.62, madKart: true },
}
type Selection = { characterId: string; kartId: KartProfileId; trackId: TrackId; mode: GameMode }
type Championship = { active: boolean; round: number; points: number; currentPoints: number; tracks: TrackId[] }

async function boot(): Promise<void> {
  mountAppShell()
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  const firstRun = safeGet(SAVE_KEY) === null
  const save = new SaveStore()
  const i18n = new I18n(resolveLocale(save.data.locale, navigator.languages))
  const input = new Input()
  const audio = new Audio()
  let game: Game | undefined
  let ui!: Ui
  let loop!: GameLoop
  let renderer: InstanceType<(typeof import('./engine/renderer'))['Renderer']> | undefined
  let latestReward: (RewardSummary & { championshipRound?: number; championshipPoints?: number }) | undefined
  const championship: Championship = { active: false, round: 0, points: 0, currentPoints: 0, tracks: [] }
  const initialCharacter = ROSTER_IDS.includes(save.data.character as (typeof ROSTER_IDS)[number]) && save.data.unlockedCharacterIds.includes(save.data.character)
    ? save.data.character
    : ROSTER_IDS.find(id => save.data.unlockedCharacterIds.includes(id)) ?? 'tiger'
  const selection: Selection = {
    characterId: initialCharacter,
    kartId: KART_IDS.includes(save.data.equippedKartId as KartProfileId) && save.data.unlockedKartIds.includes(save.data.equippedKartId) ? save.data.equippedKartId as KartProfileId : DEFAULT_KART,
    trackId: TRACKS.some(t => t.id === save.data.equippedTrackId) && save.data.unlockedTrackIds.includes(save.data.equippedTrackId) ? save.data.equippedTrackId as TrackId : DEFAULT_TRACK,
    mode: 'quick-race',
  }

  const applySettings = (data: SaveData) => {
    audio.setVolumes(data.musicVolume, data.sfxVolume, data.muted)
    input.autoThrottle = data.autoGas
    if (game) {
      game.reducedMotion = data.reducedMotion
      game.sensitivity = data.sensitivity
      game.setQuality(data.quality)
    }
  }

  let driverModels: DriverModels | undefined
  let loadTrackEnvironment: (trackId: TrackId) => Promise<void> = async () => undefined
  let coop!: CoopClient

  const activeLoadout = (): VfxLoadout => normalizeVfxLoadout(save.data.equippedVfxLoadout, save.data.equippedVfxId)
  const activeVfxId = (charId = selection.characterId) => save.data.equippedVfxId || activeLoadout().anime || emoteProfileFor(charId).defaultVfxId

  const makeHooks = (): GameHooks => ({
    banner: (kind, vars) => ui.banner(kind, vars),
    countdown: (n: number) => ui.countdown(n),
    hurt: (kind: 'bee' | 'taffy' | 'blocked') => ui.hurt(kind),
    hint: hint => ui.hint(hint),
    placeChange: (up: boolean) => ui.placeChange(up),
    itemReady: (kind: import('./game/config').ItemKind) => ui.itemReady(kind),
    toast: (key: string, vars?: Record<string, string | number>) => ui.toast(key, vars),
    replayEnded: () => ui.show('results'),
    coopRaceEvent: (kind, extra) => {
      if (coop?.inRoom) coop.sendRaceEvent(kind, extra)
    },
    finished: (result: RaceResult) => {
      latestReward = awardRace(save, result, result.mode)
      if (championship.active && result.mode === 'championship') {
        championship.points -= championship.currentPoints
        championship.currentPoints = Math.max(0, 9 - result.place)
        championship.points += championship.currentPoints
        latestReward = { ...latestReward, championshipRound: championship.round, championshipPoints: championship.points }
      }
      ui.showResults(result, latestReward.personalBest ?? false)
    },
  })

  const updateDebugHook = () => {
    ;(window as unknown as { __game: unknown }).__game = { get game() { return game }, ui, input, save, coop }
  }

  const createGame = (trackId: TrackId): Game => {
    if (!renderer) throw new Error('Renderer is not ready')
    game?.dispose()
    const { Game: GameClass } = gameModule
    game = new GameClass(renderer, input, audio, makeHooks(), save.data.quality, trackId, driverModels)
    game.reducedMotion = save.data.reducedMotion
    game.sensitivity = save.data.sensitivity
    game.setEquippedVfx(save.data.equippedVfxId ?? '')
    game.setVfxLoadout(save.data.equippedVfxLoadout, save.data.equippedVfxId)
    game.setStuntPrefs(save.data.equippedStuntId, save.data.stuntAutoCycle ?? true)
    game.setEquippedEmote(save.data.equippedEmoteId)
    if (coop?.room) game.setCoopSession(coop.room, coop.clientId)
    ui.setTrackOutline(game.track.outline(4))
    updateDebugHook()
    return game
  }

  const ensureTrack = async (trackId: TrackId) => {
    selection.trackId = trackId
    await loadTrackEnvironment(trackId)
    if (selection.trackId !== trackId) return
    if (!game || game.track.trackId !== trackId) createGame(trackId)
    game?.showSelect(selection.characterId, selection.kartId, save.data.garageCustomization)
  }

  const startChampionship = (trackId: TrackId) => {
    const owned = TRACKS.map(track => track.id).filter(id => save.data.unlockedTrackIds.includes(id))
    const choices = owned.length ? owned : [DEFAULT_TRACK]
    const start = Math.max(0, choices.indexOf(trackId))
    championship.tracks = [...choices.slice(start), ...choices.slice(0, start)]
    championship.active = true
    championship.round = 1
    championship.points = 0
    championship.currentPoints = 0
  }

  const beginRace = async (characterId: string, kartId: string, trackId: string, modeId: string, difficultyId: string = 'easy') => {
    const mode = isGameMode(modeId) ? modeId : 'quick-race'
    const difficulty: Difficulty = isDifficulty(difficultyId) ? difficultyId : 'easy'
    const character = ROSTER_IDS.includes(characterId as (typeof ROSTER_IDS)[number]) ? characterId : 'tiger'
    const kart = KART_IDS.includes(kartId as KartProfileId) ? kartId as KartProfileId : DEFAULT_KART
    const track = TRACKS.some(t => t.id === trackId) ? trackId as TrackId : DEFAULT_TRACK
    if (mode === 'championship' && !championship.active) startChampionship(track)
    else if (mode !== 'championship') championship.active = false
    selection.characterId = character
    selection.kartId = kart
    selection.trackId = mode === 'championship' ? (championship.tracks[championship.round - 1] ?? track) : track
    selection.mode = mode
    save.update({ character, equippedKartId: kart, equippedTrackId: selection.trackId })
    await loadTrackEnvironment(selection.trackId)
    if (!game || game.track.trackId !== selection.trackId) createGame(selection.trackId)
    if (!game) return
    tuning.activate('run')
    audio.unlock()
    const tutorial = !save.data.tutorialDone
    ui.resetHud()
    ui.showTutorial(tutorial)
    game.startRace(character, tutorial, kart, mode, save.data.garageCustomization, difficulty)
    if (tutorial) save.update({ tutorialDone: true })
    ui.show('hud')
    ui.showIntroCard(character)
    input.clearPresses()
    loop.resetAccumulator()
    updateDebugHook()
  }

  const pause = () => {
    if (game?.mode !== 'playing') return
    game.pause()
    ui.show('pause')
  }
  const resume = () => {
    if (game?.mode !== 'paused') return
    game.resume()
    ui.show((game.mode as string) === 'ended' ? 'results' : 'hud')
    input.clearPresses()
    loop.resetAccumulator()
  }
  const toTitle = () => {
    championship.active = false
    game?.toTitle()
    ui.show('title')
  }

  const beginCoopRace = async (room: CoopRoom) => {
    const me = room.players.find(p => p.clientId === coop.clientId)
    const charId = me?.characterId ?? selection.characterId
    const kartId = me?.kartId ?? selection.kartId
    const trackId = room.trackId
    const difficulty = room.difficulty ?? 'easy'
    await loadTrackEnvironment(TRACKS.some(t => t.id === trackId) ? trackId as TrackId : DEFAULT_TRACK)
    if (game) game.setCoopSession(room, coop.clientId)
    await beginRace(charId, kartId, trackId, 'coop', difficulty)
    game?.setCoopSession(room, coop.clientId)
  }

  coop = new CoopClient({
    onConnectionChange: connected => ui?.setCoopConnection(connected),
    onRoomState: room => {
      ui?.setCoopRoom(room)
      game?.setCoopSession(room, coop.clientId)
    },
    onRaceStarted: room => {
      void beginCoopRace(room)
    },
    onPose: pose => game?.applyRemotePose(pose),
    onRaceEvent: ev => game?.applyRemoteEvent(ev),
    onSticker: ev => ui?.pushCoopSticker(ev),
    onNotice: (text, isError) => ui?.setCoopNotice(text, !!isError),
  })

  ui = new Ui(document.getElementById('ui')!, i18n, save, audio, input, {
    selectMode: mode => { selection.mode = isGameMode(mode) ? mode : 'quick-race' },
    selectChanged: id => {
      selection.characterId = id
      game?.showSelect(id, selection.kartId, save.data.garageCustomization)
    },
    selectKart: id => {
      if (KART_IDS.includes(id as KartProfileId)) selection.kartId = id as KartProfileId
      game?.showSelect(selection.characterId, selection.kartId, save.data.garageCustomization)
    },
    selectTrack: id => {
      if (TRACKS.some(t => t.id === id)) ensureTrack(id as TrackId)
    },
    selectVfx: vfxId => {
      game?.setEquippedVfx(vfxId)
      if (coop.inRoom) coop.update({ vfxId: vfxId || activeVfxId() })
    },
    selectVfxLoadout: (loadout, headlineVfxId) => {
      game?.setVfxLoadout(loadout, headlineVfxId)
      if (headlineVfxId) game?.setEquippedVfx(headlineVfxId)
      if (coop.inRoom) coop.update({ vfxId: headlineVfxId || loadout.anime })
    },
    selectStunt: (stuntId, autoCycle) => {
      game?.setStuntPrefs(stuntId, autoCycle)
    },
    selectEmote: emoteId => {
      game?.setEquippedEmote(emoteId)
    },
    previewEmote: emoteId => {
      game?.previewShowroomEmote(emoteId)
    },
    previewStunt: stuntId => {
      game?.previewShowroomStunt(stuntId)
    },
    previewVfx: vfxId => {
      game?.previewShowroomVfx(vfxId)
    },
    triggerPower: () => game?.triggerPlayerPower(),
    triggerSkill: slot => game?.triggerPlayerSkill(slot),
    triggerStunt: stuntId => game?.triggerPlayerStunt(stuntId),
    triggerUltimate: () => game?.triggerPlayerUltimate(),
    triggerEmote: emoteId => game?.triggerPlayerEmote(emoteId),
    openCoop: prefillCode => {
      if (prefillCode) ui.setCoopPrefillCode(prefillCode)
      coop.connect()
      if (coop.inRoom && coop.isHost && coop.room?.status === 'racing') {
        coop.update({ status: 'lobby' })
      }
      if (game && game.mode !== 'title' && game.mode !== 'select') {
        game.toTitle()
      }
    },
    coopCreate: ({ name, subMode }) => {
      coop.connect()
      coop.createRoom({
        name,
        characterId: selection.characterId,
        kartId: selection.kartId,
        vfxId: activeVfxId(),
        trackId: selection.trackId,
        difficulty: 'easy',
        subMode,
      })
    },
    coopJoin: (code, name) => {
      if (!code || code.length < 4) {
        ui.setCoopNotice('Please enter a valid Room Code.', true)
        return
      }
      coop.connect()
      coop.joinRoom(code, {
        name,
        characterId: selection.characterId,
        kartId: selection.kartId,
        vfxId: activeVfxId(),
      })
    },
    coopLeave: () => {
      coop.leaveRoom()
      game?.setCoopSession(null, coop.clientId)
      ui.setCoopNotice('Left the room.')
    },
    coopToggleReady: () => {
      const me = coop.room?.players.find(p => p.clientId === coop.clientId)
      if (me) coop.update({ ready: !me.ready })
    },
    coopUpdate: patch => {
      if (patch.characterId && !save.data.equippedVfxId) {
        coop.update({ ...patch, vfxId: emoteProfileFor(patch.characterId).defaultVfxId })
      } else {
        coop.update(patch)
      }
    },
    coopStart: () => coop.startRace(),
    coopSticker: sticker => coop.sendSticker(sticker),
    coopShareUrl: () => coop.shareUrl(),
    coopWifiUrl: () => coop.wifiShareUrl(),
    coopClientId: () => coop.clientId,
    startRace: (characterId, kartId, trackId, mode, difficulty) => {
      if (mode !== 'coop') game?.setCoopSession(null, coop.clientId)
      void beginRace(characterId, kartId, trackId, mode, difficulty)
    },
    backToTitle: toTitle,
    pause,
    resume,
    restart: () => {
      if (selection.mode === 'coop' && coop.room && coop.isHost) {
        coop.startRace()
      } else {
        void beginRace(selection.characterId, selection.kartId, selection.trackId, selection.mode)
      }
    },
    quit: toTitle,
    again: () => {
      if (selection.mode === 'coop' && coop.room && coop.isHost) {
        coop.startRace()
      } else {
        void beginRace(selection.characterId, selection.kartId, selection.trackId, selection.mode)
      }
    },
    replay: () => {
      ui.show('hud')
      game?.startReplay()
    },
    change: () => {
      championship.active = false
      game?.toTitle()
      game?.showSelect(selection.characterId, selection.kartId, save.data.garageCustomization)
    },
    skipIntro: () => game?.skipIntro(),
    settings: patch => {
      const qualityChanged = patch.quality !== undefined && patch.quality !== save.data.quality
      save.update(patch)
      applySettings(save.data)
      if (patch.locale) i18n.set(patch.locale)
      if (qualityChanged) game?.setQuality(save.data.quality)
      if (patch.garageCustomization) game?.showSelect(selection.characterId, selection.kartId, patch.garageCustomization)
    },
    rewards: () => {
      ui.showRewards(latestReward ?? { xp: 0, level: save.data.level, newAchievements: [] })
    },
    continueChampionship: () => {
      if (!championship.active || championship.round >= 3) {
        championship.active = false
        ui.show('title')
        return
      }
      championship.round += 1
      championship.currentPoints = 0
      const nextTrack = championship.tracks[(championship.round - 1) % championship.tracks.length] ?? DEFAULT_TRACK
      void beginRace(selection.characterId, selection.kartId, nextTrack, 'championship')
    },
  })
  ui.show('boot')
  const faviconPath = (assetLock.assets as Record<string, { path: string }>)['assets/share/favicon.png']?.path
  if (faviconPath) ui.setBootMark(faviconPath)
  applySettings(save.data)

  let loaded = 0
  const trackProgress = <T>(promise: Promise<T>): Promise<T> => promise.then(value => {
    ui.setBootProgress(0.08 + (++loaded / 5) * 0.56)
    return value
  })
  ui.setBootProgress(0.08)
  const [loadedGame, { Renderer, suggestQuality }, physics, { renderPortraits, setKartKitTemplates }, assetSystem, kitModule] = await Promise.all([
    trackProgress(import('./game/game')),
    trackProgress(import('./engine/renderer')),
    trackProgress(import('./engine/physics')),
    trackProgress(import('./game/kartModel')),
    trackProgress(import('./engine/assets')),
    trackProgress(import('./game/kit')),
    document.fonts.ready,
  ])
  gameModule = loadedGame
  await physics.initPhysics()
  if (firstRun) {
    save.update({ quality: suggestQuality() })
    ui.refreshSettings()
  }
  renderer = new Renderer(canvas, save.data.quality)
  const assetLoader = new assetSystem.Assets()
  const environmentLoads = new Map<TrackId, Promise<void>>()
  loadTrackEnvironment = trackId => {
    const file = TRACK_ENVIRONMENT_FILES[trackId]
    if (!file) return Promise.resolve()
    const pending = environmentLoads.get(trackId)
    if (pending) return pending
    const promise = (async () => {
      try {
        const model = await assetLoader.gltf(file)
        const { setTrackEnvironment } = await import('./game/scenery')
        setTrackEnvironment(trackId, model.scene)
      } catch (error) {
        console.warn(`Map asset unavailable for ${trackId}; using the custom course environment.`, error)
      }
    })()
    environmentLoads.set(trackId, promise)
    return promise
  }
  // Cute racing cat and dog character models, plus Kenney nature, mega-nature, racing props & trees.
  const [catResult, dogResult, natureResults, megaResults, racingResults, trees] = await Promise.all([
    assetLoader.gltf('/models/drivers/mount-cat-cute.glb').then(
      value => ({ status: 'fulfilled' as const, value }),
      reason => ({ status: 'rejected' as const, reason }),
    ),
    assetLoader.gltf('/models/drivers/mount-dog-cute.glb').then(
      value => ({ status: 'fulfilled' as const, value }),
      reason => ({ status: 'rejected' as const, reason }),
    ),
    Promise.allSettled(kitModule.NATURE_MODELS.map(name => assetLoader.gltf(`/models/nature/${name}.glb`))),
    Promise.allSettled(kitModule.MEGA_MODELS.map(name => assetLoader.gltf(`/models/nature-mega/${name}.gltf`))),
    Promise.allSettled(kitModule.RACING_MODELS.map(name => assetLoader.gltf(`/models/racing/${name}.glb`))),
    kitModule.loadStylizedTrees(),
  ])
  if (catResult.status === 'fulfilled' && dogResult.status === 'fulfilled') {
    driverModels = {
      cat: { scene: catResult.value.scene, animations: catResult.value.animations },
      dog: { scene: dogResult.value.scene, animations: dogResult.value.animations },
    }
  } else {
    console.warn('Driver models unavailable; using procedural rider fallback.', catResult.status === 'rejected' ? catResult.reason : dogResult.status === 'rejected' ? dogResult.reason : undefined)
  }
  const loadedModels = (names: readonly string[], results: PromiseSettledResult<{ scene: import('three').Object3D }>[]) => {
    const out: Record<string, import('three').Object3D> = {}
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') out[names[i]] = result.value.scene
      else console.warn(`Model "${names[i]}" unavailable; skipped.`, result.reason)
    })
    return out
  }
  const { setNatureKit, setRacingKit } = await import('./game/scenery')
  const mega = Object.fromEntries(Object.entries(loadedModels(kitModule.MEGA_MODELS, megaResults)).map(([name, scene]) => [`mega-${name}`, scene]))
  setNatureKit({ ...loadedModels(kitModule.NATURE_MODELS, natureResults), ...trees, ...mega })
  setRacingKit(loadedModels(kitModule.RACING_MODELS, racingResults))

  // Load each kart class's own GLB model from public/models/karts/.
  const kartKits: Record<string, import('three').Object3D> = {}
  const kartResults = await Promise.allSettled(
    KART_IDS.map(async id => {
      const cfg = KART_MODEL_FILES[id]
      const gltf = await assetLoader.gltf(cfg.file)
      gltf.scene.userData.baseScale = cfg.baseScale
      gltf.scene.userData.madKart = !!cfg.madKart
      gltf.scene.userData.kenneyKart = !cfg.madKart
      return { id, scene: gltf.scene }
    }),
  )
  for (const res of kartResults) {
    if (res.status === 'fulfilled') kartKits[res.value.id] = res.value.scene
    else console.warn('Kart GLB unavailable; falling back to procedural kart.', res.reason)
  }
  setKartKitTemplates(kartKits)
  const riders = await import('./game/animated-rider')
  const roster = (await import('./game/characters')).CAT_DOG_ROSTER
  ui.setPortraits(renderPortraits(renderer.gl, roster, 160, racer => {
    const asset = riders.driverFor(driverModels, racer)
    const rider = asset ? riders.makeAnimatedRider(racer, asset) : riders.makeChibiRider(racer)
    return rider?.root
  }))
  ui.setBootProgress(0.98)
  await loadTrackEnvironment(selection.trackId)
  createGame(selection.trackId)
  applySettings(save.data)

  let stepped = false
  loop = new GameLoop({
    step: dt => {
      input.update()
      if (input.consume('pause')) {
        if (game?.mode === 'playing' && ui.screen === 'hud') pause()
        else if (game?.mode === 'paused' && ui.screen === 'pause') resume()
      }
      game?.step(dt)
      if (game?.mode === 'playing' && game.raceMode === 'coop' && coop.inRoom) {
        const snap = game.playerPoseSnapshot()
        if (snap) coop.sendPose(snap)
      }
      stepped = true
    },
    render: (alpha, frameSeconds) => {
      // While paused there are no fixed steps, so poll here to allow resume.
      if (loop.paused) {
        input.update()
        if (input.consume('pause') && game?.mode === 'paused' && ui.screen === 'pause') resume()
      }
      ui.frame(frameSeconds)
      loop.paused = game?.mode === 'paused'
      game?.render(alpha, frameSeconds)
      if (ui.screen === 'hud' && game?.player) ui.updateHud(game.hud(), frameSeconds)
      if (stepped) {
        input.clearPresses()
        stepped = false
      }
    },
    afterDraw: renderer.isSoftwareGl ? () => renderer!.waitSoftwareFrame() : undefined,
  })
  loop.start()

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  const unlockMusic = () => {
    if (audio.running) return
    audio.unlock()
    if (game?.mode === 'title' || game?.mode === 'select') game.playTitleMusic()
  }
  window.addEventListener('pointerdown', unlockMusic)
  window.addEventListener('keydown', unlockMusic)
  new TouchControls(document.getElementById('ui')!, input, i18n, () => ui.screen === 'hud' && game?.mode === 'playing')
  ui.setBootProgress(1)
  const inviteCode = readRoomCodeFromUrl()
  window.setTimeout(() => {
    if (inviteCode) {
      ui.setCoopPrefillCode(inviteCode)
      coop.connect()
      ui.show('coop')
    } else {
      ui.show('title')
    }
  }, 200)
  updateDebugHook()
}

let gameModule: typeof import('./game/game')

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

boot().catch(err => {
  console.error(err)
  const el = document.getElementById('ui')
  if (el) {
    el.innerHTML = `<div class="fatal"><div><p>Failed to start: ${String((err as Error)?.message ?? err).replace(/[<>&]/g, '')}</p><button class="btn btn-primary" type="button">Retry</button></div></div>`
    el.querySelector('button')?.addEventListener('click', () => window.location.reload())
  }
})
