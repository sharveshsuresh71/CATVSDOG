import * as THREE from 'three'
import type { Fx } from '../game/fx'
import type { Racer } from '../game/racer'

type Ripple = { mesh: THREE.Mesh; age: number; life: number; active: boolean }

export class WaterSystem {
  private readonly ripples: Ripple[] = []
  private readonly group = new THREE.Group()
  private budget = 16
  private spawnTimer = 0
  private readonly lakeCenters: { x: number; z: number; r: number }[]

  constructor(
    scene: THREE.Scene,
    private readonly waters: THREE.Mesh[],
    private readonly waterMat: THREE.MeshPhysicalMaterial,
    private readonly waterNormal: THREE.DataTexture,
    maxRipples = 28,
  ) {
    this.group.name = 'water-ripples'
    scene.add(this.group)
    this.lakeCenters = waters.map(w => ({
      x: w.position.x,
      z: w.position.z,
      r: ((w.geometry as THREE.CircleGeometry).parameters?.radius ?? 14) * 0.85,
    }))
    const ringGeo = new THREE.RingGeometry(0.18, 0.34, 18)
    for (let i = 0; i < maxRipples; i += 1) {
      const m = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      )
      m.rotation.x = -Math.PI / 2
      m.visible = false
      this.group.add(m)
      this.ripples.push({ mesh: m, age: 0, life: 0.8, active: false })
    }
  }

  setBudget(count: number): void {
    this.budget = Math.min(this.ripples.length, Math.max(0, count))
  }

  update(dt: number, time: number, rainDensity: number, windStrength: number, racers: Racer[], fx: Fx): void {
    const flow = 0.025 + windStrength * 0.04
    this.waterNormal.offset.x = (time * flow) % 1
    this.waterNormal.offset.y = (time * (flow * 0.7)) % 1
    for (const w of this.waters) {
      w.position.y = -1.05 + Math.sin(time * (0.8 + windStrength * 0.9) + w.position.x) * (0.04 + windStrength * 0.03)
    }
    this.waterMat.roughness = THREE.MathUtils.clamp(0.12 - rainDensity * 0.04, 0.04, 0.4)

    // Spawn rain impact ripples on lake surfaces
    if (rainDensity > 0.1 && this.lakeCenters.length > 0 && this.budget > 0) {
      this.spawnTimer += dt * (4 + rainDensity * 22)
      while (this.spawnTimer >= 1) {
        this.spawnTimer -= 1
        const slot = this.ripples.find((r, idx) => !r.active && idx < this.budget)
        if (!slot) break
        const lake = this.lakeCenters[Math.floor(Math.random() * this.lakeCenters.length)]
        const ang = Math.random() * Math.PI * 2
        const rad = Math.sqrt(Math.random()) * lake.r
        slot.active = true
        slot.age = 0
        slot.life = 0.65 + Math.random() * 0.35
        slot.mesh.position.set(lake.x + Math.cos(ang) * rad, -0.98, lake.z + Math.sin(ang) * rad)
        slot.mesh.scale.setScalar(1)
        slot.mesh.visible = true
      }
    }

    for (const r of this.ripples) {
      if (!r.active) continue
      r.age += dt
      const t = Math.min(1, r.age / r.life)
      r.mesh.scale.setScalar(1 + t * 5.2)
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.55
      if (t >= 1) {
        r.active = false
        r.mesh.visible = false
      }
    }

    // Subtle shore water splash if any kart grazes close to a lake basin
    for (const r of racers) {
      if (r.eliminated || r.respawnTime > 0 || Math.abs(r.kart.speed) < 8) continue
      for (const l of this.lakeCenters) {
        const d = Math.hypot(r.position.x - l.x, r.position.z - l.z)
        if (d < l.r * 1.1 && r.position.y < 0.8 && Math.random() < dt * 8) {
          fx.dust(r.position, '#d8f3ff', 1, 0.9)
        }
      }
    }
  }
}
