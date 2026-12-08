import * as THREE from 'three'
import type { Fx } from '../game/fx'
import type { Racer } from '../game/racer'

function makeSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.55, 'rgba(235,246,255,0.85)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class SnowSystem {
  private readonly points: THREE.Points
  private readonly positions: Float32Array
  private readonly phases: Float32Array
  private readonly attr: THREE.BufferAttribute
  private readonly maxFlakes: number
  private activeFlakes: number
  private readonly radius = 56
  private readonly height = 32
  private readonly tmpWp = new THREE.Vector3()
  private readonly tmpEuler = new THREE.Euler()

  constructor(scene: THREE.Scene, maxFlakes = 1000) {
    this.maxFlakes = maxFlakes
    this.activeFlakes = Math.min(680, maxFlakes)
    this.positions = new Float32Array(maxFlakes * 3)
    this.phases = new Float32Array(maxFlakes)
    for (let i = 0; i < maxFlakes; i += 1) {
      this.positions[i * 3] = (Math.random() - 0.5) * 2 * this.radius
      this.positions[i * 3 + 1] = Math.random() * this.height
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 2 * this.radius
      this.phases[i] = Math.random() * Math.PI * 2
    }
    const geo = new THREE.BufferGeometry()
    this.attr = new THREE.BufferAttribute(this.positions, 3)
    this.attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', this.attr)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius + this.height)
    const mat = new THREE.PointsMaterial({
      size: 0.44,
      map: makeSnowflakeTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.name = 'snow-particles'
    this.points.frustumCulled = false
    this.points.renderOrder = 6
    scene.add(this.points)
  }

  setBudget(count: number): void {
    this.activeFlakes = Math.min(this.maxFlakes, Math.max(0, count))
  }

  update(dt: number, time: number, snowDensity: number, windStrength: number, windDir: THREE.Vector3, focus: THREE.Vector3): void {
    const count = Math.floor(this.activeFlakes * snowDensity)
    this.points.visible = count > 6 && snowDensity > 0.02
    if (!this.points.visible) return

    this.points.position.set(focus.x, focus.y - 3, focus.z)
    const mat = this.points.material as THREE.PointsMaterial
    mat.opacity = THREE.MathUtils.clamp(0.35 + snowDensity * 0.55, 0, 0.92)
    mat.size = 0.38 + snowDensity * 0.16

    const fall = 3.2 + snowDensity * 5.2
    const wx = windDir.x * (1.5 + windStrength * 11)
    const wz = windDir.z * (1.5 + windStrength * 11)
    const p = this.positions
    const r = this.radius
    const h = this.height

    for (let i = 0; i < count; i += 1) {
      const j = i * 3
      const ph = this.phases[i]
      p[j] += (wx + Math.sin(time * 1.9 + ph) * 1.8) * dt
      p[j + 1] -= fall * dt
      p[j + 2] += (wz + Math.cos(time * 1.6 + ph) * 1.8) * dt
      if (p[j + 1] < 0) {
        p[j + 1] += h
        p[j] = (Math.random() - 0.5) * 2 * r
        p[j + 2] = (Math.random() - 0.5) * 2 * r
      }
      if (p[j] > r) p[j] -= 2 * r
      else if (p[j] < -r) p[j] += 2 * r
      if (p[j + 2] > r) p[j + 2] -= 2 * r
      else if (p[j + 2] < -r) p[j + 2] += 2 * r
    }
    this.points.geometry.setDrawRange(0, count)
    this.attr.needsUpdate = true
  }

  emitWheelSpray(dt: number, snowCover: number, racers: Racer[], fx: Fx, focus: THREE.Vector3): void {
    if (snowCover < 0.25) return
    for (const r of racers) {
      if (!r.kart.grounded || r.eliminated || r.respawnTime > 0) continue
      if (Math.abs(r.kart.speed) < 7 || r.position.distanceToSquared(focus) > 85 * 85) continue
      if (Math.random() > dt * (8 + snowCover * 14)) continue
      this.tmpEuler.set(0, r.kart.yaw, 0)
      for (const sp of r.view.sparkPoints) {
        this.tmpWp.copy(sp).applyEuler(this.tmpEuler).add(r.view.root.position)
        fx.dust(this.tmpWp, '#f1f8ff', 1, 0.7)
      }
    }
  }
}
