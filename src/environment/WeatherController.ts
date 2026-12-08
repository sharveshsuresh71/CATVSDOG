import type { TrackId } from '../game/track-data'

export type WeatherMode =
  | 'auto'
  | 'sunny'
  | 'cloudy'
  | 'light-rain'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'fog'
  | 'snow'
  | 'blizzard'
  | 'hot-summer'
  | 'windy'
  | 'sunset'
  | 'night'

export const WEATHER_MODES: WeatherMode[] = [
  'auto',
  'sunny',
  'cloudy',
  'light-rain',
  'heavy-rain',
  'thunderstorm',
  'fog',
  'snow',
  'blizzard',
  'hot-summer',
  'windy',
  'sunset',
  'night',
]

export type WeatherState = {
  rainDensity: number
  snowDensity: number
  fogDensity: number
  windStrength: number
  cloudCoverage: number
  wetness: number
  snowCover: number
  heatHaze: number
  stormDarkness: number
  lightningRate: number
}

export type WeatherOverrides = Partial<WeatherState> & {
  intensity?: number
  transitionDuration?: number
}

const PRESETS: Record<Exclude<WeatherMode, 'auto'>, WeatherState> = {
  sunny: { rainDensity: 0, snowDensity: 0, fogDensity: 0.05, windStrength: 0.25, cloudCoverage: 0.2, wetness: 0, snowCover: 0, heatHaze: 0.1, stormDarkness: 0, lightningRate: 0 },
  cloudy: { rainDensity: 0, snowDensity: 0, fogDensity: 0.22, windStrength: 0.4, cloudCoverage: 0.85, wetness: 0.08, snowCover: 0, heatHaze: 0, stormDarkness: 0.28, lightningRate: 0 },
  'light-rain': { rainDensity: 0.45, snowDensity: 0, fogDensity: 0.34, windStrength: 0.5, cloudCoverage: 0.88, wetness: 0.65, snowCover: 0, heatHaze: 0, stormDarkness: 0.36, lightningRate: 0 },
  'heavy-rain': { rainDensity: 0.9, snowDensity: 0, fogDensity: 0.52, windStrength: 0.78, cloudCoverage: 0.98, wetness: 0.95, snowCover: 0, heatHaze: 0, stormDarkness: 0.55, lightningRate: 0.06 },
  thunderstorm: { rainDensity: 1.0, snowDensity: 0, fogDensity: 0.62, windStrength: 0.95, cloudCoverage: 1.0, wetness: 1.0, snowCover: 0, heatHaze: 0, stormDarkness: 0.72, lightningRate: 0.35 },
  fog: { rainDensity: 0, snowDensity: 0, fogDensity: 0.88, windStrength: 0.22, cloudCoverage: 0.65, wetness: 0.2, snowCover: 0, heatHaze: 0, stormDarkness: 0.3, lightningRate: 0 },
  snow: { rainDensity: 0, snowDensity: 0.58, fogDensity: 0.36, windStrength: 0.42, cloudCoverage: 0.78, wetness: 0.08, snowCover: 0.68, heatHaze: 0, stormDarkness: 0.24, lightningRate: 0 },
  blizzard: { rainDensity: 0, snowDensity: 1.0, fogDensity: 0.72, windStrength: 1.0, cloudCoverage: 1.0, wetness: 0.05, snowCover: 0.95, heatHaze: 0, stormDarkness: 0.52, lightningRate: 0 },
  'hot-summer': { rainDensity: 0, snowDensity: 0, fogDensity: 0.08, windStrength: 0.3, cloudCoverage: 0.12, wetness: 0, snowCover: 0, heatHaze: 0.92, stormDarkness: 0, lightningRate: 0 },
  windy: { rainDensity: 0, snowDensity: 0, fogDensity: 0.16, windStrength: 0.96, cloudCoverage: 0.48, wetness: 0, snowCover: 0, heatHaze: 0.1, stormDarkness: 0.1, lightningRate: 0 },
  sunset: { rainDensity: 0, snowDensity: 0, fogDensity: 0.18, windStrength: 0.35, cloudCoverage: 0.38, wetness: 0.05, snowCover: 0, heatHaze: 0.2, stormDarkness: 0.1, lightningRate: 0 },
  night: { rainDensity: 0, snowDensity: 0, fogDensity: 0.2, windStrength: 0.3, cloudCoverage: 0.3, wetness: 0.12, snowCover: 0, heatHaze: 0, stormDarkness: 0.15, lightningRate: 0 },
}

