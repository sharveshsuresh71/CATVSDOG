import * as THREE from 'three'
import { WIND_TIME } from '../game/kit'

export class WindSystem {
  readonly direction = new THREE.Vector3(0.85, 0, 0.45).normalize()
  strength = 0.25
  private readonly points: THREE.Points
  private readonly positions: Float32Array
  private readonly attr: THREE.BufferAttribute
  private readonly phases: Float32Array
  private readonly colors: Float32Array
  private maxCount: number
  private activeCount = 80
  private readonly radius = 54

  constructor(scene: THREE.Scene, maxCount = 220) {
    this.maxCount = maxCount
    this.positions = new Float32Array(maxCount * 3)
    this.colors = new Float32Array(maxCount * 3)
    this.phases = new Float32Array(maxCount)
    for (let i = 0; i < maxCount; i += 1) {
      this.positions[i * 3] = (Math.random() - 0.5) * 2 * this.radius
      this.positions[i * 3 + 1] = 0.5 + Math.random() * 14
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 2 * this.radius
      this.phases[i] = Math.random() * Math.PI * 2
      const c = new THREE.Color(i % 3 === 0 ? '#d9f2b4' : i % 3 === 1 ? '#fde68a' : '#e2e8f0')
      this.colors[i * 3] = c.r
      this.colors[i * 3 + 1] = c.g
      this.colors[i * 3 + 2] = c.b
    }
    const geo = new THREE.BufferGeometry()
    this.attr = new THREE.BufferAttribute(this.positions, 3)
    this.attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', this.attr)
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius + 20)
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      vertexColors: true,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.name = 'wind-particles'
    this.points.frustumCulled = false
    scene.add(this.points)
  }

  setBudget(count: number): void {
    this.activeCount = Math.min(this.maxCount, Math.max(0, count))
  }

  update(dt: number, time: number, windStrength: number, focus: THREE.Vector3): void {
    this.strength = windStrength
    // Advance foliage sway clock faster during strong winds
    WIND_TIME.value += dt * (1.0 + windStrength * 2.1)
    this.points.position.set(focus.x, focus.y, focus.z)
    this.points.visible = windStrength > 0.28 && this.activeCount > 0
    if (!this.points.visible) return

    const speed = 4 + windStrength * 19
    const mat = this.points.material as THREE.PointsMaterial
    mat.opacity = THREE.MathUtils.clamp((windStrength - 0.25) * 0.9, 0, 0.72)

    const p = this.positions
    const r = this.radius
    for (let i = 0; i < this.activeCount; i += 1) {
      const j = i * 3
      p[j] += this.direction.x * speed * dt + Math.sin(time * 3 + this.phases[i]) * dt * 1.4
      p[j + 1] += Math.sin(time * 2.4 + this.phases[i]) * dt * 1.1
      p[j + 2] += this.direction.z * speed * dt + Math.cos(time * 2.6 + this.phases[i]) * dt * 1.4
      if (p[j] > r) p[j] -= 2 * r
      else if (p[j] < -r) p[j] += 2 * r
      if (p[j + 2] > r) p[j + 2] -= 2 * r
      else if (p[j + 2] < -r) p[j + 2] += 2 * r
      if (p[j + 1] < 0.2) p[j + 1] = 12
      else if (p[j + 1] > 16) p[j + 1] = 0.5
    }
    this.points.geometry.setDrawRange(0, this.activeCount)
    this.attr.needsUpdate = true
  }
}
