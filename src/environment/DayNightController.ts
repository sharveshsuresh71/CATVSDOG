import * as THREE from 'three'
import type { TrackId } from '../game/track-data'
import type { WeatherMode } from './WeatherController'

export type TimeOfDayMode = 'auto' | 'morning' | 'noon' | 'afternoon' | 'golden-hour' | 'sunset' | 'twilight' | 'night'

export const TIME_OF_DAY_MODES: TimeOfDayMode[] = [
  'auto',
  'morning',
  'noon',
  'afternoon',
  'golden-hour',
  'sunset',
  'twilight',
  'night',
]

export type DayNightSample = {
  stage: Exclude<TimeOfDayMode, 'auto'>
  sunDir: THREE.Vector3
  skyTop: THREE.Color
  skyMid: THREE.Color
  skyHorizon: THREE.Color
  sunColor: THREE.Color
  sunIntensity: number
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiIntensity: number
  ambientColor: THREE.Color
  ambientIntensity: number
  rimColor: THREE.Color
  rimIntensity: number
  nightFactor: number
  headlightsOn: boolean
  streetlightsOn: boolean
}

type PresetColors = {
  sunAngle: [number, number, number]
  skyTop: string
  skyMid: string
  skyHorizon: string
  sunColor: string
  sunIntensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  ambientColor: string
  ambientIntensity: number
  rimColor: string
  rimIntensity: number
  nightFactor: number
}

const TIME_PRESETS: Record<Exclude<TimeOfDayMode, 'auto'>, PresetColors> = {
  morning: {
    sunAngle: [0.65, 0.42, -0.6],
    skyTop: '#3e73b8',
    skyMid: '#96cce8',
    skyHorizon: '#ffe4c4',
    sunColor: '#ffebc7',
    sunIntensity: 2.25,
    hemiSky: '#d4e8f8',
    hemiGround: '#5f594d',
    hemiIntensity: 0.78,
    ambientColor: '#ebe5dc',
    ambientIntensity: 0.24,
    rimColor: '#ffdcb8',
    rimIntensity: 0.32,
    nightFactor: 0,
  },
  noon: {
    sunAngle: [0.38, 0.86, -0.42],
    skyTop: '#2e68b8',
    skyMid: '#86c4e8',
    skyHorizon: '#dff0fa',
    sunColor: '#fff7ea',
    sunIntensity: 2.65,
    hemiSky: '#e2eff8',
    hemiGround: '#635d4f',
    hemiIntensity: 0.82,
    ambientColor: '#eef0ef',
    ambientIntensity: 0.25,
    rimColor: '#c9d7e3',
    rimIntensity: 0.34,
    nightFactor: 0,
  },
  afternoon: {
    sunAngle: [0.45, 0.75, -0.55],
    skyTop: '#3c71b6',
    skyMid: '#9acbe6',
    skyHorizon: '#ffe3bf',
    sunColor: '#fff2dd',
    sunIntensity: 2.5,
    hemiSky: '#dbe7ef',
    hemiGround: '#625b4d',
    hemiIntensity: 0.74,
    ambientColor: '#e6e8e5',
    ambientIntensity: 0.22,
    rimColor: '#c4d0da',
    rimIntensity: 0.32,
    nightFactor: 0,
  },
  'golden-hour': {
    sunAngle: [0.72, 0.26, -0.62],
    skyTop: '#35538e',
    skyMid: '#bf8b9b',
    skyHorizon: '#ffb872',
    sunColor: '#ffc276',
    sunIntensity: 2.35,
    hemiSky: '#ffcf9c',
    hemiGround: '#5e453b',
    hemiIntensity: 0.72,
    ambientColor: '#f2c9a6',
    ambientIntensity: 0.25,
    rimColor: '#ffaa70',
    rimIntensity: 0.42,
    nightFactor: 0.12,
  },
  sunset: {
    sunAngle: [0.78, 0.14, -0.6],
    skyTop: '#232e63',
    skyMid: '#8e5178',
    skyHorizon: '#ff7b52',
    sunColor: '#ff8a4e',
    sunIntensity: 1.95,
    hemiSky: '#e88d7c',
    hemiGround: '#422e3d',
    hemiIntensity: 0.68,
    ambientColor: '#d08b92',
    ambientIntensity: 0.26,
    rimColor: '#ff9666',
    rimIntensity: 0.48,
    nightFactor: 0.35,
  },
  twilight: {
    sunAngle: [0.6, 0.18, -0.75],
    skyTop: '#11193b',
    skyMid: '#2a3769',
    skyHorizon: '#70588c',
    sunColor: '#b7c7ff',
    sunIntensity: 1.6,
    hemiSky: '#7d92d4',
    hemiGround: '#2d2d45',
    hemiIntensity: 0.72,
    ambientColor: '#7684b5',
    ambientIntensity: 0.32,
    rimColor: '#7eb7ff',
    rimIntensity: 0.5,
    nightFactor: 0.74,
  },
  night: {
    sunAngle: [0.45, 0.48, -0.78],
    skyTop: '#091026',
    skyMid: '#142144',
    skyHorizon: '#2c4470',
    sunColor: '#dceaff',
    sunIntensity: 2.05,
    hemiSky: '#9cc2ff',
    hemiGround: '#2c384a',
    hemiIntensity: 0.86,
    ambientColor: '#7a94bd',
    ambientIntensity: 0.38,
    rimColor: '#72b8ff',
    rimIntensity: 0.48,
    nightFactor: 1.0,
  },
}

