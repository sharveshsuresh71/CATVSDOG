import * as THREE from 'three'
import type { Fx } from '../game/fx'
import type { Racer } from '../game/racer'

export class RainSystem {
  private readonly lines: THREE.LineSegments
  private readonly positions: Float32Array
  private readonly seeds: Float32Array
  private readonly attr: THREE.BufferAttribute
  private readonly maxDrops: number
  private activeDrops: number
  private readonly radius = 48
  private readonly height = 34
  private readonly tmpWp = new THREE.Vector3()
  private readonly tmpEuler = new THREE.Euler()

  constructor(scene: THREE.Scene, maxDrops = 1500) {
    this.maxDrops = maxDrops
    this.activeDrops = Math.min(950, maxDrops)
    this.positions = new Float32Array(maxDrops * 6)
    this.seeds = new Float32Array(maxDrops * 3)
    for (let i = 0; i < maxDrops; i += 1) {
      this.seeds[i * 3] = (Math.random() - 0.5) * 2 * this.radius
      this.seeds[i * 3 + 1] = Math.random() * this.height
      this.seeds[i * 3 + 2] = (Math.random() - 0.5) * 2 * this.radius
    }
    const geo = new THREE.BufferGeometry()
    this.attr = new THREE.BufferAttribute(this.positions, 3)
    this.attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', this.attr)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius + this.height)
    const mat = new THREE.LineBasicMaterial({
      color: '#c8e4ff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    this.lines = new THREE.LineSegments(geo, mat)
    this.lines.name = 'rain-streaks'
    this.lines.frustumCulled = false
    this.lines.renderOrder = 6
    scene.add(this.lines)
  }

  setBudget(count: number): void {
    this.activeDrops = Math.min(this.maxDrops, Math.max(0, count))
  }

  update(dt: number, rainDensity: number, windStrength: number, windDir: THREE.Vector3, focus: THREE.Vector3): void {
    const count = Math.floor(this.activeDrops * rainDensity)
    this.lines.visible = count > 8 && rainDensity > 0.02
    if (!this.lines.visible) return

    this.lines.position.set(focus.x, focus.y - 4, focus.z)
    const mat = this.lines.material as THREE.LineBasicMaterial
    mat.opacity = THREE.MathUtils.clamp(0.22 + rainDensity * 0.36, 0, 0.6)

    const fallSpeed = 28 + rainDensity * 14
    const windX = windDir.x * (2 + windStrength * 11)
    const windZ = windDir.z * (2 + windStrength * 11)
    const streakScale = 0.04 + rainDensity * 0.025
    const r = this.radius
    const h = this.height
    const p = this.positions
    const s = this.seeds

    for (let i = 0; i < count; i += 1) {
      const si = i * 3
      s[si] += windX * dt
      s[si + 1] -= fallSpeed * dt
      s[si + 2] += windZ * dt
      if (s[si + 1] < 0) {
        s[si + 1] += h
        s[si] = (Math.random() - 0.5) * 2 * r
        s[si + 2] = (Math.random() - 0.5) * 2 * r
      }
      if (s[si] > r) s[si] -= 2 * r
      else if (s[si] < -r) s[si] += 2 * r
      if (s[si + 2] > r) s[si + 2] -= 2 * r
      else if (s[si + 2] < -r) s[si + 2] += 2 * r

      const pi = i * 6
      p[pi] = s[si]
      p[pi + 1] = s[si + 1]
      p[pi + 2] = s[si + 2]
      p[pi + 3] = s[si] - windX * streakScale
      p[pi + 4] = s[si + 1] + fallSpeed * streakScale
      p[pi + 5] = s[si + 2] - windZ * streakScale
    }
    this.lines.geometry.setDrawRange(0, count * 2)
    this.attr.needsUpdate = true
  }

  emitWheelSpray(dt: number, wetness: number, racers: Racer[], fx: Fx, focus: THREE.Vector3): void {
    if (wetness < 0.25) return
    for (const r of racers) {
      if (!r.kart.grounded || r.eliminated || r.respawnTime > 0) continue
      const speed = Math.abs(r.kart.speed)
      if (speed < 8 || r.position.distanceToSquared(focus) > 85 * 85) continue
      if (Math.random() > dt * (10 + wetness * 16)) continue
      this.tmpEuler.set(0, r.kart.yaw, 0)
      for (const sp of r.view.sparkPoints) {
        this.tmpWp.copy(sp).applyEuler(this.tmpEuler).add(r.view.root.position)
        fx.puffs.spawn({
          pos: this.tmpWp,
          vel: r.kart.forward.clone().multiplyScalar(-3.5).add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.8 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2)),
          life: 0.28 + Math.random() * 0.14,
          size: 0.18,
          endSize: 0.52,
          color: new THREE.Color('#d8eeff'),
          gravity: -9,
          drag: 2.2,
        })
      }
    }
  }
}
