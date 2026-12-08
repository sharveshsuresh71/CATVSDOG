import express from 'express'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT ?? 3000)
const IS_PROD = process.env.NODE_ENV === 'production'

const VALID_CHARACTERS = new Set([
  'tiger', 'snowball', 'shadow', 'orangecat', 'ninjacat',
  'goldenretriever', 'bulldog', 'husky', 'corgi', 'dalmatian',
])
const VALID_KARTS = new Set(['speed', 'monster', 'rocket', 'sports', 'legendary', 'master'])
const VALID_TRACKS = new Set(['pet-city', 'dog-park', 'cat-kingdom', 'candy-island', 'jungle-chaos', 'volcano-rush'])
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard'])
const VALID_SUBMODES = new Set(['coop-team', 'vs-friends'])
const VALID_STICKERS = new Set(['wave', 'fire', 'flag', 'cat', 'dog', 'heart', 'star', 'zap'])
const VALID_EVENT_KINDS = new Set(['power', 'vfx', 'stunt', 'emote', 'item', 'finish'])
const VFX_ID_RE = /^[a-z][a-z0-9-]{1,30}$/
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/
const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{6,48}$/

const MAX_ROOMS = 200
const MAX_PLAYERS_PER_ROOM = 8
const MAX_PAYLOAD_BYTES = 8192
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

type PlayerState = {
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
  lastSeen: number
}

type RoomState = {
  code: string
  hostId: string
  trackId: string
  difficulty: 'easy' | 'medium' | 'hard'
  subMode: 'coop-team' | 'vs-friends'
  status: 'lobby' | 'racing'
  seed: number
  startedAt: number
  updatedAt: number
  players: Map<string, PlayerState>
}

type ClientMeta = {
  socket: WebSocket
  clientId: string
  roomCode: string | null
  msgWindowStart: number
  msgCount: number
}

const rooms = new Map<string, RoomState>()
const sockets = new Map<string, ClientMeta>()

function sanitizeName(raw: unknown, fallback = 'RACER'): string {
  if (typeof raw !== 'string') return fallback
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>&"'`]/g, '')
    .trim()
    .slice(0, 16)
  return cleaned || fallback
}

function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return ROOM_CODE_RE.test(code) ? code : null
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    let code = ''
    const bytes = crypto.randomBytes(6)
    for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
    if (!rooms.has(code)) return code
  }
  return `P${Date.now().toString(36).toUpperCase().slice(-5)}`
}

function finiteClamp(raw: unknown, min: number, max: number, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : fallback
}