export class DayNightController {
  mode: TimeOfDayMode = 'auto'
  readonly sample: DayNightSample
  private readonly defaultStage: Exclude<TimeOfDayMode, 'auto'>
  private readonly baseSkyTint: THREE.Color

  constructor(trackId: TrackId, skyHex: string) {
    this.defaultStage = trackId === 'cat-kingdom' ? 'night' : trackId === 'volcano-rush' ? 'golden-hour' : 'afternoon'
    this.baseSkyTint = new THREE.Color(skyHex)
    const p = TIME_PRESETS[this.defaultStage]
    this.sample = {
      stage: this.defaultStage,
      sunDir: new THREE.Vector3(...p.sunAngle).normalize(),
      skyTop: new THREE.Color(p.skyTop),
      skyMid: new THREE.Color(p.skyMid),
      skyHorizon: new THREE.Color(p.skyHorizon),
      sunColor: new THREE.Color(p.sunColor),
      sunIntensity: p.sunIntensity,
      hemiSky: new THREE.Color(p.hemiSky),
      hemiGround: new THREE.Color(p.hemiGround),
      hemiIntensity: p.hemiIntensity,
      ambientColor: new THREE.Color(p.ambientColor),
      ambientIntensity: p.ambientIntensity,
      rimColor: new THREE.Color(p.rimColor),
      rimIntensity: p.rimIntensity,
      nightFactor: p.nightFactor,
      headlightsOn: p.nightFactor > 0.3,
      streetlightsOn: p.nightFactor > 0.25,
    }
  }

  setMode(mode: TimeOfDayMode): void {
    this.mode = mode
  }

  update(dt: number, weatherMode: WeatherMode, stormDarkness: number, fogDensity: number): void {
    let targetStage: Exclude<TimeOfDayMode, 'auto'> = this.mode === 'auto' ? this.defaultStage : this.mode
    if (this.mode === 'auto') {
      if (weatherMode === 'sunset') targetStage = 'sunset'
      else if (weatherMode === 'night') targetStage = 'night'
    }
    this.sample.stage = targetStage
    const p = TIME_PRESETS[targetStage]
    const k = 1 - Math.exp(-2.2 * dt)

    const targetTop = new THREE.Color(p.skyTop)
    const targetMid = new THREE.Color(p.skyMid)
    const targetHor = new THREE.Color(p.skyHorizon)
    if (targetStage === 'afternoon') {
      targetTop.lerp(this.baseSkyTint, 0.28)
      targetMid.lerp(this.baseSkyTint, 0.32)
    }
    if (stormDarkness > 0.01) {
      const stormSlate = new THREE.Color(p.nightFactor > 0.5 ? '#10182b' : '#4a5568')
      targetTop.lerp(stormSlate, stormDarkness * 0.65)
      targetMid.lerp(stormSlate, stormDarkness * 0.62)
      targetHor.lerp(new THREE.Color('#6b7280'), stormDarkness * 0.55)
    }

    const targetSunDir = new THREE.Vector3(...p.sunAngle).normalize()
    this.sample.sunDir.lerp(targetSunDir, k).normalize()
    this.sample.skyTop.lerp(targetTop, k)
    this.sample.skyMid.lerp(targetMid, k)
    this.sample.skyHorizon.lerp(targetHor, k)
    this.sample.sunColor.lerp(new THREE.Color(p.sunColor), k)
    this.sample.hemiSky.lerp(new THREE.Color(p.hemiSky), k)
    this.sample.hemiGround.lerp(new THREE.Color(p.hemiGround), k)
    this.sample.ambientColor.lerp(new THREE.Color(p.ambientColor), k)
    this.sample.rimColor.lerp(new THREE.Color(p.rimColor), k)

    const sunMute = 1 - stormDarkness * 0.45
    this.sample.sunIntensity += (p.sunIntensity * sunMute - this.sample.sunIntensity) * k
    this.sample.hemiIntensity += (p.hemiIntensity - this.sample.hemiIntensity) * k
    this.sample.ambientIntensity += ((p.ambientIntensity + stormDarkness * 0.14) - this.sample.ambientIntensity) * k
    this.sample.rimIntensity += (p.rimIntensity - this.sample.rimIntensity) * k
    this.sample.nightFactor += (p.nightFactor - this.sample.nightFactor) * k

    this.sample.headlightsOn = this.sample.nightFactor > 0.28 || stormDarkness > 0.45 || fogDensity > 0.55
    this.sample.streetlightsOn = this.sample.nightFactor > 0.22 || stormDarkness > 0.42
  }
}
