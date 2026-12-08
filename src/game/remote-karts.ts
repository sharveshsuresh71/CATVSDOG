import * as THREE from 'three'
import { characterById } from './characters'
import { makeChibiRider, seatRiderOnKart, type AnimatedRider } from './animated-rider'
import { buildKart, updateKartSpecialFx, type KartProfileId, type KartView } from './kartModel'
import type { CoopPlayer, CoopPose } from '../net/coop-client'

export type RemoteFriendKart = {
  clientId: string
  name: string
  characterId: string
  kartId: KartProfileId
  vfxId: string
  view: KartView
  rider: AnimatedRider
  badge: THREE.Sprite
  badgeMat: THREE.SpriteMaterial
  badgeTex: THREE.CanvasTexture
  pos: THREE.Vector3
  targetPos: THREE.Vector3
  yaw: number
  targetYaw: number
  speed: number
  steer: number
  driftTier: number
  boost: boolean
  lap: number
  progressU: number
  place: number
  wheelSpin: number
  finished: boolean
  finishTime: number
  connected: boolean
  hasPose: boolean
}

function createNameBadge(name: string, color: string, isTeammate: boolean): {
  sprite: THREE.Sprite
  mat: THREE.SpriteMaterial
  tex: THREE.CanvasTexture
} {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 84
  const g = c.getContext('2d')!
  g.clearRect(0, 0, c.width, c.height)

  // Rounded dark pill background
  const r = 24
  g.fillStyle = 'rgba(20, 14, 38, 0.86)'
  g.beginPath()
  g.roundRect(12, 14, c.width - 24, c.height - 28, r)
  g.fill()
  g.lineWidth = 5
  g.strokeStyle = isTeammate ? '#42f2d8' : color
  g.stroke()

  // Dot / badge
  g.fillStyle = isTeammate ? '#42f2d8' : '#ffd84d'
  g.beginPath()
  g.arc(44, c.height / 2, 11, 0, Math.PI * 2)
  g.fill()

  // Safe text draw (Canvas fillText never parses HTML)
  g.fillStyle = '#ffffff'
  g.font = 'bold 28px system-ui, -apple-system, sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  const label = (isTeammate ? `★ ${name}` : name).slice(0, 16)
  g.fillText(label, 66, c.height / 2 + 1, c.width - 90)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(3.2, 0.84, 1)
  sprite.position.set(0, 2.75, 0)
  sprite.renderOrder = 10
  return { sprite, mat, tex }
}

export function spawnRemoteFriendKart(
  player: CoopPlayer,
  spawn: { pos: THREE.Vector3; yaw: number },
  isTeammate: boolean,
): RemoteFriendKart {
  const character = characterById(player.characterId)
  const kartId = (player.kartId || 'sports') as KartProfileId
  const view = buildKart(character, kartId)
  const rider = makeChibiRider(character)
  view.driver.visible = false
  view.body.remove(view.driver)
  seatRiderOnKart(rider, view.body, kartId)

  const { sprite: badge, mat: badgeMat, tex: badgeTex } = createNameBadge(player.name, character.ui, isTeammate)
  view.root.add(badge)

  view.root.position.set(spawn.pos.x, spawn.pos.y - 0.5, spawn.pos.z)
  view.root.rotation.set(0, spawn.yaw, 0)
  view.shadow.position.set(spawn.pos.x, spawn.pos.y - 0.44, spawn.pos.z)
  view.shadow.rotation.z = -spawn.yaw

  return {
    clientId: player.clientId,
    name: player.name,
    characterId: character.id,
    kartId,
    vfxId: player.vfxId,
    view,
    rider,
    badge,
    badgeMat,
    badgeTex,
    pos: spawn.pos.clone(),
    targetPos: spawn.pos.clone(),
    yaw: spawn.yaw,
    targetYaw: spawn.yaw,
    speed: 0,
    steer: 0,
    driftTier: 0,
    boost: false,
    lap: 1,
    progressU: 0,
    place: player.slot + 1,
    wheelSpin: 0,
    finished: player.finished,
    finishTime: player.finishTime,
    connected: player.connected,
    hasPose: false,
  }
}

export function applyPoseToRemote(rk: RemoteFriendKart, pose: CoopPose): void {
  if (!rk.hasPose) {
    rk.pos.set(pose.x, pose.y, pose.z)
    rk.yaw = pose.yaw
    rk.hasPose = true
  }
  rk.targetPos.set(pose.x, pose.y, pose.z)
  rk.targetYaw = pose.yaw
  rk.speed = pose.speed
  rk.steer = pose.steer
  rk.driftTier = pose.driftTier
  rk.boost = pose.boost
  rk.lap = pose.lap
  rk.progressU = pose.progressU
  rk.place = pose.place
}

export function updateRemoteFriendKart(rk: RemoteFriendKart, dt: number, time: number, preRace: boolean): void {
  const k = 1 - Math.exp(-14 * dt)
  rk.pos.lerp(rk.targetPos, k)
  const diff = Math.atan2(Math.sin(rk.targetYaw - rk.yaw), Math.cos(rk.targetYaw - rk.yaw))
  rk.yaw += diff * k

  rk.view.root.position.set(rk.pos.x, rk.pos.y - 0.55, rk.pos.z)
  rk.view.root.rotation.set(0, rk.yaw, 0)
  rk.view.root.visible = rk.connected
  rk.view.shadow.visible = rk.connected
  rk.view.shadow.position.set(rk.pos.x, rk.pos.y - 0.49, rk.pos.z)
  rk.view.shadow.rotation.z = -rk.yaw

  rk.wheelSpin += (rk.speed * dt) / 0.36
  for (const w of rk.view.wheels) w.rotation.x = rk.wheelSpin
  for (const f of rk.view.frontPivots) f.rotation.y = -rk.steer * 0.4
  rk.view.body.rotation.z = THREE.MathUtils.damp(rk.view.body.rotation.z, rk.steer * 0.1, 8, dt)

  const speedRatio = THREE.MathUtils.clamp(Math.abs(rk.speed) / 28, 0, 1.3)
  rk.rider.updateVisual(time, dt, {
    steer: rk.steer,
    speedRatio,
    boosting: rk.boost,
    stateOverride: rk.finished ? 'victory' : preRace ? 'pre-race' : undefined,
  })
  updateKartSpecialFx(rk.view, time, speedRatio, rk.boost, rk.driftTier > 0)
}

export function disposeRemoteFriendKart(rk: RemoteFriendKart, scene: THREE.Scene): void {
  scene.remove(rk.view.root, rk.view.shadow)
  rk.badgeMat.dispose()
  rk.badgeTex.dispose()
}
