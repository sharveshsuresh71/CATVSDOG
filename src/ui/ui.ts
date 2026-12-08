import type { Audio } from '../engine/audio'
import type { I18n } from '../engine/i18n'
import type { ChordKind, Input } from '../engine/input'
import { insertEntry, type Locale, type Quality, type SaveData, type SaveStore } from '../engine/save'
import { characterById } from '../game/characters'
import { ITEM_KINDS, type ItemKind } from '../game/config'
import { DIFFICULTIES, DIFFICULTY_PROFILES, rivalsFor, type Difficulty } from '../game/difficulty'
import type { Hint, HudState, RaceResult } from '../game/game'
import { formatTime, ordinalSuffix } from '../game/rules'
import { ICON, ITEM_ICONS, PAD_GLYPH, keyCap } from './icons'
import { CHARACTER_THEMES } from '../game/themes'
import { ANIMAL_TRAITS, powerFor } from '../game/powers'
import { emoteProfileFor } from '../game/cute-pets'
import {
  EPIC_VFX_CATALOG,
  VFX_CATEGORIES,
  VFX_CATEGORY_META,
  normalizeVfxLoadout,
  randomVfxLoadout,
  skillBonusFor,
  vfxById,
  type VfxCategory,
  type VfxLoadout,
} from '../game/epic-vfx'
import {
  EMOTE_CATALOG,
  STUNT_CATALOG,
  STUNT_CATEGORIES,
  STUNT_CATEGORY_KEY,
  STUNT_CATEGORY_LABEL,
  emoteById,
  emoteKeyHint,
  emoteKeyParts,
  stuntById,
  stuntKeyHint,
  stuntKeyParts,
  stuntsInCategory,
  type StuntCategory,
} from '../game/stunts'
import type { CoopRoom, CoopStickerEvent, CoopSubMode } from '../net/coop-client'

export type Screen = 'boot' | 'title' | 'select' | 'coop' | 'hud' | 'pause' | 'settings' | 'leaderboard' | 'results' | 'garage' | 'achievements' | 'rewards'

export type UiActions = {
  selectMode(mode: string): void
  selectChanged(id: string): void
  selectKart(id: string): void
  selectTrack(id: string): void
  selectVfx(vfxId: string): void
  selectVfxLoadout(loadout: VfxLoadout, headlineVfxId?: string): void
  selectStunt(stuntId?: string, autoCycle?: boolean): void
  selectEmote(emoteId: string): void
  previewEmote(emoteId?: string): void
  previewStunt(stuntId: string): void
  previewVfx(vfxId: string): void
  triggerPower(): void
  triggerSkill(slot: number): void
  triggerStunt(stuntId?: string): void
  triggerUltimate(): void
  triggerEmote(emoteId?: string): void
  openCoop(prefillCode?: string): void
  coopCreate(opts: { name: string; subMode: CoopSubMode }): void
  coopJoin(code: string, name: string): void
  coopLeave(): void
  coopToggleReady(): void
  coopUpdate(patch: Partial<{ name: string; characterId: string; kartId: string; vfxId: string; trackId: string; difficulty: string; subMode: CoopSubMode }>): void
  coopStart(): void
  coopSticker(sticker: string): void
  coopShareUrl(): string
  coopWifiUrl(): string | null
  coopClientId(): string
  startRace(characterId: string, kartId: string, trackId: string, mode: string, difficulty?: string): void
  backToTitle(): void
  pause(): void
  resume(): void
  restart(): void
  quit(): void
  again(): void
  replay(): void
  change(): void
  skipIntro(): void
  settings(patch: Partial<SaveData>): void
  rewards(): void
  continueChampionship?(): void
}

export type RewardSummary = { xp: number; level: number; newAchievements: string[]; personalBest?: boolean; championshipRound?: number; championshipPoints?: number }

type Outline = { main: [number, number][]; short: [number, number][] }

const h = (html: string): HTMLElement => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild as HTMLElement
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const MODES = ['quick-race', 'coop', 'championship', 'time-trial', 'cat-vs-dog', 'elimination', 'practice'] as const
const CHARACTERS = ['tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat', 'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian'] as const
const KARTS = ['speed', 'monster', 'rocket', 'sports', 'legendary', 'master'] as const
const TRACKS = ['pet-city', 'dog-park', 'cat-kingdom', 'candy-island', 'jungle-chaos', 'volcano-rush'] as const
const ACHIEVEMENTS = ['first-race', 'podium', 'first-win', 'veteran', 'time-trial', 'cat-dog-rivalry', 'champion', 'level-five'] as const
const STICKER_MAP: Record<string, string> = { wave: '👋', fire: '🔥', flag: '🏁', cat: '😺', dog: '🐶', heart: '💖', star: '⭐', zap: '⚡' }

