import * as THREE from 'three'
import type { DayNightSample } from './DayNightController'
import type { WeatherState } from './WeatherController'

export class FogSystem {
  private readonly fogColor = new THREE.Color()
  private readonly baseNear: number
  private readonly baseFar: number

  constructor(private readonly scene: THREE.Scene, hasUploadedEnvironment: boolean) {
    this.baseNear = hasUploadedEnvironment ? 260 : 165
    this.baseFar = hasUploadedEnvironment ? 1300 : 620
    if (!(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog('#c8e6ff', this.baseNear, this.baseFar)
    }
  }

  update(dt: number, dayNight: DayNightSample, weather: WeatherState): void {
    const fog = this.scene.fog
    if (!(fog instanceof THREE.Fog)) return
    // Guarantee >= 88m clear sightline so playable track is never blinded even in dense fog
    const targetNear = THREE.MathUtils.lerp(this.baseNear, 32, weather.fogDensity)
    const targetFar = THREE.MathUtils.lerp(this.baseFar, 138, weather.fogDensity)
    const k = 1 - Math.exp(-3.5 * dt)
    fog.near += (targetNear - fog.near) * k
    fog.far += (targetFar - fog.far) * k

    this.fogColor.copy(dayNight.skyHorizon).lerp(dayNight.skyMid, 0.35)
    if (weather.snowDensity > 0.3) {
      this.fogColor.lerp(new THREE.Color('#dce9f7'), weather.snowDensity * 0.35)
    } else if (weather.stormDarkness > 0.3) {
      this.fogColor.lerp(new THREE.Color('#4d5a6e'), weather.stormDarkness * 0.35)
    }
    fog.color.lerp(this.fogColor, k)
  }
}
