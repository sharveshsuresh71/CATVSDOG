export type CoopSubMode = 'coop-team' | 'vs-friends'

export type CoopPlayer = {
  clientId: string
  name: string
  characterId: string
  kartId: string
  vfxId: string
  ready: boolean
  isHost: boolean
  slot: number
  finished: boolean
  finishTime: number
  place: number
  connected: boolean
}

export type CoopRoom = {
  code: string
  hostId: string
  trackId: string
  difficulty: 'easy' | 'medium' | 'hard'
  subMode: CoopSubMode
  status: 'lobby' | 'racing'
  seed: number
  players: CoopPlayer[]
}

export type CoopPose = {
  clientId: string
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  steer: number
  driftTier: number
  boost: boolean
  lap: number
  progressU: number
  place: number
  t: number
}

export type CoopRaceEvent = {
  clientId: string
  name: string
  characterId: string
  kind: 'power' | 'vfx' | 'stunt' | 'emote' | 'item' | 'finish'
  vfxId?: string
  stuntId?: string
  emoteId?: string
  time?: number
  at: number
}

export type CoopStickerEvent = {
  clientId: string
  name: string
  sticker: string
  at: number
}

export type CoopCallbacks = {
  onConnectionChange?: (connected: boolean) => void
  onRoomState?: (room: CoopRoom | null) => void
  onRaceStarted?: (room: CoopRoom) => void
  onPose?: (pose: CoopPose) => void
  onRaceEvent?: (event: CoopRaceEvent) => void
  onSticker?: (event: CoopStickerEvent) => void
  onNotice?: (text: string, isError?: boolean) => void
}

const CLIENT_ID_STORAGE_KEY = 'catvsdog.coop.clientId'

function loadOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY)
    if (existing && /^[a-zA-Z0-9_-]{6,48}$/.test(existing)) return existing
    const created = `c_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, created)
    return created
  } catch {
    return `c_${Math.random().toString(36).slice(2, 12)}`
  }
}

/** Auto-reconnecting WebSocket Co-op client sharing port 3000 (/ws/coop). */
export class CoopClient {
  clientId = loadOrCreateClientId()
  connected = false
  room: CoopRoom | null = null
  lanUrls: string[] = []
  private ws: WebSocket | null = null
  private reconnectTimer: number | null = null
  private pending: Record<string, unknown>[] = []
  private lastPoseSent = 0
  private lastProfile = { name: 'PLAYER', characterId: 'tiger', kartId: 'sports', vfxId: 'super-aura' }
  private closedByUser = false

  constructor(private readonly cb: CoopCallbacks) {}

  get isHost(): boolean {
    return !!this.room && this.room.hostId === this.clientId
  }

  get inRoom(): boolean {
    return !!this.room
  }

  get remotePlayers(): CoopPlayer[] {
    return this.room ? this.room.players.filter(p => p.clientId !== this.clientId) : []
  }

  connect(): void {
    this.closedByUser = false
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${proto}//${window.location.host}/ws/coop`
    try {
      const ws = new WebSocket(url)
      this.ws = ws
      ws.addEventListener('open', () => {
        this.connected = true
        this.cb.onConnectionChange?.(true)
        this.rawSend({ type: 'hello', clientId: this.clientId })
        // Rejoin automatically if we dropped out of an active room.
        if (this.room) {
          this.rawSend({ type: 'room:join', code: this.room.code, ...this.lastProfile })
        }
        while (this.pending.length > 0) {
          const item = this.pending.shift()
          if (item) this.rawSend(item)
        }
      })
      ws.addEventListener('message', ev => this.onMessage(ev.data))
      ws.addEventListener('close', () => {
        this.connected = false
        this.cb.onConnectionChange?.(false)
        this.ws = null
        if (!this.closedByUser) this.scheduleReconnect()
      })
      ws.addEventListener('error', () => {
        this.connected = false
        this.cb.onConnectionChange?.(false)
      })
    } catch {
      this.scheduleReconnect()
    }
    this.fetchLanInfo()
  }

  async fetchLanInfo(): Promise<void> {
    try {
      const res = await fetch('/api/coop/info')
      if (!res.ok) return
      const json = (await res.json()) as { lanUrls?: string[] }
      if (Array.isArray(json.lanUrls)) this.lanUrls = json.lanUrls
    } catch {
      // Offline / static fallback; share current window URL.
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      if (!this.closedByUser) this.connect()
    }, 1800)
  }

  private rawSend(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    } else {
      this.pending.push(payload)
      if (this.pending.length > 16) this.pending.shift()
      this.connect()
    }
  }

  createRoom(opts: { name: string; characterId: string; kartId: string; vfxId: string; trackId: string; difficulty: string; subMode: CoopSubMode }): void {
    this.lastProfile = { name: opts.name, characterId: opts.characterId, kartId: opts.kartId, vfxId: opts.vfxId }
    this.send({ type: 'room:create', ...opts })
  }

  joinRoom(code: string, opts: { name: string; characterId: string; kartId: string; vfxId: string }): void {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    this.lastProfile = { ...opts }
    this.send({ type: 'room:join', code: clean, ...opts })
  }

  leaveRoom(): void {
    if (this.room) {
      this.rawSend({ type: 'room:leave' })
      this.room = null
      this.cb.onRoomState?.(null)
    }
  }

  update(patch: Partial<{ name: string; characterId: string; kartId: string; vfxId: string; ready: boolean; trackId: string; difficulty: string; subMode: CoopSubMode; status: 'lobby' }>): void {
    if (patch.name) this.lastProfile.name = patch.name
    if (patch.characterId) this.lastProfile.characterId = patch.characterId
    if (patch.kartId) this.lastProfile.kartId = patch.kartId
    if (patch.vfxId) this.lastProfile.vfxId = patch.vfxId
    if (!this.room) return
    this.send({ type: 'room:update', ...patch })
  }

  sendSticker(sticker: string): void {
    if (!this.room) return
    this.rawSend({ type: 'room:sticker', sticker })
  }

  startRace(): void {
    if (!this.room || !this.isHost) return
    this.send({ type: 'race:start' })
  }

  /** Throttled 20 Hz kart pose sync while racing in a room. */
  sendPose(pose: Omit<CoopPose, 'clientId' | 't'>): void {
    if (!this.room || !this.connected) return
    const now = performance.now()
    if (now - this.lastPoseSent < 50) return
    this.lastPoseSent = now
    this.rawSend({ type: 'race:pose', ...pose })
  }

  sendRaceEvent(kind: CoopRaceEvent['kind'], extra?: { vfxId?: string; stuntId?: string; emoteId?: string; time?: number }): void {
    if (!this.room || !this.connected) return
    this.rawSend({ type: 'race:event', kind, ...extra })
  }

  shareUrl(): string {
    const code = this.room?.code ?? ''
    const base = `${window.location.origin}${window.location.pathname}`
    return code ? `${base}?room=${encodeURIComponent(code)}` : base
  }

  wifiShareUrl(): string | null {
    if (!this.lanUrls.length) return null
    const code = this.room?.code ?? ''
    return code ? `${this.lanUrls[0]}/?room=${encodeURIComponent(code)}` : this.lanUrls[0]
  }

  private onMessage(raw: unknown): void {
    if (typeof raw !== 'string') return
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(raw) as Record<string, unknown>
    } catch {
      return
    }
    switch (msg.type) {
      case 'welcome':
        if (typeof msg.clientId === 'string') this.clientId = msg.clientId
        if (Array.isArray(msg.lanUrls)) this.lanUrls = msg.lanUrls as string[]
        break
      case 'room:state':
        if (typeof msg.you === 'string') this.clientId = msg.you
        this.room = (msg.room as CoopRoom) ?? null
        this.cb.onRoomState?.(this.room)
        break
      case 'room:left_self':
        this.room = null
        this.cb.onRoomState?.(null)
        break
      case 'room:joined':
        if (typeof msg.name === 'string') this.cb.onNotice?.(`${msg.name} joined the room!`)
        break
      case 'room:left':
        if (typeof msg.name === 'string') this.cb.onNotice?.(`${msg.name} left the room.`)
        break
      case 'room:sticker':
        this.cb.onSticker?.(msg as unknown as CoopStickerEvent)
        break
      case 'race:started':
        this.room = (msg.room as CoopRoom) ?? this.room
        if (this.room) {
          this.cb.onRoomState?.(this.room)
          this.cb.onRaceStarted?.(this.room)
        }
        break
      case 'race:pose':
        this.cb.onPose?.(msg as unknown as CoopPose)
        break
      case 'race:event':
        this.cb.onRaceEvent?.(msg as unknown as CoopRaceEvent)
        break
      case 'error':
        if (typeof msg.message === 'string') this.cb.onNotice?.(msg.message, true)
        break
    }
  }

  dispose(): void {
    this.closedByUser = true
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer)
    this.ws?.close()
    this.ws = null
  }
}

export function readRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('room')
    if (!raw) return null
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
    return /^[A-Z0-9]{4,8}$/.test(clean) ? clean : null
  } catch {
    return null
  }
}