export class Ui {
  screen: Screen = 'boot'
  private readonly root: HTMLElement
  private readonly screens = new Map<Screen, HTMLElement>()
  private portraits = new Map<string, string>()
  private selected: string
  private selectedMode = 'quick-race'
  private difficulty: Difficulty = 'easy'
  private stage: 'mode' | 'character' | 'kart' | 'track' = 'mode'
  private selectedKart: string
  private selectedTrack: string
  private vfxFilter: 'all' | VfxCategory = 'marvel'
  private loadoutPanel: 'skills' | 'stunts' | 'emotes' = 'skills'
  private stuntFilter: 'all' | StuntCategory = 'all'
  private hudDrawer: 'closed' | 'stunts' | 'emotes' = 'closed'
  private hudStuntFilter: 'all' | StuntCategory = 'all'
  private keyGuideOpen = false
  private lastChordShown: ChordKind | null = null
  private skillBarBuilt = false
  private coopRoom: CoopRoom | null = null
  private coopConnected = false
  private coopNotice = ''
  private coopNoticeError = false
  private coopPrefillCode = ''
  private coopSubMode: CoopSubMode = 'coop-team'
  private coopFeed: string[] = []
  private previewId = ''
  private rewardSummary?: RewardSummary
  private settingsReturn: Screen = 'title'
  private outline?: Outline
  private mapBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }
  private mapCanvas!: HTMLCanvasElement
  private mapBase?: HTMLCanvasElement
  private navCooldown = 0
  private rouletteTimer = 0
  private introTimer = 0
  private rouletteIndex = 0
  private lastPlace = 0
  private hintKey: Hint = 'none'
  private toastTimer = 0
  private result?: RaceResult
  private personalBest = false
  private resultSaved = false
  private tutorialShown = false
  private lastHud?: HudState

  constructor(
    root: HTMLElement,
    private readonly i18n: I18n,
    private readonly save: SaveStore,
    private readonly audio: Audio,
    private readonly input: Input,
    private readonly actions: UiActions,
  ) {
    this.root = root
    this.selected = CHARACTERS.includes(save.data.character as typeof CHARACTERS[number]) && save.data.unlockedCharacterIds.includes(save.data.character)
      ? save.data.character
      : (CHARACTERS.find(id => save.data.unlockedCharacterIds.includes(id)) ?? 'tiger')
    // Migrate every existing save to the new no-currency model: all racers, karts and maps are free.
    save.update({
      unlockedCharacterIds: [...new Set([...save.data.unlockedCharacterIds, ...CHARACTERS])],
      unlockedKartIds: [...new Set([...save.data.unlockedKartIds, ...KARTS])],
      unlockedTrackIds: [...new Set([...save.data.unlockedTrackIds, ...TRACKS])],
    })
    this.selectedKart = save.data.unlockedKartIds.includes(save.data.equippedKartId) ? save.data.equippedKartId : (save.data.unlockedKartIds[0] ?? 'sports')
    this.selectedTrack = save.data.unlockedTrackIds.includes(save.data.equippedTrackId) ? save.data.equippedTrackId : (save.data.unlockedTrackIds[0] ?? 'pet-city')
    this.build()
    i18n.onChange(() => this.relabel())
    window.addEventListener('keydown', e => {
      this.onGlobalKey(e)
      this.onKey(e)
      this.syncChordBar()
    })
    window.addEventListener('keyup', () => this.syncChordBar())
    window.addEventListener('blur', () => this.syncChordBar())
    this.root.addEventListener('pointerover', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-nav]')
      if (el && el !== document.activeElement && this.current().contains(el) && !(el instanceof HTMLInputElement && el.type === 'text')) el.focus({ preventScroll: true })
    })
  }

  private t(key: string, vars?: Record<string, string | number>): string {
    return this.i18n.t(key, vars)
  }

  // ─── structure ───────────────────────────────────────────────────

  private build(): void {
    this.root.innerHTML = ''
    const add = (name: Screen, el: HTMLElement) => {
      el.classList.add('screen', `screen-${name}`)
      el.dataset.screen = name
      this.screens.set(name, el)
      this.root.appendChild(el)
    }
    add('boot', h(`<section><img class="boot-mark" data-boot-mark alt="" hidden><div class="logo boot-logo"><span class="logo-main" data-i18n="game.title"></span></div><div class="boot-bar"><i></i></div><p class="boot-label" data-i18n="boot.loading"></p></section>`))
    add(
      'title',
      h(`<section>
        <div class="title-wrap">
          <div class="logo"><span class="logo-kicker" data-i18n="game.subtitle"></span><span class="logo-main" data-i18n="game.title"></span></div>
          <p class="tagline" data-i18n="game.tagline"></p>
          <nav class="menu">
            <button class="btn btn-primary btn-big" data-nav data-act="race">${ICON.flag}<span data-i18n="menu.race"></span></button>
            <button class="btn btn-coop" data-nav data-act="open-coop"><span>🤝</span><span data-i18n="menu.coop"></span></button>
            <button class="btn" data-nav data-act="garage">${ICON.gear}<span data-i18n="garage.title"></span></button>
            <button class="btn" data-nav data-act="achievements">${ICON.trophy}<span data-i18n="achievement.title"></span></button>
            <button class="btn" data-nav data-act="leaderboard">${ICON.trophy}<span data-i18n="menu.leaderboard"></span></button>
            <button class="btn" data-nav data-act="settings">${ICON.gear}<span data-i18n="menu.settings"></span></button>
            <button class="btn btn-guide" data-nav data-act="toggle-key-guide"><span>⌨️</span><span>Keys Guide (H)</span></button>
          </nav>
          <div class="title-controls-bar" aria-label="Game controls and superpower keys">
            <span><kbd>WASD</kbd> Drive</span>
            <span><kbd>SPACE</kbd> Drift</span>
            <span><kbd>SHIFT</kbd> Nitro</span>
            <span><kbd>E</kbd> Item</span>
            <span class="hi-power"><kbd>Q</kbd> Pet Power</span>
            <span class="hi-vfx"><kbd>1–5</kbd>/<kbd>F</kbd> 5 Skills</span>
            <span class="hi-stunt"><kbd>T/Y/U/B/V</kbd>+<kbd>1–6</kbd> 30 Stunts · <kbd>Z</kbd> Auto</span>
            <span class="hi-emote"><kbd>X</kbd>+<kbd>1–0</kbd> 10 Emotes</span>
            <span class="hi-guide"><kbd>H</kbd> Guide</span>
          </div>
          <p class="best" data-best></p>
        </div>
        <footer class="prompts" data-prompts></footer>
        <p class="credits" data-i18n="credits.fonts"></p>
      </section>`),
    )
    add(
      'select',
      h(`<section>
        <div class="select-left panel">
          <h2 class="panel-title" data-stage-title></h2>
          <div class="cards" data-cards></div>
          <p class="select-hint" data-select-hint></p>
        </div>
        <div class="select-info panel" data-info></div>
        <div class="select-actions">
          <button class="btn" data-nav data-act="back"><span data-i18n="menu.back"></span></button>
          <button class="btn btn-primary btn-big" data-nav data-act="next">${ICON.flag}<span data-next-label></span></button>
        </div>
      </section>`),
    )
    add('coop', h(`<section><div class="panel modal coop-modal" data-coop></div></section>`))
    add(
      'hud',
      h(`<section>
        <div class="speedlines" data-speedlines></div>
        <div class="vignette" data-vignette></div>
        <div class="hud-tl">
          <div class="place" data-place><b data-place-num>1</b><span data-place-suf></span></div>
          <div class="lapbox"><span class="lap-label" data-i18n="hud.lap"></span><b data-lap>1/2</b></div>
          <div class="timebox" data-time>0:00.00</div>
        </div>
        <div class="intro-card" data-intro hidden></div>
        <div class="hud-tr">
          <div class="itemslot" data-itemslot><div class="item-icon" data-item-icon></div></div>
          <div class="item-name" data-item-name></div>
          <div class="item-key" data-item-key></div>
          <button type="button" class="power-slot" data-power data-act="hud-power" hidden><span class="power-name" data-power-name></span><i class="power-bar"><b data-power-fill></b></i><span class="power-key" data-power-key></span></button>
          <button type="button" class="power-slot ultimate-slot" data-ultimate data-act="hud-ultimate" hidden><span class="power-name" data-ultimate-name></span><i class="power-bar"><b data-ultimate-fill></b></i><span class="power-key" data-ultimate-key></span></button>
          <button type="button" class="power-slot emote-slot" data-emote data-act="hud-emote" hidden><span class="power-name" data-emote-name></span><span class="power-key" data-emote-key>X · EMOTE</span></button>
        </div>
        <button class="pausebtn" data-act="pause" data-i18n-aria="menu.pause" aria-label="pause">${ICON.pause}</button>
        <aside class="stunt-col" data-stunt-col aria-label="Stunt and Emote Column" hidden>
          <button type="button" class="stunt-fire" data-stunt-fire data-act="hud-stunt">
            <span class="sf-top"><kbd data-stunt-key>T+1</kbd><b data-stunt-score>0 PTS</b><small data-stunt-count>0/30</small></span>
            <span class="sf-name" data-stunt-name>🔄 #1 Classic Backflip</span>
            <i class="sf-bar"><b data-stunt-fill></b></i>
          </button>
          <div class="stunt-col-toggles">
            <button type="button" class="sc-toggle" data-sc-tab="stunts" data-act="hud-drawer" data-tab="stunts">🤸 30</button>
            <button type="button" class="sc-toggle" data-sc-tab="emotes" data-act="hud-drawer" data-tab="emotes">💖 10</button>
            <button type="button" class="sc-toggle sc-guide" data-act="toggle-key-guide" title="Open Full Keyboard Guide (H)">⌨️ H</button>
          </div>
          <div class="stunt-drawer" data-stunt-drawer hidden></div>
        </aside>
        <div class="hud-bl"><canvas class="minimap" data-minimap width="220" height="220"></canvas></div>
        <div class="hud-br"><b data-speed>0</b><span data-i18n="hud.speedUnit"></span></div>
        <div class="nitro-meter"><span data-i18n="hud.nitro"></span><i><b data-nitro-fill></b></i><kbd class="nitro-keys">Shift / N</kbd></div>
        <div class="hud-team-score" data-team-score hidden></div>
        <div class="skill-bar" data-skill-bar aria-label="5 equipped universe skills" hidden></div>
        <div class="drift" data-drift><i></i><i></i><i></i></div>
        <div class="warn" data-warn></div>
        <div class="center"><div class="count" data-count></div><div class="banner" data-banner></div></div>
        <div class="toast" data-toast></div>
        <div class="hint" data-hint></div>
        <div class="tutorial panel" data-tutorial></div>
        <div class="skip" data-skip></div>
      </section>`),
    )
    add(
      'pause',
      h(`<section><div class="panel modal">
        <h2 class="panel-title big" data-i18n="menu.paused"></h2>
        <nav class="menu">
          <button class="btn btn-primary" data-nav data-act="resume"><span data-i18n="menu.resume"></span></button>
          <button class="btn" data-nav data-act="restart"><span data-i18n="menu.restart"></span></button>
          <button class="btn" data-nav data-act="toggle-key-guide"><span>⌨️ Keys Guide (H)</span></button>
          <button class="btn" data-nav data-act="settings"><span data-i18n="menu.settings"></span></button>
          <button class="btn" data-nav data-act="quit"><span data-i18n="menu.quit"></span></button>
        </nav></div></section>`),
    )
    add('settings', h(`<section><div class="panel modal wide" data-settings></div></section>`))
    add('leaderboard', h(`<section><div class="panel modal wide"><h2 class="panel-title" data-i18n="board.title"></h2><div data-board></div><div class="modal-actions"><button class="btn" data-nav data-act="back"><span data-i18n="menu.back"></span></button></div></div></section>`))
    add('results', h(`<section><div class="results" data-results></div></section>`))
    add('garage', h(`<section><div class="panel modal wide" data-garage></div></section>`))
    add('achievements', h(`<section><div class="panel modal wide" data-achievements></div></section>`))
    add('rewards', h(`<section><div class="panel modal wide" data-rewards></div></section>`))
    this.root.appendChild(h(`<div class="chord-bar" data-chord-bar hidden aria-live="polite"></div>`))
    this.root.appendChild(h(`<div class="guide-overlay" data-key-guide hidden role="dialog" aria-modal="true" aria-label="Full Keyboard & 30-Stunt Guide"></div>`))
    this.root.appendChild(h(`<div class="rotate"><div class="panel"><h2 class="panel-title" data-i18n="rotate.title"></h2><p data-i18n="rotate.body"></p></div></div>`))

    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')
      if (!el) return
      this.audio.unlock()
      this.act(el.dataset.act!, el)
    })
    this.mapCanvas = this.q('hud', '[data-minimap]') as HTMLCanvasElement
    this.buildCards()
    this.buildSettings()
    this.relabel()
  }

  private q(screen: Screen, sel: string): HTMLElement {
    return this.screens.get(screen)!.querySelector(sel) as HTMLElement
  }

  private current(): HTMLElement {
    return this.screens.get(this.screen)!
  }

  private act(name: string, el: HTMLElement): void {
    const sfx = name === 'back' ? 'uiBack' : 'uiSelect'
    switch (name) {
      case 'race':
        this.audio.play(sfx)
        this.stage = 'mode'
        this.show('select')
        break
      case 'open-coop':
        this.audio.play(sfx)
        this.actions.openCoop()
        this.renderCoop()
        this.show('coop')
        break
      case 'garage':
        this.audio.play(sfx)
        this.renderGarage()
        this.show('garage')
        break
      case 'achievements':
        this.audio.play(sfx)
        this.renderAchievements()
        this.show('achievements')
        break
      case 'leaderboard':
        this.audio.play(sfx)
        this.renderBoard()
        this.show('leaderboard')
        break
      case 'settings':
        this.audio.play(sfx)
        this.settingsReturn = this.screen
        this.show('settings')
        break
      case 'back':
        this.audio.play(sfx)
        this.back()
        break
      case 'next':
        this.advanceStage()
        break
      case 'mode':
        this.selectedMode = el.dataset.id!
        if (this.selectedMode === 'coop') {
          this.actions.openCoop()
          this.renderCoop()
          this.show('coop')
          break
        }
        this.actions.selectMode(this.selectedMode)
        this.stage = 'character'
        this.previewId = this.selected
        this.actions.selectChanged(this.selected)
        this.show('select')
        break
      case 'pick':
        this.pick(el.dataset.id!)
        break
      case 'preview-emote':
        this.actions.previewEmote(el.dataset.id || undefined)
        break
      case 'loadout-panel':
        this.loadoutPanel = (el.dataset.panel as 'skills' | 'stunts' | 'emotes') ?? 'skills'
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      case 'stunt-tab':
        this.stuntFilter = (el.dataset.cat as 'all' | StuntCategory) ?? 'all'
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      case 'pick-stunt': {
        const stuntId = el.dataset.id ?? ''
        if (!stuntId) break
        const def = stuntById(stuntId)
        this.save.update({ equippedStuntId: def.id })
        this.actions.selectStunt(def.id, this.save.data.stuntAutoCycle ?? true)
        this.actions.previewStunt(def.id)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'toggle-stunt-auto': {
        const next = !(this.save.data.stuntAutoCycle ?? true)
        this.save.update({ stuntAutoCycle: next })
        this.actions.selectStunt(this.save.data.equippedStuntId, next)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        if (this.hudDrawer === 'stunts') this.renderHudDrawer()
        break
      }
      case 'random-stunt-preview': {
        const rand = STUNT_CATALOG[Math.floor(Math.random() * STUNT_CATALOG.length)]
        this.save.update({ equippedStuntId: rand.id })
        this.actions.selectStunt(rand.id, this.save.data.stuntAutoCycle ?? true)
        this.actions.previewStunt(rand.id)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'pick-emote': {
        const emoteId = el.dataset.id ?? ''
        this.save.update({ equippedEmoteId: emoteId || undefined })
        this.actions.selectEmote(emoteId)
        this.actions.previewEmote(emoteId || undefined)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'vfx-tab':
        this.vfxFilter = (el.dataset.cat as 'all' | VfxCategory) ?? 'marvel'
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      case 'vfx-slot': {
        const cat = (el.dataset.cat as VfxCategory) ?? 'marvel'
        this.vfxFilter = cat
        const loadout = this.currentVfxLoadout()
        this.actions.previewVfx(loadout[cat])
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'pick-vfx': {
        const vfxId = el.dataset.id ?? ''
        if (!vfxId) break
        const def = vfxById(vfxId)
        const next: VfxLoadout = { ...this.currentVfxLoadout(), [def.category]: def.id }
        this.save.update({ equippedVfxId: def.id, equippedVfxLoadout: next })
        this.actions.selectVfxLoadout(next, def.id)
        this.actions.previewVfx(def.id)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'shuffle-vfx': {
        const next = randomVfxLoadout()
        const focusCat: VfxCategory = this.vfxFilter === 'all' ? 'anime' : this.vfxFilter
        const previewId = next[focusCat]
        this.save.update({ equippedVfxId: previewId, equippedVfxLoadout: next })
        this.actions.selectVfxLoadout(next, previewId)
        this.actions.previewVfx(previewId)
        this.renderStageInfo('character', this.activeStageId() || this.selected)
        break
      }
      case 'hud-power':
        this.actions.triggerPower()
        break
      case 'hud-skill': {
        const slot = Number(el.dataset.slot)
        if (Number.isInteger(slot) && slot >= 0 && slot < VFX_CATEGORIES.length) {
          this.actions.triggerSkill(slot)
        }
        break
      }
      case 'hud-stunt': {
        const stuntId = el.dataset.id || undefined
        if (stuntId) {
          this.save.update({ equippedStuntId: stuntId })
        }
        this.actions.triggerStunt(stuntId)
        break
      }
      case 'hud-drawer': {
        const tab = (el.dataset.tab as 'stunts' | 'emotes') ?? 'stunts'
        this.hudDrawer = this.hudDrawer === tab ? 'closed' : tab
        this.renderHudDrawer()
        break
      }
      case 'hud-stunt-cat':
        this.hudStuntFilter = (el.dataset.cat as 'all' | StuntCategory) ?? 'all'
        this.renderHudDrawer()
        break
      case 'hud-ultimate':
        this.actions.triggerUltimate()
        break
      case 'hud-emote': {
        const emoteId = el.dataset.id || undefined
        if (emoteId) this.save.update({ equippedEmoteId: emoteId })
        this.actions.triggerEmote(emoteId)
        break
      }
      case 'toggle-key-guide':
        this.setKeyGuide(!this.keyGuideOpen)
        break
      case 'close-key-guide':
        this.setKeyGuide(false)
        break
      case 'guide-stunt': {
        const stuntId = el.dataset.id ?? ''
        if (!stuntId) break
        const def = stuntById(stuntId)
        this.save.update({ equippedStuntId: def.id })
        this.actions.selectStunt(def.id, this.save.data.stuntAutoCycle ?? true)
        if (this.screen === 'hud') {
          this.setKeyGuide(false)
          this.actions.triggerStunt(def.id)
        } else if (this.screen === 'select') {
          this.actions.previewStunt(def.id)
          this.renderStageInfo('character', this.activeStageId() || this.selected)
        } else {
          this.setKeyGuide(false)
        }
        break
      }
      case 'guide-emote': {
        const emoteId = el.dataset.id ?? ''
        if (!emoteId) break
        this.save.update({ equippedEmoteId: emoteId })
        this.actions.selectEmote(emoteId)
        if (this.screen === 'hud') {
          this.setKeyGuide(false)
          this.actions.triggerEmote(emoteId)
        } else if (this.screen === 'select') {
          this.actions.previewEmote(emoteId)
          this.renderStageInfo('character', this.activeStageId() || this.selected)
        } else {
          this.setKeyGuide(false)
        }
        break
      }
      case 'coop-create': {
        const nameInp = this.screens.get('coop')?.querySelector<HTMLInputElement>('[data-coop-name]')
        const nm = (nameInp?.value.trim() || this.save.data.playerName || 'HOST').slice(0, 16)
        this.save.update({ playerName: nm })
        this.coopNotice = ''
        this.actions.coopCreate({ name: nm, subMode: this.coopSubMode })
        break
      }
      case 'coop-join': {
        const nameInp = this.screens.get('coop')?.querySelector<HTMLInputElement>('[data-coop-name]')
        const codeInp = this.screens.get('coop')?.querySelector<HTMLInputElement>('[data-coop-code]')
        const nm = (nameInp?.value.trim() || this.save.data.playerName || 'FRIEND').slice(0, 16)
        const code = (codeInp?.value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
        this.save.update({ playerName: nm })
        this.coopPrefillCode = code
        this.coopNotice = ''
        this.actions.coopJoin(code, nm)
        break
      }
      case 'coop-submode': {
        const sub = (el.dataset.sub as CoopSubMode) === 'vs-friends' ? 'vs-friends' : 'coop-team'
        this.coopSubMode = sub
        if (this.coopRoom) this.actions.coopUpdate({ subMode: sub })
        else this.renderCoop()
        break
      }
      case 'coop-ready':
        this.actions.coopToggleReady()
        break
      case 'coop-start':
        this.audio.play('go')
        this.actions.coopStart()
        break
      case 'coop-leave':
        this.audio.play('uiBack')
        this.actions.coopLeave()
        break
      case 'coop-copy-code':
        if (this.coopRoom) this.copyText(this.coopRoom.code, `Copied code ${this.coopRoom.code}!`)
        break
      case 'coop-copy-link':
        this.copyText(this.actions.coopShareUrl(), 'Copied invite link!')
        break
      case 'coop-copy-wifi': {
        const w = this.actions.coopWifiUrl()
        if (w) this.copyText(w, 'Copied same Wi-Fi link!')
        break
      }
      case 'coop-sticker':
        if (el.dataset.sticker) this.actions.coopSticker(el.dataset.sticker)
        break
      case 'coop-pick-pet':
        this.selected = el.dataset.id!
        this.save.update({ character: this.selected })
        this.actions.selectChanged(this.selected)
        this.actions.coopUpdate({ characterId: this.selected })
        this.renderCoop()
        break
      case 'coop-pick-track':
        this.selectedTrack = el.dataset.id!
        this.save.update({ equippedTrackId: this.selectedTrack })
        this.actions.coopUpdate({ trackId: this.selectedTrack })
        break
      case 'coop-lobby-return':
        this.actions.openCoop()
        this.renderCoop()
        this.show('coop')
        break
      case 'equip': {
        const kind = el.dataset.kind as 'kart' | 'track'
        const id = el.dataset.id!
        if (kind === 'kart' && this.isOwned('kart', id)) {
          this.selectedKart = id
          this.save.update({ equippedKartId: id })
          this.actions.selectKart(id)
        } else if (kind === 'track' && this.isOwned('track', id)) {
          this.selectedTrack = id
          this.save.update({ equippedTrackId: id })
          this.actions.selectTrack(id)
        }
        this.renderGarage()
        break
      }
      case 'collect':
        this.actions.rewards()
        break
      case 'reward-again':
        if (this.selectedMode === 'championship' && this.actions.continueChampionship) this.actions.continueChampionship()
        else this.actions.again()
        break
      case 'resume':
        this.audio.play(sfx)
        this.actions.resume()
        break
      case 'restart':
        this.audio.play(sfx)
        this.actions.restart()
        break
      case 'quit':
        this.audio.play('uiBack')
        this.actions.quit()
        break
      case 'again':
        this.audio.play(sfx)
        this.actions.again()
        break
      case 'replay':
        this.audio.play(sfx)
        this.actions.replay()
        break
      case 'change':
        this.audio.play(sfx)
        this.stage = 'character'
        this.previewId = this.selected
        this.actions.change()
        this.show('select')
        break
      case 'title':
        this.audio.play('uiBack')
        this.actions.backToTitle()
        this.show('title')
        break
      case 'pause':
        this.audio.play(sfx)
        this.actions.pause()
        break
      case 'save-name':
        this.saveResult()
        break
      case 'skip':
        this.actions.skipIntro()
        break
    }
  }

  private back(): void {
    switch (this.screen) {
      case 'settings':
        this.show(this.settingsReturn)
        break
      case 'leaderboard':
        this.show('title')
        break
      case 'select':
        if (this.stage === 'character') this.stage = 'mode'
        else if (this.stage === 'kart') this.stage = 'character'
        else if (this.stage === 'track') this.stage = 'kart'
        else {
          this.show('title')
          return
        }
        this.previewId = ''
        this.show('select')
        break
      case 'coop':
        this.show('title')
        break
      case 'garage':
      case 'achievements':
        this.show('title')
        break
      case 'rewards':
        this.show('results')
        break
      case 'pause':
        this.actions.resume()
        break
    }
  }

  show(screen: Screen): void {
    this.screen = screen
    for (const [name, el] of this.screens) el.classList.toggle('active', name === screen)
    document.body.dataset.screen = screen
    if (screen === 'title') this.refreshTitle()
    if (screen === 'settings') this.refreshSettings()
    if (screen === 'select') this.renderStage()
    if (screen === 'coop') this.renderCoop()
    if (screen === 'garage') this.renderGarage()
    if (screen === 'achievements') this.renderAchievements()
    if (screen === 'rewards' && this.rewardSummary) this.renderRewards(this.rewardSummary)
    if (screen === 'hud') {
      this.lastPlace = 0
      this.q('hud', '[data-banner]').className = 'banner'
    }
    requestAnimationFrame(() => {
      const first = this.current().querySelector<HTMLElement>('.btn-primary[data-nav], [data-nav]')
      if (screen !== 'hud' && first && !(first instanceof HTMLInputElement)) first.focus({ preventScroll: true })
      if (screen === 'select') this.current().querySelector<HTMLElement>(`[data-id="${this.activeStageId()}"]`)?.focus({ preventScroll: true })
    })
  }

  setBootMark(path: string): void {
    const mark = this.q('boot', '[data-boot-mark]') as HTMLImageElement
    mark.alt = this.t('game.title')
    mark.hidden = true
    mark.addEventListener('load', () => { mark.hidden = false }, { once: true })
    mark.addEventListener('error', () => { mark.hidden = true }, { once: true })
    mark.src = path
  }

  setBootProgress(p: number): void {
    ;(this.q('boot', '.boot-bar i') as HTMLElement).style.width = `${Math.round(p * 100)}%`
  }

  setPortraits(map: Map<string, string>): void {
    this.portraits = map
    this.buildCards()
  }

  setTrackOutline(outline: Outline): void {
    this.outline = outline
    const all = [...outline.main, ...outline.short]
    const xs = all.map(p => p[0])
    const zs = all.map(p => p[1])
    this.mapBounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    this.mapBase = undefined
  }

  // ─── labels ──────────────────────────────────────────────────────

  private relabel(): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = this.t(el.dataset.i18n!)
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-i18n-aria]')) el.setAttribute('aria-label', this.t(el.dataset.i18nAria!))
    document.title = 'CAT VS DOG'
    this.buildCards()
    this.buildSettings()
    this.refreshTitle()
    if (this.screen === 'select') this.renderStage()
    if (this.screen === 'leaderboard') this.renderBoard()
    if (this.screen === 'results' && this.result) this.renderResults(this.result, this.personalBest)
    if (this.screen === 'garage') this.renderGarage()
    if (this.screen === 'achievements') this.renderAchievements()
    if (this.screen === 'rewards' && this.rewardSummary) this.renderRewards(this.rewardSummary)
    this.prompts()
    this.hintKey !== 'none' && this.hint(this.hintKey)
  }

  private refreshTitle(): void {
    const best = this.save.data.leaderboard[0]
    const el = this.q('title', '[data-best]')
    el.textContent = best ? this.t('menu.best', { time: formatTime(best.time) }) : ''
    this.prompts()
  }

  private prompts(): void {
    const m = this.input.method
    const ok = m === 'gamepad' ? PAD_GLYPH.A : keyCap('Enter', true)
    const back = m === 'gamepad' ? PAD_GLYPH.B : keyCap('Esc', true)
    const html = m === 'touch' ? '' : `<span>${ok} ${esc(this.t('prompt.select'))}</span><span>${back} ${esc(this.t('prompt.back'))}</span>`
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-prompts]')) el.innerHTML = html
    const hint = this.screens.get('select')?.querySelector<HTMLElement>('[data-select-hint]')
    if (hint) hint.innerHTML = m === 'touch' ? '' : this.t('select.hint', { prev: m === 'gamepad' ? '◀' : keyCap('←'), next: m === 'gamepad' ? '▶' : keyCap('→'), ok })
  }

  // ─── race setup: mode → racer → kart → track ─────────────────────

  private activeStageId(): string {
    return this.stage === 'character' ? (this.previewId || this.selected) : this.stage === 'kart' ? (this.previewId || this.selectedKart) : this.stage === 'track' ? (this.previewId || this.selectedTrack) : ''
  }

  private isOwned(kind: 'character' | 'kart' | 'track', id: string): boolean {
    // No currency grind: every pet, kart and course is available from the beginning.
    return kind === 'character' ? CHARACTERS.includes(id as typeof CHARACTERS[number]) : kind === 'kart' ? KARTS.includes(id as typeof KARTS[number]) : TRACKS.includes(id as typeof TRACKS[number])
  }



  private buildCards(): void {
    if (this.screen === 'select') this.renderStage()
  }

  private renderStage(): void {
    const wrap = this.screens.get('select')?.querySelector<HTMLElement>('[data-cards]')
    if (!wrap) return
    const title = this.q('select', '[data-stage-title]')
    const info = this.q('select', '[data-info]')
    const next = this.q('select', '[data-next-label]')
    const nextButton = this.currentIf('select')?.querySelector<HTMLButtonElement>('[data-act="next"]')
    title.textContent = this.t(`stage.${this.stage}.title`)
    next.textContent = this.t(`stage.${this.stage}.next`)
    if (nextButton) nextButton.hidden = this.stage === 'mode'
    const active = this.activeStageId()
    if (this.stage === 'mode') {
      wrap.innerHTML = MODES.map((id, i) => `<button class="card stage-card" data-nav data-act="mode" data-id="${id}" style="--c:${['#ff5fa2','#42f2d8','#ffd84d','#6ec8ff','#a98bff','#ff874d','#4fdcb8'][i]}"><span class="card-art mode-icon">${['🏁','🤝','🏆','⏱','🐾','⚡','🎯'][i]}</span><span class="card-name">${esc(this.t(`mode.${id}`))}</span></button>`).join('')
      info.innerHTML = `<h3 class="detail-title">${esc(this.t('stage.mode.prompt'))}</h3><p class="blurb">Choose solo modes or <b>Co-op Friends</b> to play together on the same Wi-Fi using a Room Code.</p><div class="difficulty-picker" role="group" aria-label="Race difficulty">${DIFFICULTIES.map(id => {
        const profile = DIFFICULTY_PROFILES[id]
        const rivals = rivalsFor(id, null).slice(0, 7).map(c => esc(this.t(`char.${c.id}.name`))).join(', ')
        const on = this.difficulty === id
        return `<button class="difficulty-option${on ? ' is-selected' : ''}" data-difficulty="${id}" aria-pressed="${on}"><strong>${esc(profile.label)}</strong><small>${esc(profile.blurb)}</small><span class="difficulty-rivals">Rivals: ${rivals}</span></button>`
      }).join('')}</div>`
      info.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(button => button.addEventListener('click', () => {
        this.difficulty = button.dataset.difficulty as Difficulty
        this.renderStage()
      }))
      return
    }
    let kind: 'character' | 'kart' | 'track'
    let ids: readonly string[]
    if (this.stage === 'character') { kind = 'character'; ids = CHARACTERS }
    else if (this.stage === 'kart') { kind = 'kart'; ids = KARTS }
    else { kind = 'track'; ids = TRACKS }
    wrap.innerHTML = ids.map(id => {
      const owned = this.isOwned(kind, id)
      const name = this.t(`${kind === 'character' ? 'char' : kind}.${id}.name`)
      let art = ''
      let color = '#ff8fc0'
      if (kind === 'character') {
        const c = characterById(id)
        color = c.ui
        const img = this.portraits.get(id)
        art = img ? `<img src="${img}" alt="">` : `<span>${esc(this.t(`char.${id}.species`).slice(0, 1))}</span>`
      } else {
        color = kind === 'kart' ? ['#6ec8ff','#ff8b4c','#ff5fa2','#4fdcb8','#ffd84d','#52e4cf'][ids.indexOf(id)] : ['#4fdcb8','#6ec8ff','#ff5fa2','#ffd84d','#ff8b4c','#a98bff'][ids.indexOf(id)]
        art = `<span>${kind === 'kart' ? '🏎' : '🗺'}</span>`
      }
      const picked = id === active && owned
      return `<button class="card${picked ? ' on' : ''}${owned ? '' : ' locked'}" data-nav data-act="pick" data-id="${id}" style="--c:${color}" aria-label="${esc(name)}${owned ? '' : `, ${esc(this.t('unlock.locked'))}`}"><span class="card-art">${art}</span><span class="card-name">${esc(name)}</span></button>`
    }).join('')
    wrap.querySelectorAll<HTMLElement>('.card').forEach(card => card.addEventListener('focus', () => this.pick(card.dataset.id!)))
    this.renderStageInfo(kind, active)
  }

  private renderStageInfo(kind: 'character' | 'kart' | 'track', id: string): void {
    if (!id) return
    const info = this.q('select', '[data-info]')
    const label = this.t(`${kind === 'character' ? 'char' : kind}.${id}.name`)
    let detail = ''
    if (kind === 'character') {
      const c = characterById(id)
      const pwr = powerFor(c.id)
      const trait = ANIMAL_TRAITS[c.id]
      const emote = emoteProfileFor(c.id)
      const loadout = this.currentVfxLoadout()
      const pickedIds = new Set(Object.values(loadout))
      const list = this.vfxFilter === 'all' ? EPIC_VFX_CATALOG : EPIC_VFX_CATALOG.filter(v => v.category === this.vfxFilter)
      const bar = (key: string, v: number) => `<div class="stat"><span>${esc(this.t(key))}</span><div class="pips">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= v ? 'on' : ''}"></i>`).join('')}</div></div>`
      const tabs: ['all' | VfxCategory, string][] = [
        ['marvel', 'Marvel'],
        ['dc', 'DC'],
        ['movies', 'Movies'],
        ['series', 'Series'],
        ['anime', 'Anime'],
        ['all', 'All 30'],
      ]
      const equippedEmote = this.save.data.equippedEmoteId ? emoteById(this.save.data.equippedEmoteId) : null
      const equippedStunt = stuntById(this.save.data.equippedStuntId)
      const autoCycle = this.save.data.stuntAutoCycle ?? true
      let drawerBody = ''
      if (this.loadoutPanel === 'skills') {
        const deckSlotsHtml = VFX_CATEGORIES.map((cat, idx) => {
          const def = vfxById(loadout[cat])
          const meta = VFX_CATEGORY_META[cat]
          const active = this.vfxFilter === cat
          return `<button type="button" class="vfx-deck-slot${active ? ' on' : ''}" data-act="vfx-slot" data-cat="${cat}" style="--vc:${esc(def.color)}" title="Slot ${idx + 1} (${esc(meta.label)}): ${esc(def.name)} — Click to browse ${esc(meta.label)} & preview">
            <span class="vds-top"><kbd>${idx + 1}</kbd><b>${esc(meta.short)}</b></span>
            <span class="vds-ico">${def.icon}</span>
            <em>${esc(def.name.split(' ')[0])}</em>
          </button>`
        }).join('')
        drawerBody = `
          <div class="vfx-head">
            <div>
              <b><kbd>1–5</kbd> 5-Skill Deck · 1 per Universe</b>
              <small class="vfx-sub">Opponents draft 5 other skills</small>
            </div>
            <button type="button" class="vfx-reset" data-act="shuffle-vfx">🎲 Shuffle 5</button>
          </div>
          <div class="vfx-deck">${deckSlotsHtml}</div>
          <div class="vfx-tabs">${tabs.map(([cat, lbl]) => `<button type="button" class="vfx-tab${this.vfxFilter === cat ? ' on' : ''}" data-act="vfx-tab" data-cat="${cat}">${lbl}</button>`).join('')}</div>
          <div class="vfx-grid">${list.map(v => {
            const picked = pickedIds.has(v.id)
            const slotNum = VFX_CATEGORIES.indexOf(v.category) + 1
            const bonus = skillBonusFor(v)
            return `<button type="button" class="vfx-chip${picked ? ' on' : ''}" data-act="pick-vfx" data-id="${v.id}" style="--vc:${esc(v.color)}" title="${esc(v.name)} (${esc(v.inspiration)} · ${esc(bonus.tag)}) — ${esc(v.blurb)}">
              <span>${v.icon}</span>
              <div class="vfx-chip-txt"><em>${esc(v.name)}</em><small>${esc(bonus.tag)}</small></div>
              ${picked ? `<kbd class="vfx-picked-badge">${slotNum}</kbd>` : ''}
            </button>`
          }).join('')}</div>`
      } else if (this.loadoutPanel === 'stunts') {
        const sTabs: ['all' | StuntCategory, string][] = [
          ['all', 'All 30'],
          ...STUNT_CATEGORIES.map(cat => [cat, `${STUNT_CATEGORY_KEY[cat].key} · ${STUNT_CATEGORY_LABEL[cat]}`] as [StuntCategory, string]),
        ]
        const sList = this.stuntFilter === 'all' ? STUNT_CATALOG : STUNT_CATALOG.filter(st => st.category === this.stuntFilter)
        drawerBody = `
          <div class="vfx-head">
            <div>
              <b><kbd>T–V</kbd>+<kbd>1–6</kbd> 30 Stunts · Click or Hold Key</b>
              <small class="vfx-sub">Next (<kbd>Z</kbd>): #${equippedStunt.num} ${esc(equippedStunt.name)} [${esc(stuntKeyHint(equippedStunt))}]</small>
            </div>
            <div class="stunt-head-btns">
              <button type="button" class="vfx-reset${autoCycle ? ' on' : ''}" data-act="toggle-stunt-auto" title="Auto-cycle through all 30 stunts on each Z press">${autoCycle ? '🔁 Auto-30' : '📌 Pinned'}</button>
              <button type="button" class="vfx-reset" data-act="random-stunt-preview">🎲 Try</button>
              <button type="button" class="vfx-reset" data-act="toggle-key-guide" title="Open Full Keyboard Guide (H)">⌨️ H</button>
            </div>
          </div>
          <div class="stunt-guide-strip">
            <span><kbd>T</kbd> Flips</span><span><kbd>Y</kbd> Rolls</span><span><kbd>U</kbd> Spins</span><span><kbd>B</kbd> Wheelies</span><span><kbd>V</kbd> Extreme</span><em>+ 1–6 (or tap key)</em>
          </div>
          <div class="vfx-tabs">${sTabs.map(([cat, lbl]) => `<button type="button" class="vfx-tab${this.stuntFilter === cat ? ' on' : ''}" data-act="stunt-tab" data-cat="${cat}">${lbl}</button>`).join('')}</div>
          <div class="vfx-grid stunt-select-grid">${sList.map(st => {
            const on = st.id === equippedStunt.id
            const combo = stuntKeyHint(st)
            return `<button type="button" class="vfx-chip${on ? ' on' : ''}" data-act="pick-stunt" data-id="${st.id}" style="--vc:${esc(st.color)}" title="[${combo}] #${st.num} ${esc(st.name)} (${esc(STUNT_CATEGORY_LABEL[st.category])}) — ${esc(st.blurb)}">
              <span>${st.icon}</span>
              <div class="vfx-chip-txt"><em>#${st.num} ${esc(st.name)}</em><small>+${st.points} pts · +${st.nitroGain} Nitro</small></div>
              <kbd class="st-key">${esc(combo)}</kbd>
            </button>`
          }).join('')}</div>`
      } else {
        drawerBody = `
          <div class="vfx-head">
            <div>
              <b><kbd>X</kbd>+<kbd>1–0</kbd> 10 Cute Emotes · Click or Hold X</b>
              <small class="vfx-sub">Active (<kbd>G</kbd>): ${equippedEmote ? `${equippedEmote.icon} ${esc(equippedEmote.name)} [${esc(emoteKeyHint(equippedEmote))}]` : `💖 ${esc(emote.emoteName)} (Pet Default)`}</small>
            </div>
            <div class="stunt-head-btns">
              ${equippedEmote ? `<button type="button" class="vfx-reset" data-act="pick-emote" data-id="">Pet Default</button>` : ''}
              <button type="button" class="vfx-reset" data-act="toggle-key-guide" title="Open Full Keyboard Guide (H)">⌨️ H</button>
            </div>
          </div>
          <div class="vfx-grid">${EMOTE_CATALOG.map(em => {
            const on = equippedEmote?.id === em.id
            const combo = emoteKeyHint(em)
            return `<button type="button" class="vfx-chip${on ? ' on' : ''}" data-act="pick-emote" data-id="${em.id}" style="--vc:${esc(em.colors[0])}" title="[${combo}] #${em.num} ${esc(em.name)} — ${esc(em.line)}">
              <span>${em.icon}</span>
              <div class="vfx-chip-txt"><em>#${em.num} ${esc(em.name)}</em><small>${esc(em.motion.toUpperCase())}</small></div>
              <kbd class="st-key">${esc(combo)}</kbd>
            </button>`
          }).join('')}</div>`
      }
      detail = `
        <div class="pet-meta-row">
          <span class="tag">${esc(this.t(`char.${id}.species`))}</span>
          ${trait ? `<span class="tag tag-trait">${esc(trait.name)} · ${esc(trait.blurb)}</span>` : ''}
        </div>
        <p class="blurb">${esc(this.t(`char.${id}.blurb`))}</p>
        <div class="pet-power-card">
          <div><b><kbd>Q</kbd> ${esc(pwr?.name ?? 'Superpower')}</b><small>${esc(pwr?.blurb ?? '')}</small></div>
          <button type="button" class="btn btn-small btn-emote-test" data-act="preview-emote">${equippedEmote?.icon ?? '💖'} ${esc(equippedEmote?.name ?? emote.emoteName)} (<kbd>X</kbd>)</button>
        </div>
        <div class="stats-compact">${bar('stat.speed', c.stats.speed)}${bar('stat.accel', c.stats.accel)}${bar('stat.handling', c.stats.handling)}${bar('stat.weight', c.stats.weight)}</div>
        <div class="vfx-picker">
          <div class="loadout-mode-tabs">
            <button type="button" class="lmt-btn${this.loadoutPanel === 'skills' ? ' on' : ''}" data-act="loadout-panel" data-panel="skills">⚡ 5 Skills</button>
            <button type="button" class="lmt-btn${this.loadoutPanel === 'stunts' ? ' on' : ''}" data-act="loadout-panel" data-panel="stunts">🤸 30 Stunts</button>
            <button type="button" class="lmt-btn${this.loadoutPanel === 'emotes' ? ' on' : ''}" data-act="loadout-panel" data-panel="emotes">💖 10 Emotes</button>
          </div>
          ${drawerBody}
        </div>`
    } else detail = `<p class="blurb">${esc(this.t(`${kind}.${id}.desc`))}</p>`
    info.innerHTML = `<div class="info-head"><h3>${esc(label)}</h3><span class="tag">UNLOCKED</span></div>${detail}`
  }

  private renderHudDrawer(): void {
    const drawer = this.q('hud', '[data-stunt-drawer]')
    const col = this.q('hud', '[data-stunt-col]')
    col.querySelectorAll<HTMLElement>('[data-sc-tab]').forEach(btn => {
      btn.classList.toggle('on', btn.dataset.scTab === this.hudDrawer)
    })
    if (this.hudDrawer === 'closed') {
      drawer.hidden = true
      drawer.innerHTML = ''
      return
    }
    drawer.hidden = false
    if (this.hudDrawer === 'stunts') {
      const auto = this.save.data.stuntAutoCycle ?? true
      const curId = this.lastHud?.stunt?.id ?? this.save.data.equippedStuntId ?? STUNT_CATALOG[0].id
      const cats: ['all' | StuntCategory, string][] = [
        ['all', 'All'],
        ['flips', 'T·Flip'],
        ['rolls', 'Y·Roll'],
        ['spins', 'U·Spin'],
        ['wheelies', 'B·Whl'],
        ['extreme', 'V·Ext'],
      ]
      const list = this.hudStuntFilter === 'all' ? STUNT_CATALOG : STUNT_CATALOG.filter(st => st.category === this.hudStuntFilter)
      drawer.innerHTML = `
        <div class="sd-head">
          <b>30 STUNTS · Z AUTO</b>
          <button type="button" class="sd-auto${auto ? ' on' : ''}" data-act="toggle-stunt-auto">${auto ? '🔁 Auto' : '📌 Pin'}</button>
        </div>
        <div class="sd-cats">${cats.map(([cat, lbl]) => `<button type="button" class="sd-cat${this.hudStuntFilter === cat ? ' on' : ''}" data-act="hud-stunt-cat" data-cat="${cat}">${lbl}</button>`).join('')}</div>
        <div class="sd-list">${list.map(st => `<button type="button" class="sd-item${st.id === curId ? ' on' : ''}" data-act="hud-stunt" data-id="${st.id}" style="--vc:${esc(st.color)}"><span>${st.icon}</span><em>${esc(st.name)}</em><kbd class="st-key">${esc(stuntKeyHint(st))}</kbd></button>`).join('')}</div>`
    } else {
      const curEm = this.save.data.equippedEmoteId ?? ''
      drawer.innerHTML = `
        <div class="sd-head"><b>10 EMOTES · HOLD X</b><small>or tap G</small></div>
        <div class="sd-list">${EMOTE_CATALOG.map(em => `<button type="button" class="sd-item${em.id === curEm ? ' on' : ''}" data-act="hud-emote" data-id="${em.id}" style="--vc:${esc(em.colors[0])}"><span>${em.icon}</span><em>${esc(em.name)}</em><kbd class="st-key">${esc(emoteKeyHint(em))}</kbd></button>`).join('')}</div>`
    }
  }

  private currentVfxLoadout(): VfxLoadout {
    return normalizeVfxLoadout(this.save.data.equippedVfxLoadout, this.save.data.equippedVfxId)
  }

  private pick(id: string): void {
    if (this.stage === 'mode') return
    const kind = this.stage as 'character' | 'kart' | 'track'
    this.previewId = id
    if (!this.isOwned(kind, id)) {
      this.q('select', '[data-cards]').querySelectorAll<HTMLElement>('.card').forEach(card => card.classList.toggle('on', card.dataset.id === id && this.isOwned(kind, id)))
      this.renderStageInfo(kind, id)
      return
    }
    this.audio.play('uiMove')
    if (kind === 'character') {
      this.selected = id
      this.save.update({ character: id })
      this.actions.selectChanged(id)
    } else if (kind === 'kart') {
      this.selectedKart = id
      this.save.update({ equippedKartId: id })
      this.actions.selectKart(id)
    } else {
      this.selectedTrack = id
      this.save.update({ equippedTrackId: id })
      this.actions.selectTrack(id)
    }
    this.q('select', '[data-cards]').querySelectorAll<HTMLElement>('.card').forEach(card => card.classList.toggle('on', card.dataset.id === id))
    this.renderStageInfo(kind, id)
  }

  private advanceStage(): void {
    if (this.stage === 'character') {
      if (!this.isOwned('character', this.selected)) return
      this.stage = 'kart'
      this.previewId = this.selectedKart
      this.show('select')
    } else if (this.stage === 'kart') {
      if (!this.isOwned('kart', this.selectedKart)) return
      this.stage = 'track'
      this.previewId = this.selectedTrack
      this.show('select')
    } else if (this.stage === 'track') {
      if (!this.isOwned('track', this.selectedTrack)) return
      this.audio.play('go')
      this.actions.startRace(this.selected, this.selectedKart, this.selectedTrack, this.selectedMode, this.difficulty)
    }
  }

  private currentIf(screen: Screen): HTMLElement | undefined { return this.screens.get(screen) }

  // ─── Co-op same Wi-Fi / room code lobby ──────────────────────────

  setCoopConnection(connected: boolean): void {
    this.coopConnected = connected
    if (this.screen === 'coop') this.renderCoop()
  }

  setCoopRoom(room: CoopRoom | null): void {
    this.coopRoom = room
    if (room) this.coopSubMode = room.subMode
    if (this.screen === 'coop') this.renderCoop()
  }

  setCoopNotice(text: string, isError = false): void {
    this.coopNotice = text
    this.coopNoticeError = isError
    if (this.screen === 'coop') this.renderCoop()
  }

  setCoopPrefillCode(code: string): void {
    this.coopPrefillCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    if (this.screen === 'coop') this.renderCoop()
  }

  pushCoopSticker(ev: CoopStickerEvent): void {
    const emoji = STICKER_MAP[ev.sticker] ?? '✨'
    this.coopFeed.unshift(`${emoji} ${ev.name}`)
    if (this.coopFeed.length > 4) this.coopFeed.pop()
    if (this.screen === 'coop') this.renderCoop()
  }

  private copyText(text: string, okMsg: string): void {
    navigator.clipboard?.writeText(text).then(
      () => this.setCoopNotice(okMsg, false),
      () => this.setCoopNotice(text, false),
    )
  }

  private renderCoop(): void {
    const el = this.screens.get('coop')?.querySelector<HTMLElement>('[data-coop]')
    if (!el) return
    const myId = this.actions.coopClientId()
    const room = this.coopRoom
    const noticeHtml = this.coopNotice
      ? `<p class="coop-notice${this.coopNoticeError ? ' err' : ''}">${esc(this.coopNotice)}</p>`
      : ''

    if (!room) {
      el.innerHTML = `
        <div class="coop-head">
          <h2 class="panel-title">🤝 Co-op &amp; Friend Race</h2>
          <span class="coop-pill ${this.coopConnected ? 'online' : ''}">${this.coopConnected ? '● Server Live' : '○ Connecting…'}</span>
        </div>
        <p class="coop-sub">Play together on the <b>same Wi-Fi</b> or share an invite link with a <b>Room Code</b>. You can also test solo by creating a room and opening a second browser tab!</p>
        ${noticeHtml}
        <div class="coop-name-row">
          <label><span>Your Name</span><input type="text" maxlength="16" data-coop-name value="${esc(this.save.data.playerName)}" placeholder="PLAYER"></label>
          <div class="coop-submodes">
            <button type="button" class="opt${this.coopSubMode === 'coop-team' ? ' on' : ''}" data-act="coop-submode" data-sub="coop-team">Co-op Team vs AI</button>
            <button type="button" class="opt${this.coopSubMode === 'vs-friends' ? ' on' : ''}" data-act="coop-submode" data-sub="vs-friends">VS Friends</button>
          </div>
        </div>
        <div class="coop-columns">
          <div class="coop-box">
            <h3>Create Room</h3>
            <p>Generate a 6-character Room Code &amp; shareable Wi-Fi link for friends.</p>
            <button type="button" class="btn btn-primary" data-act="coop-create">🏁 Create Room</button>
          </div>
          <div class="coop-box">
            <h3>Join with Code</h3>
            <p>Enter your friend’s Room Code below:</p>
            <div class="coop-join-row">
              <input type="text" maxlength="8" data-coop-code value="${esc(this.coopPrefillCode)}" placeholder="E.G. K9P4WX" autocomplete="off">
              <button type="button" class="btn btn-primary" data-act="coop-join">Join</button>
            </div>
          </div>
        </div>
        <div class="coop-pet-strip">
          <span>Your Pet:</span>
          ${CHARACTERS.map(id => {
            const img = this.portraits.get(id)
            const c = characterById(id)
            return `<button type="button" class="coop-pet-btn${this.selected === id ? ' on' : ''}" data-act="coop-pick-pet" data-id="${id}" style="--c:${c.ui}" title="${esc(this.t(`char.${id}.name`))}">${img ? `<img src="${img}" alt="">` : esc(id.slice(0, 2))}</button>`
          }).join('')}
        </div>
        <div class="modal-actions"><button type="button" class="btn" data-nav data-act="back">${esc(this.t('menu.back'))}</button></div>`
      return
    }

    const isHost = room.hostId === myId
    const me = room.players.find(p => p.clientId === myId)
    const wifiUrl = this.actions.coopWifiUrl()
    const shareUrl = this.actions.coopShareUrl()
    const onlineCount = room.players.filter(p => p.connected).length

    el.innerHTML = `
      <div class="coop-head">
        <h2 class="panel-title">🤝 Room Lobby · ${room.subMode === 'coop-team' ? 'Co-op Squad vs AI' : 'VS Friends'}</h2>
        <span class="coop-pill online">● ${onlineCount}/8 Connected</span>
      </div>
      ${noticeHtml}
      <div class="coop-code-banner">
        <div>
          <small>SHARE THIS ROOM CODE</small>
          <strong class="coop-code-big">${esc(room.code)}</strong>
        </div>
        <div class="coop-copy-btns">
          <button type="button" class="btn btn-small" data-act="coop-copy-code">📋 Copy Code</button>
          <button type="button" class="btn btn-small" data-act="coop-copy-link">🔗 Copy Invite Link</button>
          ${wifiUrl ? `<button type="button" class="btn btn-small" data-act="coop-copy-wifi">📶 Same Wi-Fi Link</button>` : ''}
        </div>
        <div class="coop-urls">
          <span>Link: <code>${esc(shareUrl)}</code></span>
          ${wifiUrl ? `<span>Wi-Fi LAN: <code>${esc(wifiUrl)}</code></span>` : ''}
        </div>
      </div>
      <div class="coop-roster">
        ${room.players.map(p => {
          const v = vfxById(p.vfxId)
          return `<div class="coop-player${p.clientId === myId ? ' me' : ''}${p.connected ? '' : ' off'}">
            ${this.avatar(p.characterId)}
            <div class="coop-player-info">
              <b>${p.isHost ? '👑 ' : ''}${esc(p.name)}${p.clientId === myId ? ' <em>(You)</em>' : ''}</b>
              <small>${esc(this.t(`char.${p.characterId}.name`))} · ${v.icon} ${esc(v.name)}</small>
            </div>
            <span class="coop-ready-tag ${p.ready ? 'ok' : ''}">${!p.connected ? 'Offline' : p.ready ? '✓ Ready' : 'Waiting'}</span>
          </div>`
        }).join('')}
      </div>
      <div class="coop-pet-strip">
        <span>Switch Pet:</span>
        ${CHARACTERS.map(id => {
          const img = this.portraits.get(id)
          const c = characterById(id)
          return `<button type="button" class="coop-pet-btn${(me?.characterId ?? this.selected) === id ? ' on' : ''}" data-act="coop-pick-pet" data-id="${id}" style="--c:${c.ui}" title="${esc(this.t(`char.${id}.name`))}">${img ? `<img src="${img}" alt="">` : esc(id.slice(0, 2))}</button>`
        }).join('')}
      </div>
      ${isHost ? `<div class="coop-host-bar">
        <div class="coop-submodes">
          <button type="button" class="opt${room.subMode === 'coop-team' ? ' on' : ''}" data-act="coop-submode" data-sub="coop-team">Co-op vs AI</button>
          <button type="button" class="opt${room.subMode === 'vs-friends' ? ' on' : ''}" data-act="coop-submode" data-sub="vs-friends">VS Friends</button>
        </div>
        <div class="coop-tracks">
          ${TRACKS.map(tid => `<button type="button" class="opt${room.trackId === tid ? ' on' : ''}" data-act="coop-pick-track" data-id="${tid}">${esc(this.t(`track.${tid}.name`).split(' ')[0])}</button>`).join('')}
        </div>
      </div>` : `<p class="coop-wait-note">Track: <b>${esc(this.t(`track.${room.trackId}.name`))}</b> · Waiting for host to start the race…</p>`}
      <div class="coop-stickers">
        <div class="sticker-btns">${Object.entries(STICKER_MAP).map(([k, emo]) => `<button type="button" class="sticker-btn" data-act="coop-sticker" data-sticker="${k}">${emo}</button>`).join('')}</div>
        <div class="sticker-feed">${this.coopFeed.map(f => `<span>${esc(f)}</span>`).join('')}</div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" data-act="coop-leave">Leave Room</button>
        ${!isHost ? `<button type="button" class="btn btn-primary" data-act="coop-ready">${me?.ready ? 'Not Ready' : '✓ Ready Up'}</button>` : `<button type="button" class="btn btn-primary btn-big" data-act="coop-start">🏁 Start ${onlineCount > 1 ? `(${onlineCount} Players)` : '(Solo / Test)'}</button>`}
      </div>`
  }

  // ─── garage, achievements, and post-race rewards ───

  private renderGarage(): void {
    const el = this.q('garage', '[data-garage]')
    const d = this.save.data
    const list = (kind: 'character' | 'kart' | 'track', ids: readonly string[]) => ids.map(id => {
      const equipped = kind === 'character' ? d.character === id : kind === 'kart' ? d.equippedKartId === id : d.equippedTrackId === id
      return `<div class="garage-item"><span>${esc(this.t(`${kind === 'character' ? 'char' : kind}.${id}.name`))}</span><span>${esc(this.t(equipped ? 'unlock.equipped' : 'unlock.owned'))}</span>${kind !== 'character' ? `<button class="btn btn-small" data-nav data-act="equip" data-kind="${kind}" data-id="${id}" ${equipped ? 'disabled' : ''}>${esc(this.t(equipped ? 'unlock.equipped' : 'unlock.equip'))}</button>` : ''}</div>`
    }).join('')
    el.innerHTML = `<h2 class="panel-title">${esc(this.t('garage.title'))}</h2>
      <div class="progress-summary"><b>ALL PETS & KARTS UNLOCKED</b><span>Leaderboard is your only race ranking. No currency or unlock grind.</span></div>
      <div class="customization"><h3>${esc(this.t('garage.customize'))}</h3><label>${esc(this.t('garage.paint'))}<input data-nav type="color" data-color="paint" value="${esc(d.garageCustomization.paint)}"></label><label>${esc(this.t('garage.accent'))}<input data-nav type="color" data-color="accent" value="${esc(d.garageCustomization.accent)}"></label></div>
      <div class="garage-grid"><section><h3>${esc(this.t('garage.characters'))}</h3>${list('character', CHARACTERS)}</section><section><h3>${esc(this.t('garage.karts'))}</h3>${list('kart', KARTS)}</section><section><h3>${esc(this.t('garage.tracks'))}</h3>${list('track', TRACKS)}</section></div>
      <div class="modal-actions"><button class="btn" data-nav data-act="back">${esc(this.t('menu.back'))}</button></div>`
    el.querySelectorAll<HTMLInputElement>('[data-color]').forEach(input => input.addEventListener('input', () => {
      const customization = { ...this.save.data.garageCustomization, [input.dataset.color!]: input.value }
      this.save.update({ garageCustomization: customization })
      this.actions.settings({ garageCustomization: customization })
    }))
  }

  private renderAchievements(): void {
    const completed = new Set(this.save.data.achievements)
    const el = this.q('achievements', '[data-achievements]')
    el.innerHTML = `<h2 class="panel-title">${esc(this.t('achievement.title'))}</h2><p class="progress-summary">${esc(this.t('achievement.progress', { done: [...completed].filter(id => ACHIEVEMENTS.includes(id as typeof ACHIEVEMENTS[number])).length, total: ACHIEVEMENTS.length }))}</p><div class="achievement-list">${ACHIEVEMENTS.map(id => `<article class="achievement${completed.has(id) ? ' completed' : ''}"><b>${completed.has(id) ? '✓' : '◇'}</b><div><h3>${esc(this.t(`achievement.${id}.name`))}</h3><p>${esc(this.t(`achievement.${id}.desc`))}</p></div><span>${esc(this.t(completed.has(id) ? 'achievement.complete' : 'achievement.incomplete'))}</span></article>`).join('')}</div><div class="modal-actions"><button class="btn" data-nav data-act="back">${esc(this.t('menu.back'))}</button></div>`
  }

  showRewards(summary: RewardSummary): void {
    this.rewardSummary = summary
    this.renderRewards(summary)
    this.show('rewards')
  }

  private renderRewards(summary: RewardSummary): void {
    const el = this.q('rewards', '[data-rewards]')
    const achievements = summary.newAchievements.length
      ? summary.newAchievements.map(id => `<li>✓ ${esc(this.t(`achievement.${id}.name`))}</li>`).join('')
      : `<li>${esc(this.t('rewards.none'))}</li>`
    const championship = summary.championshipRound !== undefined ? `<div class="team-score"><b>${esc(this.t('championship.round', { round: summary.championshipRound }))}</b><span>${esc(this.t('championship.points', { points: summary.championshipPoints ?? 0 }))}</span></div>` : ''
    el.innerHTML = `<h2 class="panel-title">${esc(this.t('rewards.title'))}</h2><div class="reward-total"><strong>🏆</strong><span>RACE RESULT</span><strong>+${summary.xp}</strong><span>${esc(this.t('progress.xpUnit'))}</span></div><p class="reward-level">${esc(this.t('progress.level', { level: summary.level }))}</p>${championship}<section class="new-achievements"><h3>${esc(this.t('rewards.achievements'))}</h3><ul>${achievements}</ul></section><div class="res-actions"><button class="btn btn-primary" data-nav data-act="reward-again">${esc(this.t(summary.championshipRound !== undefined ? 'championship.continue' : 'menu.again'))}</button><button class="btn" data-nav data-act="garage">${esc(this.t('garage.title'))}</button><button class="btn" data-nav data-act="title">${esc(this.t('menu.title'))}</button></div>`
  }

  // ─── settings ────────────────────────────────────────────────────

  private buildSettings(): void {
    const el = this.screens.get('settings')?.querySelector<HTMLElement>('[data-settings]')
    if (!el) return
    const d = this.save.data
    const range = (key: keyof SaveData, label: string, min: number, max: number, step: number) =>
      `<label class="row"><span>${esc(this.t(label))}</span><input type="range" data-nav data-key="${key}" min="${min}" max="${max}" step="${step}" value="${d[key] as number}"><output>${fmtRange(key, d[key] as number)}</output></label>`
    const toggle = (key: keyof SaveData, label: string) => `<label class="row"><span>${esc(this.t(label))}</span><button class="switch${d[key] ? ' on' : ''}" data-nav data-toggle="${key}" role="switch" aria-checked="${!!d[key]}"><i></i></button></label>`
    const seg = (key: string, label: string, opts: [string, string][], value: string) =>
      `<div class="row"><span>${esc(label)}</span><div class="seg">${opts.map(([v, l]) => `<button class="opt${v === value ? ' on' : ''}" data-nav data-seg="${key}" data-v="${v}">${esc(l)}</button>`).join('')}</div></div>`
    el.innerHTML = `
      <h2 class="panel-title" data-i18n="settings.title">${esc(this.t('settings.title'))}</h2>
      <div class="settings-grid">
        <div><h4>${esc(this.t('settings.audio'))}</h4>
          ${range('musicVolume', 'settings.music', 0, 1, 0.05)}
          ${range('sfxVolume', 'settings.sfx', 0, 1, 0.05)}
          ${toggle('muted', 'settings.mute')}
          <h4>${esc(this.t('settings.controls'))}</h4>
          ${range('sensitivity', 'settings.sensitivity', 0.5, 2, 0.1)}
          ${toggle('autoGas', 'settings.autoGas')}
        </div>
        <div><h4>${esc(this.t('settings.display'))}</h4>
          ${seg('quality', this.t('settings.quality'), (['low', 'medium', 'high'] as Quality[]).map(q => [q, this.t(`settings.quality.${q}`)]), d.quality)}
          ${toggle('reducedMotion', 'settings.shake')}
          <h4>${esc(this.t('settings.language'))}</h4>
          ${seg('locale', this.t('settings.language'), [['zh-CN', '中文'], ['en', 'English']], this.i18n.locale)}
          <div class="row"><span>${esc(this.t('settings.tutorial'))}</span><button class="btn btn-small${d.tutorialDone ? '' : ' done'}" data-nav data-tutorial-reset>↺</button></div>
        </div>
      </div>
      <div class="modal-actions"><button class="btn btn-primary" data-nav data-act="back"><span>${esc(this.t('menu.back'))}</span></button></div>`
    el.querySelectorAll<HTMLInputElement>('input[type=range]').forEach(inp =>
      inp.addEventListener('input', () => {
        const key = inp.dataset.key as keyof SaveData
        const v = Number(inp.value)
        inp.nextElementSibling!.textContent = fmtRange(key, v)
        this.actions.settings({ [key]: v } as Partial<SaveData>)
        if (key === 'sfxVolume') this.audio.play('uiMove')
      }),
    )
    el.querySelectorAll<HTMLElement>('[data-toggle]').forEach(btn =>
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle as keyof SaveData
        const v = !this.save.data[key]
        this.actions.settings({ [key]: v } as Partial<SaveData>)
        btn.classList.toggle('on', v)
        btn.setAttribute('aria-checked', String(v))
        this.audio.play('uiMove')
      }),
    )
    el.querySelectorAll<HTMLElement>('[data-seg]').forEach(btn =>
      btn.addEventListener('click', () => {
        const key = btn.dataset.seg!
        const v = btn.dataset.v!
        this.audio.play('uiMove')
        if (key === 'locale') this.actions.settings({ locale: v as Locale })
        else this.actions.settings({ quality: v as Quality })
        btn.parentElement!.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o === btn))
        if (key === 'locale') requestAnimationFrame(() => this.current().querySelector<HTMLElement>(`[data-seg="locale"][data-v="${v}"]`)?.focus())
      }),
    )
    el.querySelector<HTMLElement>('[data-tutorial-reset]')?.addEventListener('click', e => {
      this.actions.settings({ tutorialDone: false })
      ;(e.currentTarget as HTMLElement).classList.add('done')
      this.audio.play('uiSelect')
    })
  }

  refreshSettings(): void {
    const focused = document.activeElement as HTMLElement | null
    const sel = focused?.dataset.key ? `[data-key="${focused.dataset.key}"]` : focused?.dataset.toggle ? `[data-toggle="${focused.dataset.toggle}"]` : ''
    this.buildSettings()
    if (sel && this.screen === 'settings') this.current().querySelector<HTMLElement>(sel)?.focus()
  }

  // ─── leaderboard ─────────────────────────────────────────────────

  private renderBoard(): void {
    const board = this.save.data.leaderboard
    const el = this.q('leaderboard', '[data-board]')
    if (!board.length) {
      el.innerHTML = `<p class="empty">${esc(this.t('board.empty'))}</p>`
      return
    }
    el.innerHTML = `<table class="table"><thead><tr><th>${esc(this.t('board.rank'))}</th><th>${esc(this.t('board.name'))}</th><th>${esc(this.t('board.place'))}</th><th>${esc(this.t('board.time'))}</th></tr></thead><tbody>${board
      .map((e, i) => `<tr class="${i < 3 ? `top top${i + 1}` : ''}"><td class="rank">${i + 1}</td><td class="who">${this.avatar(e.character)}<span>${esc(e.name)}</span></td><td>${esc(this.placeText(e.place))}</td><td class="mono">${formatTime(e.time)}</td></tr>`)
      .join('')}</tbody></table>`
  }

  private avatar(id: string): string {
    const img = this.portraits.get(id)
    const c = characterById(id)
    return `<span class="avatar" style="--c:${c.ui}">${img ? `<img src="${img}" alt="">` : ''}</span>`
  }

  private placeText(place: number): string {
    return this.t(`hud.place.${place}`)
  }

  // ─── results ─────────────────────────────────────────────────────

  showResults(result: RaceResult, personalBest = false): void {
    this.result = result
    this.personalBest = personalBest
    this.resultSaved = false
    this.renderResults(result, personalBest)
    this.show('results')
    requestAnimationFrame(() => this.current().querySelector<HTMLElement>('[data-act="again"]')?.focus())
  }

  private renderResults(r: RaceResult, personalBest = false): void {
    const head = r.place === 1 ? this.t('results.win') : r.place <= 3 ? this.t('results.podium') : this.t('results.place', { place: this.placeText(r.place) })
    const el = this.q('results', '[data-results]')
    const rows = r.rows
      .map(
        (row, i) =>
          `<li class="${row.me ? 'me' : row.isFriend ? 'friend' : ''}" style="--i:${i};--c:${characterById(row.character).ui}"><b class="pos p${row.place}">${row.place}</b>${this.avatar(row.character)}<span class="nm">${esc(this.t(`char.${row.character}.name`))}${row.me ? ` <em>${esc(this.save.data.playerName)}</em>` : row.label ? ` <em class="friend-tag">★ ${esc(row.label)}</em>` : ''}</span><span class="mono">${row.estimated ? `<small>${esc(this.t('results.estimated'))}</small> ` : ''}${formatTime(row.time)}</span></li>`,
      )
      .join('')
    const winProf = emoteProfileFor(r.character)
    const coopBanner = r.coopSummary
      ? `<div class="coop-result-banner ${r.coopSummary.won ? 'win' : ''}">🤝 ROOM ${esc(r.coopSummary.code)} · ${r.coopSummary.subMode === 'coop-team' ? `SQUAD ${r.coopSummary.squadScore} vs RIVALS ${r.coopSummary.rivalScore} — ${r.coopSummary.won ? 'CO-OP VICTORY!' : 'GREAT TEAM RUN!'}` : r.coopSummary.won ? 'FRIEND RACE CHAMPION!' : 'FRIEND RACE COMPLETE!'}</div>`
      : ''
    const scoreControls = r.mode === 'practice'
      ? `<p class="res-practice-note">${esc(this.t('practice.noProgress'))}</p>`
      : `<div class="res-save" data-save>
          <label><span>${esc(this.t('results.name'))}</span><input type="text" maxlength="16" data-nav data-name value="${esc(this.save.data.playerName)}"></label>
          <button class="btn btn-small" data-nav data-act="save-name">${esc(this.t('results.save'))}</button>
        </div>
        <p class="res-rank" data-rank></p>`
    const recordBadge = personalBest ? `<p class="res-record">${esc(this.t('results.newRecord'))}</p>` : ''
    const collectControl = r.mode === 'practice' ? '' : `<button class="btn btn-primary" data-nav data-act="collect"><span>${esc(this.t('rewards.collect'))}</span></button>`
    el.innerHTML = `
      <div class="panel res-main place-${Math.min(4, r.place)}">
        <div class="res-badge"><b>${r.place}</b><span>${esc(this.i18n.locale === 'en' ? ordinalSuffix(r.place) : '')}</span></div>
        ${r.place === 1 ? `<div class="mvp-badge">⭐ MVP · ${esc(this.t(`char.${r.character}.name`))} · ${esc(winProf.victoryLine)}</div>` : ''}
        <h2 class="res-head">${esc(head)}</h2>
        ${coopBanner}
        ${r.place === 1 ? '<div class="crowd-cheer">💗 🐱 💖 🐶 💗 <b>THE PET CROWD IS CHEERING FOR YOU!</b> 💖 🐾 💗</div>' : ''}
        <p class="result-mode">${esc(this.t(`mode.${r.mode}`))}</p>${recordBadge}
        <div class="res-stats"><div><span>${esc(this.t('results.time'))}</span><b class="mono">${formatTime(r.time)}</b></div><div><span>${esc(this.t('results.bestLap'))}</span><b class="mono">${r.bestLap ? formatTime(r.bestLap) : '—'}</b></div></div>
        ${scoreControls}
        <div class="res-actions">
          ${r.coopSummary ? `<button class="btn btn-primary" data-nav data-act="coop-lobby-return"><span>🤝 Co-op Lobby</span></button>` : ''}
          ${collectControl}
          <button class="btn btn-primary" data-nav data-act="again"><span>${esc(this.t('menu.again'))}</span></button>
          ${r.mode === 'practice' ? '' : `<button class="btn" data-nav data-act="replay"><span>${esc(this.t('menu.replay'))}</span></button>`}
          <button class="btn" data-nav data-act="change"><span>${esc(this.t('menu.change'))}</span></button>
          <button class="btn" data-nav data-act="title"><span>${esc(this.t('menu.title'))}</span></button>
        </div>
      </div>
      <div class="panel res-table"><h3 class="panel-title">${esc(this.t('results.title'))}</h3><ol>${rows}</ol></div>`
    const name = el.querySelector<HTMLInputElement>('[data-name]')
    name?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault()
          this.saveResult()
        }
        e.stopPropagation()
      })
    if (this.resultSaved && r.mode !== 'practice') this.markSaved()
  }

  private saveResult(): void {
    if (!this.result || this.resultSaved || this.result.mode === 'practice') return
    const input = this.current().querySelector<HTMLInputElement>('[data-name]')
    const name = (input?.value.trim() || 'PLAYER').slice(0, 16)
    const r = this.result
    const { board, rank } = insertEntry(this.save.data.leaderboard, { name, character: r.character, time: r.time, place: r.place, bestLap: r.bestLap, at: Date.now() })
    this.save.update({ leaderboard: board, playerName: name })
    this.resultSaved = true
    this.savedRank = rank
    this.audio.play(rank >= 0 ? 'lap' : 'uiSelect')
    this.markSaved()
    this.current().querySelector<HTMLElement>('[data-act="again"]')?.focus()
  }

  private savedRank = -1

  private markSaved(): void {
    const box = this.current().querySelector<HTMLElement>('[data-save]')
    if (box) box.innerHTML = `<span class="saved">✓ ${esc(this.t('results.saved'))}</span>`
    const rank = this.current().querySelector<HTMLElement>('[data-rank]')
    if (rank) rank.textContent = this.savedRank >= 0 ? this.t('results.rank', { rank: this.savedRank + 1 }) : this.t('results.norank')
  }

  // ─── HUD ─────────────────────────────────────────────────────────

  updateHud(s: HudState, dt: number): void {
    this.lastHud = s
    const scr = this.screens.get('hud')!
    // Place.
    if (s.place !== this.lastPlace) {
      const num = this.q('hud', '[data-place-num]')
      const suf = this.q('hud', '[data-place-suf]')
      num.textContent = String(s.place)
      suf.textContent = this.i18n.locale === 'en' ? ordinalSuffix(s.place) : '名'
      const place = this.q('hud', '[data-place]')
      place.dataset.p = String(Math.min(4, s.place))
      place.classList.toggle('zh', this.i18n.locale !== 'en')
      if (this.lastPlace) retrigger(place, 'pop')
      this.lastPlace = s.place
    }
    this.q('hud', '[data-lap]').textContent = `${s.lap}/${s.laps}`
    this.q('hud', '[data-time]').textContent = formatTime(s.time)
    this.q('hud', '[data-speed]').textContent = String(Math.round(s.speed * 3.6))
    const nitro = Math.max(0, Math.min(1, (s as HudState & { nitro?: number }).nitro ?? 0))
    this.q('hud', '[data-nitro-fill]').style.width = `${Math.round(nitro * 100)}%`
    const teamScore = this.q('hud', '[data-team-score]')
    if (s.coopScore) {
      teamScore.hidden = false
      teamScore.textContent = s.coopScore.subMode === 'coop-team'
        ? `🤝 ROOM ${s.coopScore.code} · SQUAD ${s.coopScore.squad} vs RIVALS ${s.coopScore.rivals}`
        : `🤝 ROOM ${s.coopScore.code} · ${s.coopScore.friends} FRIENDS`
    } else if (s.teamScore) {
      teamScore.hidden = false
      teamScore.textContent = this.t('hud.teamScore', { cats: s.teamScore.cats, dogs: s.teamScore.dogs })
    } else {
      teamScore.hidden = true
    }
    // Racer power (Q): unique pet superpower with cooldown bar.
    const powerEl = this.q('hud', '[data-power]')
    powerEl.hidden = !s.power
    if (s.power) {
      this.q('hud', '[data-power-name]').textContent = `⚡ ${s.power.name}`
      const fill = this.q('hud', '[data-power-fill]')
      fill.style.width = `${Math.round(s.power.ready * 100)}%`
      fill.style.background = s.power.color
      powerEl.classList.toggle('ready', s.power.ready >= 1)
      this.q('hud', '[data-power-key]').textContent = s.power.ready >= 1 ? 'Q · READY' : 'charging'
    }
    // Single right-column ultimate indicator is superseded by the bottom 5-skill action bar.
    const ultEl = this.q('hud', '[data-ultimate]')
    ultEl.hidden = true
    // Bottom-center 5-Skill Deck Action Bar (keys 1–5 or click/tap; F cycles next ready).
    const barEl = this.q('hud', '[data-skill-bar]')
    const hasSkills = Array.isArray(s.skills) && s.skills.length > 0 && !s.finished
    barEl.hidden = !hasSkills
    if (hasSkills) {
      if (!this.skillBarBuilt || barEl.children.length !== s.skills.length) {
        barEl.innerHTML = s.skills.map(sk => `
          <button type="button" class="skill-btn" data-act="hud-skill" data-slot="${sk.slot}" style="--vc:${esc(sk.color)}" title="[${sk.key}] ${esc(sk.name)} (${esc(sk.catLabel)} · ${esc(sk.bonusTag)})">
            <span class="sb-head"><kbd>${sk.key}</kbd><small>${esc(sk.catShort)}</small></span>
            <span class="sb-ico" data-sb-ico>${sk.icon}</span>
            <span class="sb-lbl" data-sb-lbl>${esc(sk.name.split(' ')[0])}</span>
            <i class="sb-bar"><b data-sb-fill></b></i>
          </button>`).join('')
        this.skillBarBuilt = true
      }
      for (let i = 0; i < s.skills.length; i += 1) {
        const sk = s.skills[i]
        const btn = barEl.children[i] as HTMLElement
        if (btn.dataset.vfxId !== sk.id) {
          btn.dataset.vfxId = sk.id
          btn.style.setProperty('--vc', sk.color)
          btn.title = `[${sk.key}] ${sk.name} (${sk.catLabel} · ${sk.bonusTag})`
          const ico = btn.querySelector<HTMLElement>('[data-sb-ico]')
          if (ico) ico.textContent = sk.icon
        }
        const isReady = sk.ready >= 1
        btn.classList.toggle('ready', isReady)
        const fill = btn.querySelector<HTMLElement>('[data-sb-fill]')
        if (fill) {
          fill.style.width = `${Math.round(sk.ready * 100)}%`
          fill.style.background = sk.color
        }
        const lbl = btn.querySelector<HTMLElement>('[data-sb-lbl]')
        if (lbl) lbl.textContent = isReady ? sk.name.split(' ')[0] : `${Math.ceil(sk.cooldownLeft)}s`
      }
    }
    // Left-edge Stunt Column (30 default stunts + 10 emotes drawer).
    const stCol = this.q('hud', '[data-stunt-col]')
    stCol.hidden = !s.stunt || s.finished
    if (s.stunt && !s.finished) {
      const fireBtn = this.q('hud', '[data-stunt-fire]')
      fireBtn.classList.toggle('ready', s.stunt.ready >= 1)
      fireBtn.style.setProperty('--vc', s.stunt.color)
      const comboBadge = s.stunt.combo > 1 ? ` ×${s.stunt.combo}` : ''
      const keyEl = this.q('hud', '[data-stunt-key]')
      if (keyEl) keyEl.textContent = s.stunt.keyHint
      this.q('hud', '[data-stunt-score]').textContent = `${s.stunt.points} PTS${comboBadge}`
      this.q('hud', '[data-stunt-count]').textContent = `${s.stunt.uniqueDone}/30`
      this.q('hud', '[data-stunt-name]').textContent = s.stunt.activeName ?? `${s.stunt.icon} #${s.stunt.num} ${s.stunt.name}`
      const sfFill = this.q('hud', '[data-stunt-fill]')
      sfFill.style.width = `${Math.round(s.stunt.ready * 100)}%`
      sfFill.style.background = s.stunt.color
    }
    // Live hold-key chord guide bar (also synced on keydown/keyup for Character Select).
    this.syncChordBar()
    // Cute pet emote button (X+1..0 / G).
    const emoEl = this.q('hud', '[data-emote]')
    emoEl.hidden = !s.emote
    if (s.emote) {
      this.q('hud', '[data-emote-name]').textContent = `${s.emote.icon} ${s.emote.name}`
      const emoKey = this.q('hud', '[data-emote-key]')
      const curEmote = s.emote.id ? emoteById(s.emote.id) : null
      if (emoKey) emoKey.textContent = curEmote ? `${emoteKeyHint(curEmote)} · G` : 'X+1–0 · G'
      emoEl.classList.toggle('ready', s.emote.ready >= 1)
    }
    // Item slot + roulette.
    const slot = this.q('hud', '[data-itemslot]')
    const icon = this.q('hud', '[data-item-icon]')
    const name = this.q('hud', '[data-item-name]')
    const key = this.q('hud', '[data-item-key]')
    slot.hidden = !s.itemsEnabled
    name.hidden = !s.itemsEnabled
    key.hidden = !s.itemsEnabled
    if (!s.itemsEnabled) {
      this.rouletteTimer = 0
      slot.className = 'itemslot'
      slot.dataset.item = ''
      icon.innerHTML = ''
      name.textContent = ''
      key.innerHTML = ''
    } else if (s.rolling) {
      this.rouletteTimer -= dt
      if (this.rouletteTimer <= 0) {
        this.rouletteTimer = 0.07
        this.rouletteIndex = (this.rouletteIndex + 1) % ITEM_KINDS.length
        icon.innerHTML = ITEM_ICONS[ITEM_KINDS[this.rouletteIndex]]
        this.audio.play('tick')
      }
      slot.className = 'itemslot rolling'
      name.textContent = ''
      key.innerHTML = ''
    } else if (s.item) {
      if (slot.dataset.item !== s.item || !slot.classList.contains('ready')) {
        icon.innerHTML = ITEM_ICONS[s.item]
        slot.className = 'itemslot ready'
        retrigger(slot, 'pop')
        name.textContent = this.t(`item.${s.item}`)
      }
      key.innerHTML = this.input.method === 'touch' ? '' : this.t('hud.useItem', { key: this.input.method === 'gamepad' ? PAD_GLYPH.X : keyCap('E', true) })
    } else if (slot.dataset.item || slot.classList.contains('ready') || slot.classList.contains('rolling')) {
      icon.innerHTML = ''
      slot.className = 'itemslot'
      name.textContent = ''
      key.innerHTML = ''
    }
    slot.dataset.item = s.rolling ? '' : (s.item ?? '')
    slot.classList.toggle('shielded', s.shield > 0)
    // Drift meter.
    const drift = this.q('hud', '[data-drift]')
    drift.classList.toggle('on', s.drifting)
    drift.dataset.tier = String(s.driftTier)
    const bars = drift.querySelectorAll<HTMLElement>('i')
    bars.forEach((b, i) => b.style.setProperty('--f', String(Math.max(0, Math.min(1, s.driftCharge - i)))))
    // Speed lines + warnings.
    const lines = this.q('hud', '[data-speedlines]')
    lines.style.opacity = s.boost ? '0.85' : s.speed > 26 ? String(Math.min(0.35, (s.speed - 26) / 20)) : '0'
    const warn = this.q('hud', '[data-warn]')
    const w = s.wrongWay ? this.t('hud.wrongWay') : s.beeWarning ? this.t('hud.beeWarning') : ''
    if (warn.textContent !== w) warn.textContent = w
    warn.classList.toggle('on', !!w)
    warn.classList.toggle('bee', !s.wrongWay && s.beeWarning)
    // Tutorial card during the intro/countdown.
    const tut = this.q('hud', '[data-tutorial]')
    const showTut = this.tutorialShown && (s.phase === 'intro' || s.phase === 'countdown')
    tut.classList.toggle('on', showTut)
    const skip = this.q('hud', '[data-skip]')
    const skipOn = s.phase === 'intro'
    skip.classList.toggle('on', skipOn)
    if (skipOn && !skip.innerHTML) skip.innerHTML = `<button class="btn btn-small" data-act="skip">${this.t('hint.skip', { ok: this.input.method === 'gamepad' ? PAD_GLYPH.A : this.input.method === 'touch' ? '▶' : keyCap('Enter', true) })}</button>`
    if (!skipOn && skip.innerHTML) skip.innerHTML = ''
    // Toast timer.
    if (this.toastTimer > 0) {
      this.toastTimer -= dt
      if (this.toastTimer <= 0) this.q('hud', '[data-toast]').classList.remove('on')
    }
    this.drawMap(s)
    scr.classList.toggle('done', s.finished)
  }

  private drawMap(s: HudState): void {
    if (!this.outline) return
    const c = this.mapCanvas
    const W = c.width
    const pad = 16
    const b = this.mapBounds
    const scale = (W - pad * 2) / Math.max(b.maxX - b.minX, b.maxZ - b.minZ)
    const ox = pad + ((W - pad * 2) - (b.maxX - b.minX) * scale) / 2
    const oz = pad + ((W - pad * 2) - (b.maxZ - b.minZ) * scale) / 2
    // World +X points right on screen when looking from above with +Z down; flip X so the map matches the 3D view from the start.
    const px = (x: number) => W - (ox + (x - b.minX) * scale)
    const pz = (z: number) => oz + (z - b.minZ) * scale
    if (!this.mapBase) {
      const base = document.createElement('canvas')
      base.width = base.height = W
      const g = base.getContext('2d')!
      const path = (pts: [number, number][], close: boolean) => {
        g.beginPath()
        pts.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))))
        if (close) g.closePath()
      }
      g.lineJoin = g.lineCap = 'round'
      for (const [pts, close, w1, w2, col] of [
        [this.outline.short, false, 11, 6, '#ffd1ec'],
        [this.outline.main, true, 15, 9, '#fff6ec'],
      ] as [[number, number][], boolean, number, number, string][]) {
        path(pts, close)
        g.strokeStyle = '#2b1633'
        g.lineWidth = w1
        g.stroke()
        g.strokeStyle = col
        g.lineWidth = w2
        g.stroke()
      }
      const [sx, sz] = this.outline.main[0]
      g.fillStyle = '#2b1633'
      g.fillRect(px(sx) - 7, pz(sz) - 2.5, 14, 5)
      g.fillStyle = '#fff'
      g.fillRect(px(sx) - 6, pz(sz) - 1.5, 5, 3)
      g.fillRect(px(sx) + 1, pz(sz) - 1.5, 5, 3)
      this.mapBase = base
    }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, W, W)
    g.drawImage(this.mapBase, 0, 0)
    const dots = [...s.map].sort((a, b2) => Number(a.me) - Number(b2.me) || Number(!!a.friend) - Number(!!b2.friend) || b2.place - a.place)
    for (const d of dots) {
      const r = d.me ? 8.5 : d.friend ? 7.5 : 6
      if (d.friend) {
        g.beginPath()
        g.arc(px(d.x), pz(d.z), r + 3.5, 0, Math.PI * 2)
        g.fillStyle = 'rgba(66, 242, 216, 0.35)'
        g.fill()
      }
      g.beginPath()
      g.arc(px(d.x), pz(d.z), r, 0, Math.PI * 2)
      g.fillStyle = d.friend ? '#42f2d8' : d.color
      g.fill()
      g.lineWidth = d.me ? 3.5 : d.friend ? 3 : 2.5
      g.strokeStyle = d.me || d.friend ? '#ffffff' : '#2b1633'
      g.stroke()
    }
  }

  countdown(n: number): void {
    const el = this.q('hud', '[data-count]')
    el.textContent = n > 0 ? String(n) : ''
    el.dataset.n = String(n)
    if (n > 0) retrigger(el, 'go')
  }

  banner(kind: 'lap' | 'final' | 'go' | 'finish' | 'wrong', vars: Record<string, string | number> = {}): void {
    const el = this.q('hud', '[data-banner]')
    const text = kind === 'go' ? this.t('hud.go') : kind === 'lap' ? this.t('hud.lapBanner', vars) : kind === 'final' ? this.t('hud.finalLap') : kind === 'finish' ? this.t('hud.finish') : this.t('hud.wrongWay')
    el.textContent = text
    el.className = `banner k-${kind}`
    retrigger(el, 'show')
  }

  toast(key: string, vars: Record<string, string | number> = {}): void {
    const v: Record<string, string | number> = {}
    for (const [k, val] of Object.entries(vars)) v[k] = typeof val === 'string' && val.startsWith('char.') ? this.t(val) : val
    const el = this.q('hud', '[data-toast]')
    el.textContent = this.t(key, v)
    retrigger(el, 'on')
    this.toastTimer = 1.6
  }

  hurt(kind: 'bee' | 'taffy' | 'blocked'): void {
    const v = this.q('hud', '[data-vignette]')
    v.dataset.kind = kind
    retrigger(v, 'on')
    if (kind === 'blocked') this.toast('toast.blocked')
  }

  placeChange(up: boolean): void {
    if (up) this.toast('toast.overtake')
  }

  itemReady(_kind: ItemKind): void {
    // The slot pop animation already signals it.
  }

  hint(hint: Hint): void {
    this.hintKey = hint
    const el = this.q('hud', '[data-hint]')
    if (hint === 'none') {
      el.classList.remove('on')
      return
    }
    const m = this.input.method
    const caps = {
      up: m === 'keyboard' ? `${keyCap('W')}/${keyCap('↑')}` : '',
      left: keyCap('A'),
      right: keyCap('D'),
      space: keyCap('Space', true),
      shift: keyCap('Shift', true),
      e: keyCap('E', true),
      rt: PAD_GLYPH.RT,
      lt: PAD_GLYPH.LT,
      rb: PAD_GLYPH.RB,
      x: PAD_GLYPH.X,
      stick: PAD_GLYPH.LS,
    }
    const perMethod = hint === 'drive' || hint === 'drift' || hint === 'item'
    const key = perMethod ? `hint.${hint}.${m}` : `hint.${hint}`
    el.innerHTML = this.t(key, caps)
    retrigger(el, 'on')
  }

  /** First-run control card shown during the flyover/countdown. */
  /** Character intro: name and motto flash on the HUD while the racer's theme plays. */
  showIntroCard(id: string): void {
    const el = this.q('hud', '[data-intro]')
    const theme = CHARACTER_THEMES[id as keyof typeof CHARACTER_THEMES]
    const pwr = powerFor(characterById(id).id)
    const emote = emoteProfileFor(id)
    const loadout = this.currentVfxLoadout()
    const skillChips = VFX_CATEGORIES.map((cat, idx) => {
      const def = vfxById(loadout[cat])
      const meta = VFX_CATEGORY_META[cat]
      return `<span class="ip-vfx" style="--vc:${esc(def.color)}"><kbd>${idx + 1}</kbd> ${def.icon} ${esc(meta.short)}: ${esc(def.name.split(' ')[0])}</span>`
    }).join('')
    el.innerHTML = `
      <b>${esc(this.t(`char.${id}.name`))}</b>
      <span class="intro-motto">${esc(emote.greeting || theme?.motto || '')}</span>
      <div class="intro-powers">
        <span class="ip-pwr"><kbd>Q</kbd> ⚡ ${esc(pwr?.name ?? 'Superpower')}</span>
        <span class="ip-stunt"><kbd>T–V</kbd>+<kbd>1–6</kbd> / <kbd>Z</kbd> 30 Stunts</span>
        <span class="ip-emo"><kbd>X</kbd>+<kbd>1–0</kbd> / <kbd>G</kbd> ${this.save.data.equippedEmoteId ? emoteById(this.save.data.equippedEmoteId).icon : '💖'} Emotes</span>
      </div>
      <div class="intro-skills">${skillChips}</div>
      <span class="intro-draft-note">⚔️ Rivals drafted 5 different skills · Tap <kbd>1–5</kbd> or <kbd>F</kbd> · Press <kbd>H</kbd> for full Key Guide</span>
      <div class="intro-keys">
        <span><kbd>WASD</kbd> Drive</span>
        <span><kbd>SPACE</kbd> Drift</span>
        <span><kbd>SHIFT</kbd> Nitro</span>
        <span><kbd>E</kbd> Item</span>
      </div>`
    el.hidden = false
    el.classList.remove('play')
    void el.offsetWidth
    el.classList.add('play')
    window.clearTimeout(this.introTimer)
    this.introTimer = window.setTimeout(() => { el.hidden = true }, 4200)
  }

  showTutorial(on: boolean): void {
    this.tutorialShown = on
    if (!on) return
    const m = this.input.method
    const rows: [string, string][] =
      m === 'gamepad'
        ? [
            ['tutorial.steer', PAD_GLYPH.LS],
            ['tutorial.gas', PAD_GLYPH.RT],
            ['tutorial.brake', PAD_GLYPH.LT],
            ['tutorial.drift', PAD_GLYPH.RB],
            ['tutorial.nitro', PAD_GLYPH.Y],
            ['tutorial.item', PAD_GLYPH.X],
            ['tutorial.power', '<kbd class="cap">LB</kbd>'],
            ['tutorial.ultimate', '<kbd class="cap">LS</kbd>'],
            ['tutorial.emote', '<kbd class="cap">↑</kbd>'],
            ['tutorial.pause', PAD_GLYPH.START],
          ]
        : m === 'touch'
          ? [
              ['tutorial.steer', '<kbd class="cap wide">◀ ▶</kbd>'],
              ['tutorial.drift', `<kbd class="cap wide">${this.t('touch.drift')}</kbd>`],
              ['tutorial.nitro', `<kbd class="cap wide">${this.t('touch.nitro')}</kbd>`],
              ['tutorial.item', `<kbd class="cap wide">${this.t('touch.item')}</kbd>`],
              ['tutorial.power', '<kbd class="cap wide">⚡ Q</kbd>'],
              ['tutorial.ultimate', `<kbd class="cap wide">${this.t('touch.ultimate')}</kbd>`],
              ['tutorial.emote', `<kbd class="cap wide">${this.t('touch.emote')}</kbd>`],
              ['tutorial.brake', `<kbd class="cap wide">${this.t('touch.brake')}</kbd>`],
            ]
          : [
              ['tutorial.steer', `${keyCap('A')}${keyCap('D')} / ${keyCap('←')}${keyCap('→')}`],
              ['tutorial.gas', `${keyCap('W')} / ${keyCap('↑')}`],
              ['tutorial.brake', `${keyCap('S')} / ${keyCap('↓')}`],
              ['tutorial.drift', keyCap('Space', true)],
              ['tutorial.nitro', keyCap('Shift', true)],
              ['tutorial.item', keyCap('E', true)],
              ['tutorial.power', keyCap('Q', true)],
              ['tutorial.ultimate', `${keyCap('1')}–${keyCap('5')} / ${keyCap('F')}`],
              ['tutorial.stunt', `${keyCap('T')}–${keyCap('V')}+${keyCap('1')}–${keyCap('6')} / ${keyCap('Z')}`],
              ['tutorial.emote', `${keyCap('X')}+${keyCap('1')}–${keyCap('0')} / ${keyCap('G')}`],
              ['tutorial.pause', `${keyCap('Esc', true)} · ${keyCap('H')} Guide`],
            ]
    this.q('hud', '[data-tutorial]').innerHTML = `<h3 class="panel-title">${esc(this.t('tutorial.title'))}</h3><ul>${rows.map(([k, v]) => `<li><span>${esc(this.t(k))}</span><span class="keys">${v}</span></li>`).join('')}</ul><p class="tip">${esc(this.t('tutorial.tip1'))}</p><p class="tip">${esc(this.t('tutorial.tip2'))}</p><p class="tip">${esc(this.t('hint.startBoost'))}</p>`
  }

  resetHud(): void {
    const hud = this.screens.get('hud')!
    for (const sel of ['[data-count]', '[data-banner]', '[data-toast]', '[data-hint]']) {
      const el = hud.querySelector<HTMLElement>(sel)!
      el.classList.remove('on', 'show', 'go')
      if (sel === '[data-count]') el.textContent = ''
    }
    this.hintKey = 'none'
    this.lastPlace = 0
    const slot = this.q('hud', '[data-itemslot]')
    slot.className = 'itemslot'
    slot.dataset.item = ''
    this.q('hud', '[data-item-icon]').innerHTML = ''
    this.q('hud', '[data-item-name]').textContent = ''
    this.hudDrawer = 'closed'
    this.renderHudDrawer()
    hud.classList.remove('done')
  }

  // ─── navigation ──────────────────────────────────────────────────

  /** Per-frame: gamepad navigation for menus. */
  frame(dt: number): void {
    this.navCooldown -= dt
    if (this.screen === 'hud' || this.screen === 'boot') return
    const m = this.input.move
    if (Math.abs(m.x) < 0.5 && Math.abs(m.y) < 0.5) this.navCooldown = Math.min(this.navCooldown, 0)
    if (this.navCooldown <= 0 && this.input.method === 'gamepad') {
      if (m.y > 0.6) this.nav('up')
      else if (m.y < -0.6) this.nav('down')
      else if (m.x > 0.6) this.nav('right')
      else if (m.x < -0.6) this.nav('left')
      else return this.padButtons()
      this.navCooldown = 0.2
    }
    this.padButtons()
  }

  private padButtons(): void {
    if (this.input.method !== 'gamepad') return
    if (this.input.consume('confirm')) {
      const el = document.activeElement as HTMLElement | null
      if (el && this.current().contains(el)) el.click()
    }
    if (this.input.consume('back')) this.back()
    if (this.screen === 'pause' && this.input.consume('pause')) this.actions.resume()
  }

  private onGlobalKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null
    const typing = target instanceof HTMLInputElement && (target.type === 'text' || target.type === 'search') || target instanceof HTMLTextAreaElement
    if (typing) return
    if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && this.screen !== 'boot') {
      e.preventDefault()
      this.setKeyGuide(!this.keyGuideOpen)
      return
    }
    if (e.key === 'Escape' && this.keyGuideOpen) {
      e.preventDefault()
      e.stopPropagation()
      this.setKeyGuide(false)
    }
  }

  private setKeyGuide(open: boolean): void {
    this.keyGuideOpen = open
    const el = this.root.querySelector<HTMLElement>('[data-key-guide]')
    if (!el) return
    if (!open) {
      el.hidden = true
      el.innerHTML = ''
      return
    }
    const modeNote = this.screen === 'hud'
      ? 'Click any stunt or emote below to fire it live in the race!'
      : this.screen === 'select'
        ? 'Click any stunt or emote below to preview it live on the 3D kart!'
        : 'Hold a modifier key + press a number during any race or on Character Select!'
    const catSections = STUNT_CATEGORIES.map(cat => {
      const meta = STUNT_CATEGORY_KEY[cat]
      const list = stuntsInCategory(cat)
      return `
        <section class="guide-cat" style="--gc:${esc(meta.color)}">
          <header class="guide-cat-head">
            <span class="gc-title">${meta.icon} ${esc(STUNT_CATEGORY_LABEL[cat].toUpperCase())}</span>
            <span class="gc-combo">Hold <kbd>${esc(meta.key)}</kbd> + <kbd>1–6</kbd> <small>(tap ${esc(meta.key)} cycles)</small></span>
          </header>
          <div class="guide-rows">
            ${list.map(st => {
              const parts = stuntKeyParts(st)
              return `<button type="button" class="guide-row" data-act="guide-stunt" data-id="${st.id}" style="--vc:${esc(st.color)}" title="${esc(st.blurb)}">
                <span class="gr-keys"><kbd>${esc(parts.mod)}</kbd>+<kbd>${esc(parts.digit)}</kbd></span>
                <span class="gr-ico">${st.icon}</span>
                <span class="gr-name"><b>#${st.num}</b> ${esc(st.name)}</span>
                <small class="gr-pts">+${st.points} · ⚡${st.nitroGain}</small>
              </button>`
            }).join('')}
          </div>
        </section>`
    }).join('')
    const emoteSection = `
      <section class="guide-cat guide-cat-emotes" style="--gc:#ff7eb6">
        <header class="guide-cat-head">
          <span class="gc-title">💖 10 CUTE EMOTES</span>
          <span class="gc-combo">Hold <kbd>X</kbd> + <kbd>1–9</kbd>/<kbd>0</kbd> <small>(tap X or G quick-fires)</small></span>
        </header>
        <div class="guide-rows guide-rows-2col">
          ${EMOTE_CATALOG.map(em => {
            const parts = emoteKeyParts(em)
            return `<button type="button" class="guide-row" data-act="guide-emote" data-id="${em.id}" style="--vc:${esc(em.colors[0])}" title="${esc(em.line)}">
              <span class="gr-keys"><kbd>${esc(parts.mod)}</kbd>+<kbd>${esc(parts.digit)}</kbd></span>
              <span class="gr-ico">${em.icon}</span>
              <span class="gr-name"><b>#${em.num}</b> ${esc(em.name)}</span>
              <small class="gr-pts">${esc(em.motion.toUpperCase())}</small>
            </button>`
          }).join('')}
        </div>
      </section>`
    el.innerHTML = `
      <div class="guide-backdrop" data-act="close-key-guide"></div>
      <div class="panel guide-modal">
        <div class="guide-head">
          <div>
            <h2 class="panel-title">⌨️ Full Keyboard &amp; 30-Stunt Guide</h2>
            <p class="guide-sub">${esc(modeNote)}</p>
          </div>
          <button type="button" class="btn btn-small" data-act="close-key-guide">✕ Close (H / Esc)</button>
        </div>
        <div class="guide-core">
          <span><kbd>WASD</kbd>/<kbd>Arrows</kbd> Drive</span>
          <span><kbd>SPACE</kbd> Drift / Air Trick</span>
          <span><kbd>SHIFT</kbd> Nitro</span>
          <span><kbd>E</kbd> Use Item</span>
          <span><kbd>Q</kbd> Pet Power</span>
          <span><kbd>1–5</kbd>/<kbd>F</kbd> 5 Universe Skills</span>
          <span><kbd>Z</kbd> Quick Auto-30 Stunt</span>
          <span><kbd>G</kbd> Quick Emote</span>
          <span><kbd>C</kbd> Look Back</span>
          <span><kbd>P</kbd>/<kbd>Esc</kbd> Pause</span>
        </div>
        <div class="guide-grid">${catSections}${emoteSection}</div>
      </div>`
    el.hidden = false
  }

  private syncChordBar(): void {
    const bar = this.root.querySelector<HTMLElement>('[data-chord-bar]')
    if (!bar) return
    const allowed = (this.screen === 'hud' || this.screen === 'select') && !this.keyGuideOpen
    const chord = allowed ? this.input.activeChord : null
    if (chord === this.lastChordShown) return
    this.lastChordShown = chord
    if (!chord) {
      bar.hidden = true
      bar.innerHTML = ''
      return
    }
    bar.dataset.mode = this.screen
    if (chord === 'emotes') {
      bar.style.setProperty('--cc', '#ff7eb6')
      bar.innerHTML = `
        <div class="cb-head"><span>💖 HOLD <kbd>X</kbd> · 10 EMOTES</span><small>Press 1–9 or 0 (release fast = quick emote)</small></div>
        <div class="cb-chips cb-emotes">
          ${EMOTE_CATALOG.map(em => {
            const p = emoteKeyParts(em)
            return `<button type="button" class="cb-chip" data-act="guide-emote" data-id="${em.id}" style="--vc:${esc(em.colors[0])}"><kbd>${esc(p.digit)}</kbd><span>${em.icon}</span><em>${esc(em.name)}</em></button>`
          }).join('')}
        </div>`
    } else {
      const meta = STUNT_CATEGORY_KEY[chord]
      const list = stuntsInCategory(chord)
      bar.style.setProperty('--cc', meta.color)
      bar.innerHTML = `
        <div class="cb-head"><span>${meta.icon} HOLD <kbd>${esc(meta.key)}</kbd> · ${esc(STUNT_CATEGORY_LABEL[chord].toUpperCase())}</span><small>Press 1–6 (release fast = next ${esc(STUNT_CATEGORY_LABEL[chord].slice(0, -1).toLowerCase())})</small></div>
        <div class="cb-chips">
          ${list.map(st => {
            const p = stuntKeyParts(st)
            return `<button type="button" class="cb-chip" data-act="guide-stunt" data-id="${st.id}" style="--vc:${esc(st.color)}"><kbd>${esc(p.digit)}</kbd><span>${st.icon}</span><em>${esc(st.name)}</em></button>`
          }).join('')}
        </div>`
    }
    bar.hidden = false
  }

  private onKey(e: KeyboardEvent): void {
    if (this.keyGuideOpen) return
    if (this.screen === 'hud' || this.screen === 'boot') return
    const target = e.target as HTMLElement
    const typing = target instanceof HTMLInputElement && target.type === 'text'
    if (e.key === 'Escape' || (e.key === 'Backspace' && !typing)) {
      if (this.screen === 'pause') return // main handles pause toggle
      e.preventDefault()
      this.back()
      return
    }
    if (typing) {
      if (e.key === 'Enter' && target.matches('[data-coop-code]')) {
        e.preventDefault()
        this.current().querySelector<HTMLElement>('[data-act="coop-join"]')?.click()
      }
      return
    }
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }[e.code] as 'up' | 'down' | 'left' | 'right' | undefined
    if (dir) {
      e.preventDefault()
      this.nav(dir)
    }
    if ((e.code === 'Space' || e.code === 'Enter') && target?.matches?.('[data-nav]')) {
      e.preventDefault()
      target.click()
    }
  }

  private nav(dir: 'up' | 'down' | 'left' | 'right'): void {
    const scr = this.current()
    const items = [...scr.querySelectorAll<HTMLElement>('[data-nav]')].filter(el => el.offsetParent !== null)
    if (!items.length) return
    const active = document.activeElement as HTMLElement
    const idx = items.indexOf(active)
    if (idx < 0) {
      items[0].focus()
      return
    }
    // Sliders and segmented options consume left/right.
    if ((dir === 'left' || dir === 'right') && active instanceof HTMLInputElement && active.type === 'range') {
      const step = Number(active.step) || 0.1
      active.value = String(Number(active.value) + (dir === 'right' ? step : -step))
      active.dispatchEvent(new Event('input'))
      return
    }
    // Spatial navigation: nearest element in the pressed direction.
    const r0 = active.getBoundingClientRect()
    const cx = r0.left + r0.width / 2
    const cy = r0.top + r0.height / 2
    let best: HTMLElement | null = null
    let bestScore = Infinity
    for (const el of items) {
      if (el === active) continue
      const r = el.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      const dx = x - cx
      const dy = y - cy
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy)
      if (along <= 4) continue
      const score = along + across * 2.2
      if (score < bestScore) {
        bestScore = score
        best = el
      }
    }
    if (best) {
      best.focus({ preventScroll: true })
      this.audio.play('uiMove')
    }
  }

  get hud(): HudState | undefined {
    return this.lastHud
  }
}

function fmtRange(key: keyof SaveData, v: number): string {
  return key === 'sensitivity' ? `${v.toFixed(1)}×` : `${Math.round(v * 100)}%`
}

function retrigger(el: HTMLElement, cls: string): void {
  el.classList.remove(cls)
  void el.offsetWidth
  el.classList.add(cls)
}