const AUTO_CYCLES: Record<TrackId, Exclude<WeatherMode, 'auto'>[]> = {
  'pet-city': ['sunny', 'cloudy', 'light-rain', 'sunset'],
  'dog-park': ['sunny', 'windy', 'snow', 'cloudy'],
  'cat-kingdom': ['night', 'cloudy', 'light-rain', 'thunderstorm'],
  'candy-island': ['sunny', 'fog', 'cloudy', 'sunny'],
  'jungle-chaos': ['cloudy', 'light-rain', 'heavy-rain', 'thunderstorm'],
  'volcano-rush': ['hot-summer', 'windy', 'cloudy', 'hot-summer'],
}

export class WeatherController {
  mode: WeatherMode = 'auto'
  current: WeatherState = { ...PRESETS.sunny }
  target: WeatherState = { ...PRESETS.sunny }
  transitionDuration = 3.5
  intensity = 1.0
  lightningFlash = 0
  private overrides: WeatherOverrides = {}
  private cycleIndex = 0
  private cycleTimer = 0
  private lightningTimer = 4
  private readonly trackId: TrackId
  private onThunder?: (strength: number) => void

  constructor(trackId: TrackId, initialMode: WeatherMode = 'auto', onThunder?: (strength: number) => void) {
    this.trackId = trackId
    this.onThunder = onThunder
    this.setMode(initialMode, true)
  }

  setMode(mode: WeatherMode, immediate = false): void {
    this.mode = mode
    this.cycleIndex = 0
    this.cycleTimer = 0
    this.target = { ...this.resolveTarget() }
    if (immediate) {
      this.current = { ...this.target }
    }
  }

  setOverrides(patch: WeatherOverrides): void {
    if (patch.transitionDuration !== undefined) {
      this.transitionDuration = Math.max(0.4, Math.min(15, patch.transitionDuration))
    }
    if (patch.intensity !== undefined) {
      this.intensity = Math.max(0.1, Math.min(1.5, patch.intensity))
    }
    const { intensity: _i, transitionDuration: _td, ...rest } = patch
    this.overrides = { ...this.overrides, ...rest }
    this.target = { ...this.resolveTarget() }
  }

  clearOverrides(): void {
    this.overrides = {}
    this.intensity = 1
    this.target = { ...this.resolveTarget() }
  }

  private resolveTarget(): WeatherState {
    const resolvedName: Exclude<WeatherMode, 'auto'> = this.mode === 'auto'
      ? AUTO_CYCLES[this.trackId][this.cycleIndex % AUTO_CYCLES[this.trackId].length]
      : this.mode
    const base = PRESETS[resolvedName]
    const mul = this.intensity
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
    return {
      rainDensity: clamp01(this.overrides.rainDensity ?? base.rainDensity * mul),
      snowDensity: clamp01(this.overrides.snowDensity ?? base.snowDensity * mul),
      fogDensity: clamp01(this.overrides.fogDensity ?? base.fogDensity * (0.7 + 0.3 * mul)),
      windStrength: clamp01(this.overrides.windStrength ?? base.windStrength * (0.65 + 0.35 * mul)),
      cloudCoverage: clamp01(this.overrides.cloudCoverage ?? base.cloudCoverage),
      wetness: clamp01(this.overrides.wetness ?? base.wetness * mul),
      snowCover: clamp01(this.overrides.snowCover ?? base.snowCover * mul),
      heatHaze: clamp01(this.overrides.heatHaze ?? base.heatHaze * mul),
      stormDarkness: clamp01(this.overrides.stormDarkness ?? base.stormDarkness * mul),
      lightningRate: clamp01(this.overrides.lightningRate ?? base.lightningRate * mul),
    }
  }

  get activePresetName(): Exclude<WeatherMode, 'auto'> {
    if (this.mode !== 'auto') return this.mode
    return AUTO_CYCLES[this.trackId][this.cycleIndex % AUTO_CYCLES[this.trackId].length]
  }

  update(dt: number): void {
    if (this.mode === 'auto') {
      this.cycleTimer += dt
      if (this.cycleTimer > 28) {
        this.cycleTimer = 0
        this.cycleIndex = (this.cycleIndex + 1) % AUTO_CYCLES[this.trackId].length
        this.target = { ...this.resolveTarget() }
      }
    }

    const rate = 1 - Math.exp(-(3.2 / Math.max(0.4, this.transitionDuration)) * dt)
    const keys = Object.keys(this.current) as (keyof WeatherState)[]
    for (const k of keys) {
      this.current[k] += (this.target[k] - this.current[k]) * rate
    }

    // Lightning flash pulse & thunder strike trigger
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8)
    if (this.current.lightningRate > 0.04) {
      this.lightningTimer -= dt * (0.4 + this.current.lightningRate * 2.2)
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 3.5 + Math.random() * 6.5
        this.lightningFlash = 0.85 + Math.random() * 0.35
        this.onThunder?.(Math.min(1, 0.55 + this.current.lightningRate))
      }
    }
  }
}