function getLanUrls(port: number): string[] {
  const urls: string[] = []
  const ifaces = os.networkInterfaces()
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`)
      }
    }
  }
  return urls
}

function serializeRoom(room: RoomState) {
  const players = [...room.players.values()]
    .sort((a, b) => a.slot - b.slot)
    .map(p => ({
      clientId: p.clientId,
      name: p.name,
      characterId: p.characterId,
      kartId: p.kartId,
      vfxId: p.vfxId,
      ready: p.ready,
      isHost: p.clientId === room.hostId,
      slot: p.slot,
      finished: p.finished,
      finishTime: p.finishTime,
      place: p.place,
      connected: p.connected,
    }))
  return {
    code: room.code,
    hostId: room.hostId,
    trackId: room.trackId,
    difficulty: room.difficulty,
    subMode: room.subMode,
    status: room.status,
    seed: room.seed,
    players,
  }
}

function sendJson(ws: WebSocket | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return
  try {
    ws.send(JSON.stringify(payload))
  } catch {
    // Ignore transient closed-socket send errors.
  }
}

function broadcastRoom(room: RoomState, payload: unknown, exceptClientId?: string): void {
  const data = JSON.stringify(payload)
  for (const p of room.players.values()) {
    if (exceptClientId && p.clientId === exceptClientId) continue
    const meta = sockets.get(p.clientId)
    if (meta && meta.socket.readyState === WebSocket.OPEN) {
      try {
        meta.socket.send(data)
      } catch {
        // Ignore transient write failures.
      }
    }
  }
}

function nextSlot(room: RoomState): number {
  const used = new Set([...room.players.values()].map(p => p.slot))
  for (let i = 0; i < MAX_PLAYERS_PER_ROOM; i += 1) if (!used.has(i)) return i
  return room.players.size
}

function leaveRoom(meta: ClientMeta, hardRemove = false): void {
  if (!meta.roomCode) return
  const room = rooms.get(meta.roomCode)
  meta.roomCode = null
  if (!room) return
  const player = room.players.get(meta.clientId)
  if (!player) return
  if (hardRemove || room.status === 'lobby') {
    room.players.delete(meta.clientId)
  } else {
    player.connected = false
    player.lastSeen = Date.now()
  }
  room.updatedAt = Date.now()

  const active = [...room.players.values()].filter(p => p.connected)
  if (active.length === 0) {
    if (hardRemove || room.status === 'lobby') rooms.delete(room.code)
    return
  }
  if (room.hostId === meta.clientId || !room.players.get(room.hostId)?.connected) {
    room.hostId = active[0].clientId
    for (const p of room.players.values()) p.isHost = p.clientId === room.hostId
  }
  broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) })
  broadcastRoom(room, { type: 'room:left', clientId: meta.clientId, name: player.name })
}

// Periodically prune abandoned rooms.
const pruneTimer = setInterval(() => {
  const now = Date.now()
  for (const [code, room] of rooms.entries()) {
    const anyOnline = [...room.players.values()].some(p => p.connected)
    if (!anyOnline && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
      rooms.delete(code)
    }
  }
}, 60_000)
pruneTimer.unref()

async function startServer(): Promise<void> {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/coop/info', (_req, res) => {
    res.json({
      ok: true,
      port: PORT,
      lanUrls: getLanUrls(PORT),
      activeRooms: rooms.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
    })
  })

  if (!IS_PROD) {
    // Dev-only single-flight full-project ZIP download (excludes secrets, node_modules, dist, .git, backups).
    const zipPath = path.join(os.tmpdir(), 'cat-vs-dog-full-project.zip')
    let zipBuiltAt = 0
    let zipInFlight: Promise<string> | null = null
    const buildProjectZip = (): Promise<string> => {
      const now = Date.now()
      if (fs.existsSync(zipPath) && now - zipBuiltAt < 60_000) {
        return Promise.resolve(zipPath)
      }
      if (zipInFlight) return zipInFlight
      const pyScript = [
        'import os, sys, zipfile',
        'root, out_path = sys.argv[1], sys.argv[2]',
        'tmp_path = out_path + ".tmp"',
        'skip_dirs = {"node_modules", "dist", ".git", ".aistudio", "__pycache__"}',
        'stored_exts = {".glb", ".png", ".jpg", ".jpeg", ".webp", ".woff2", ".mp3", ".ogg", ".wasm", ".bin"}',
        'with zipfile.ZipFile(tmp_path, "w", allowZip64=True) as zf:',
        '    for cur, dirs, files in os.walk(root):',
        '        dirs[:] = sorted(d for d in dirs if d not in skip_dirs and not d.startswith(".backup"))',
        '        for fn in sorted(files):',
        '            if fn.endswith(".zip") or fn.endswith(".log") or fn.startswith(".tmp-"):',
        '                continue',
        '            if fn.startswith(".env") and fn != ".env.example":',
        '                continue',
        '            full = os.path.join(cur, fn)',
        '            if os.path.islink(full):',
        '                continue',
        '            rel = os.path.relpath(full, root)',
        '            ext = os.path.splitext(fn)[1].lower()',
        '            comp = zipfile.ZIP_STORED if ext in stored_exts else zipfile.ZIP_DEFLATED',
        '            zf.write(full, os.path.join("cat-vs-dog", rel), compress_type=comp)',
        'os.replace(tmp_path, out_path)',
      ].join('\n')
      zipInFlight = new Promise<string>((resolve, reject) => {
        execFile('python3', ['-c', pyScript, __dirname, zipPath], { timeout: 120_000 }, err => {
          zipInFlight = null
          if (err) return reject(err)
          zipBuiltAt = Date.now()
          resolve(zipPath)
        })
      })
      return zipInFlight
    }

    app.get('/api/export-zip', async (_req, res) => {
      try {
        const archive = await buildProjectZip()
        const stat = await fs.promises.stat(archive)
        res.setHeader('Content-Type', 'application/zip')
        res.setHeader('Content-Disposition', 'attachment; filename="cat-vs-dog-full-project.zip"')
        res.setHeader('Content-Length', String(stat.size))
        res.setHeader('Cache-Control', 'no-store')
        const stream = fs.createReadStream(archive)
        stream.on('error', () => {
          if (!res.headersSent) res.status(500).json({ ok: false, error: 'Failed to stream archive' })
          else res.end()
        })
        stream.pipe(res)
      } catch {
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'Could not build project ZIP archive' })
        }
      }
    })

    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir, { index: 'index.html' }))
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html')
      if (!indexFile.startsWith(distDir + path.sep)) {
        res.status(403).end()
        return
      }
      res.sendFile(indexFile)
    })
  }

  const server = http.createServer(app)
  const wss = new WebSocketServer({
    server,
    path: '/ws/coop',
    maxPayload: MAX_PAYLOAD_BYTES,
  })

  wss.on('connection', ws => {
    const generatedId = `p_${crypto.randomBytes(8).toString('hex')}`
    const meta: ClientMeta = {
      socket: ws,
      clientId: generatedId,
      roomCode: null,
      msgWindowStart: Date.now(),
      msgCount: 0,
    }
    sockets.set(meta.clientId, meta)
    sendJson(ws, { type: 'welcome', clientId: meta.clientId, lanUrls: getLanUrls(PORT) })

    ws.on('message', raw => {
      const now = Date.now()
      if (now - meta.msgWindowStart >= 1000) {
        meta.msgWindowStart = now
        meta.msgCount = 0
      }
      meta.msgCount += 1
      if (meta.msgCount > 60) {
        sendJson(ws, { type: 'error', code: 'RATE_LIMIT', message: 'Too many messages, slow down.' })
        return
      }

      let msg: Record<string, unknown>
      try {
        const parsed: unknown = JSON.parse(raw.toString('utf8'))
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
        msg = parsed as Record<string, unknown>
      } catch {
        return
      }

      const type = typeof msg.type === 'string' ? msg.type : ''
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', t: now })
        return
      }

      if (type === 'hello' && typeof msg.clientId === 'string' && CLIENT_ID_RE.test(msg.clientId)) {
        const desired = msg.clientId
        if (!sockets.has(desired)) {
          sockets.delete(meta.clientId)
          meta.clientId = desired
          sockets.set(meta.clientId, meta)
          sendJson(ws, { type: 'welcome', clientId: meta.clientId, lanUrls: getLanUrls(PORT) })
        }
        return
      }

      if (type === 'room:create') {
        if (rooms.size >= MAX_ROOMS) {
          sendJson(ws, { type: 'error', code: 'SERVER_FULL', message: 'Room limit reached. Try again soon.' })
          return
        }
        leaveRoom(meta, true)
        const code = generateRoomCode()
        const characterId = typeof msg.characterId === 'string' && VALID_CHARACTERS.has(msg.characterId) ? msg.characterId : 'tiger'
        const kartId = typeof msg.kartId === 'string' && VALID_KARTS.has(msg.kartId) ? msg.kartId : 'sports'
        const trackId = typeof msg.trackId === 'string' && VALID_TRACKS.has(msg.trackId) ? msg.trackId : 'pet-city'
        const vfxId = typeof msg.vfxId === 'string' && VFX_ID_RE.test(msg.vfxId) ? msg.vfxId : 'super-aura'
        const difficulty = typeof msg.difficulty === 'string' && VALID_DIFFICULTIES.has(msg.difficulty) ? (msg.difficulty as RoomState['difficulty']) : 'easy'
        const subMode = typeof msg.subMode === 'string' && VALID_SUBMODES.has(msg.subMode) ? (msg.subMode as RoomState['subMode']) : 'coop-team'
        const player: PlayerState = {
          clientId: meta.clientId,
          name: sanitizeName(msg.name, 'HOST'),
          characterId,
          kartId,
          vfxId,
          ready: true,
          isHost: true,
          slot: 0,
          finished: false,
          finishTime: 0,
          place: 1,
          connected: true,
          lastSeen: now,
        }
        const room: RoomState = {
          code,
          hostId: meta.clientId,
          trackId,
          difficulty,
          subMode,
          status: 'lobby',
          seed: Math.floor(Math.random() * 1_000_000),
          startedAt: 0,
          updatedAt: now,
          players: new Map([[meta.clientId, player]]),
        }
        rooms.set(code, room)
        meta.roomCode = code
        sendJson(ws, { type: 'room:state', room: serializeRoom(room), you: meta.clientId })
        return
      }

      if (type === 'room:join') {
        const code = normalizeCode(msg.code)
        if (!code) {
          sendJson(ws, { type: 'error', code: 'INVALID_CODE', message: 'Enter a valid 4–8 character room code.' })
          return
        }
        const room = rooms.get(code)
        if (!room) {
          sendJson(ws, { type: 'error', code: 'NOT_FOUND', message: `Room "${code}" was not found.` })
          return
        }
        const existing = room.players.get(meta.clientId)
        if (!existing && room.players.size >= MAX_PLAYERS_PER_ROOM) {
          sendJson(ws, { type: 'error', code: 'ROOM_FULL', message: 'That room is already full (max 8 players).' })
          return
        }
        if (meta.roomCode && meta.roomCode !== code) leaveRoom(meta, true)
        const characterId = typeof msg.characterId === 'string' && VALID_CHARACTERS.has(msg.characterId) ? msg.characterId : (existing?.characterId ?? 'goldenretriever')
        const kartId = typeof msg.kartId === 'string' && VALID_KARTS.has(msg.kartId) ? msg.kartId : (existing?.kartId ?? 'sports')
        const vfxId = typeof msg.vfxId === 'string' && VFX_ID_RE.test(msg.vfxId) ? msg.vfxId : (existing?.vfxId ?? 'arc-repulsor')
        const name = sanitizeName(msg.name, existing?.name ?? `FRIEND ${room.players.size + 1}`)
        const player: PlayerState = existing
          ? { ...existing, name, characterId, kartId, vfxId, connected: true, lastSeen: now }
          : {
              clientId: meta.clientId,
              name,
              characterId,
              kartId,
              vfxId,
              ready: false,
              isHost: room.hostId === meta.clientId,
              slot: nextSlot(room),
              finished: false,
              finishTime: 0,
              place: room.players.size + 1,
              connected: true,
              lastSeen: now,
            }
        room.players.set(meta.clientId, player)
        room.updatedAt = now
        meta.roomCode = code
        const serialized = serializeRoom(room)
        sendJson(ws, { type: 'room:state', room: serialized, you: meta.clientId })
        broadcastRoom(room, { type: 'room:state', room: serialized }, meta.clientId)
        broadcastRoom(room, { type: 'room:joined', clientId: meta.clientId, name: player.name }, meta.clientId)
        return
      }

      if (type === 'room:leave') {
        leaveRoom(meta, true)
        sendJson(ws, { type: 'room:left_self' })
        return
      }

      if (!meta.roomCode) return
      const room = rooms.get(meta.roomCode)
      if (!room) {
        meta.roomCode = null
        return
      }
      const player = room.players.get(meta.clientId)
      if (!player) return
      player.lastSeen = now

      if (type === 'room:update') {
        if (typeof msg.name === 'string') player.name = sanitizeName(msg.name, player.name)
        if (typeof msg.characterId === 'string' && VALID_CHARACTERS.has(msg.characterId)) player.characterId = msg.characterId
        if (typeof msg.kartId === 'string' && VALID_KARTS.has(msg.kartId)) player.kartId = msg.kartId
        if (typeof msg.vfxId === 'string' && VFX_ID_RE.test(msg.vfxId)) player.vfxId = msg.vfxId
        if (typeof msg.ready === 'boolean') player.ready = msg.ready
        // Host-only room settings
        if (room.hostId === meta.clientId) {
          if (typeof msg.trackId === 'string' && VALID_TRACKS.has(msg.trackId)) room.trackId = msg.trackId
          if (typeof msg.difficulty === 'string' && VALID_DIFFICULTIES.has(msg.difficulty)) room.difficulty = msg.difficulty as RoomState['difficulty']
          if (typeof msg.subMode === 'string' && VALID_SUBMODES.has(msg.subMode)) room.subMode = msg.subMode as RoomState['subMode']
          if (msg.status === 'lobby') {
            room.status = 'lobby'
            for (const p of room.players.values()) {
              p.finished = false
              p.finishTime = 0
            }
          }
        }
        room.updatedAt = now
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) })
        return
      }

      if (type === 'room:sticker') {
        const sticker = typeof msg.sticker === 'string' && VALID_STICKERS.has(msg.sticker) ? msg.sticker : null
        if (!sticker) return
        broadcastRoom(room, { type: 'room:sticker', clientId: meta.clientId, name: player.name, sticker, at: now })
        return
      }

      if (type === 'race:start') {
        if (room.hostId !== meta.clientId) {
          sendJson(ws, { type: 'error', code: 'NOT_HOST', message: 'Only the room host can start the race.' })
          return
        }
        room.status = 'racing'
        room.seed = Math.floor(Math.random() * 1_000_000)
        room.startedAt = now
        room.updatedAt = now
        let slotIdx = 0
        for (const p of room.players.values()) {
          p.slot = slotIdx++
          p.finished = false
          p.finishTime = 0
          p.place = p.slot + 1
        }
        const serialized = serializeRoom(room)
        broadcastRoom(room, { type: 'race:started', room: serialized, startedAt: now })
        return
      }

      if (type === 'race:pose') {
        const pose = {
          type: 'race:pose',
          clientId: meta.clientId,
          x: finiteClamp(msg.x, -4000, 4000),
          y: finiteClamp(msg.y, -500, 1500),
          z: finiteClamp(msg.z, -4000, 4000),
          yaw: finiteClamp(msg.yaw, -100, 100),
          speed: finiteClamp(msg.speed, -60, 140),
          steer: finiteClamp(msg.steer, -1.5, 1.5),
          driftTier: Math.round(finiteClamp(msg.driftTier, 0, 3)),
          boost: msg.boost === true,
          lap: Math.round(finiteClamp(msg.lap, 1, 9)),
          progressU: finiteClamp(msg.progressU, -500, 200000),
          place: Math.round(finiteClamp(msg.place, 1, 8, player.place)),
          t: now,
        }
        player.place = pose.place
        broadcastRoom(room, pose, meta.clientId)
        return
      }

      if (type === 'race:event') {
        const kind = typeof msg.kind === 'string' && VALID_EVENT_KINDS.has(msg.kind) ? msg.kind : null
        if (!kind) return
        const payload: Record<string, unknown> = {
          type: 'race:event',
          clientId: meta.clientId,
          name: player.name,
          characterId: player.characterId,
          kind,
          at: now,
        }
        if (typeof msg.vfxId === 'string' && VFX_ID_RE.test(msg.vfxId)) payload.vfxId = msg.vfxId
        if (typeof msg.stuntId === 'string' && VFX_ID_RE.test(msg.stuntId)) payload.stuntId = msg.stuntId
        if (typeof msg.emoteId === 'string' && VFX_ID_RE.test(msg.emoteId)) payload.emoteId = msg.emoteId
        if (kind === 'finish') {
          player.finished = true
          player.finishTime = finiteClamp(msg.time, 0.1, 36000, 0)
          payload.time = player.finishTime
        }
        broadcastRoom(room, payload, meta.clientId)
        if (kind === 'finish') {
          broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) })
        }
      }
    })

    ws.on('close', () => {
      if (sockets.get(meta.clientId)?.socket === ws) sockets.delete(meta.clientId)
      leaveRoom(meta, false)
    })

    ws.on('error', () => {
      if (sockets.get(meta.clientId)?.socket === ws) sockets.delete(meta.clientId)
      leaveRoom(meta, false)
    })
  })

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CAT VS DOG server running on http://0.0.0.0:${PORT} (Co-op WS: /ws/coop)`)
  })
}

startServer().catch(err => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
