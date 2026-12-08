import * as THREE from 'three'
import type { Audio } from '../engine/audio'
import type { Quality } from '../engine/save'
import type { Fx } from '../game/fx'
import type { Racer } from '../game/racer'
import type { Scenery } from '../game/scenery'
import { WALL, type Track } from '../game/track'
import { AmbientAudioController } from './AmbientAudioController'
import { DayNightController, type TimeOfDayMode } from './DayNightController'
import { getEnvironmentQualityProfile, type EnvironmentQualityProfile } from './EnvironmentalQualitySettings'
import { FogSystem } from './FogSystem'
import { LightingController } from './LightingController'
import { RainSystem } from './RainSystem'
import { SnowSystem } from './SnowSystem'
import { WaterSystem } from './WaterSystem'
import { WeatherController, type WeatherMode, type WeatherOverrides, type WeatherState } from './WeatherController'
import { WindSystem } from './WindSystem'

export type EnvironmentStateSnapshot = {
  weatherMode: WeatherMode
  activePreset: Exclude<WeatherMode, 'auto'>
  timeOfDay: TimeOfDayMode
  stage: Exclude<TimeOfDayMode, 'auto'>
  state: WeatherState
  intensity: number
  transitionDuration: number
}

type BirdActor = {
  root: THREE.Group
  wingL: THREE.Mesh
  wingR: THREE.Mesh
  centerX: number
  centerZ: number
  radius: number
  height: number
  speed: number
  phase: number
}

type ButterflyActor = {
  root: THREE.Group
  wingL: THREE.Mesh
  wingR: THREE.Mesh
  anchorX: number
  anchorY: number
  anchorZ: number
  phase: number
  speed: number
}

type BannerActor = {
  cloth: THREE.Mesh
  phase: number
  baseYaw: number
}

export class EnvironmentController {
  readonly weather: WeatherController
  readonly dayNight: DayNightController
  readonly lighting: LightingController
  readonly fog: FogSystem
  readonly wind: WindSystem
  readonly rain: RainSystem
  readonly snow: SnowSystem
  readonly water: WaterSystem
  readonly ambientAudio: AmbientAudioController

  private profile: EnvironmentQualityProfile
  private readonly surfaceUniforms = {
    uWetness: { value: 0 },
    uSnowCover: { value: 0 },
    uTime: { value: 0 },
  }
  private readonly extrasGroup = new THREE.Group()
  private readonly birds: BirdActor[] = []
  private readonly butterflies: ButterflyActor[] = []
  private readonly banners: BannerActor[] = []
  private readonly cloudColorTarget = new THREE.Color('#ffffff')
  private readonly cloudColorNight = new THREE.Color('#2d3e66')
  private readonly cloudColorStorm = new THREE.Color('#64748b')

  constructor(
    scene: THREE.Scene,
    private readonly track: Track,
    private readonly scenery: Scenery,
    audio: Audio,
    private readonly fx: Fx,
    quality: Quality,
    initialWeather: WeatherMode = 'auto',
    initialTime: TimeOfDayMode = 'auto',
  ) {
    this.profile = getEnvironmentQualityProfile(quality)
    this.ambientAudio = new AmbientAudioController(audio, track.trackId)
    this.weather = new WeatherController(track.trackId, initialWeather, strength => {
      this.ambientAudio.triggerThunder(strength)
    })
    this.dayNight = new DayNightController(track.trackId, track.palette.sky)
    this.dayNight.setMode(initialTime)

    this.lighting = new LightingController(scene, {
      sun: scenery.sun,
      hemi: scenery.hemi,
      ambient: scenery.ambient,
      rim: scenery.rim,
      skyMat: scenery.skyMat,
      lampBulbs: scenery.lampBulbs,
    })
    this.fog = new FogSystem(scene, scenery.hasUploadedEnvironment)
    this.wind = new WindSystem(scene)
    this.rain = new RainSystem(scene)
    this.snow = new SnowSystem(scene)
    this.water = new WaterSystem(scene, scenery.waters, scenery.waterMat, scenery.waterNormal)

    this.installRoadAndTerrainShaders()
    this.extrasGroup.name = 'environment-living-details'
    scene.add(this.extrasGroup)
    this.buildLivingWorldDetails()
    this.setQuality(quality)
  }

  private installRoadAndTerrainShaders(): void {
    const uniforms = this.surfaceUniforms
    const hookedMaterials = new Set<THREE.Material>()

    this.track.group.traverse(obj => {
      if (!(obj instanceof THREE.Mesh) || !obj.userData.trackRoadSurface) return
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      mats.forEach((mat, idx) => {
        if (!(mat instanceof THREE.MeshStandardMaterial) || hookedMaterials.has(mat)) return
        hookedMaterials.add(mat)
        const isAsphalt = idx === 1 || mats.length === 1
        mat.onBeforeCompile = shader => {
          shader.uniforms.uWetness = uniforms.uWetness
          shader.uniforms.uSnowCover = uniforms.uSnowCover
          shader.uniforms.uTime = uniforms.uTime
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vEnvWorldPos;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvEnvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uWetness;\nuniform float uSnowCover;\nuniform float uTime;\nvarying vec3 vEnvWorldPos;')
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
              float macroRoad = sin(vEnvWorldPos.x * 0.045) * cos(vEnvWorldPos.z * 0.045) * 0.5 + 0.5;
              float puddleNoise = sin(vEnvWorldPos.x * 0.19) * cos(vEnvWorldPos.z * 0.19) + 0.52 * sin(vEnvWorldPos.x * 0.47 + vEnvWorldPos.z * 0.33);
              float puddleMask = smoothstep(-0.08, 0.78, puddleNoise) * uWetness;
              ${isAsphalt ? 'roughnessFactor = clamp(roughnessFactor + (macroRoad - 0.5) * 0.14, 0.55, 0.98);' : ''}
              roughnessFactor = mix(roughnessFactor, ${isAsphalt ? '0.09' : '0.24'}, clamp(uWetness * 0.48 + puddleMask * 0.52, 0.0, 0.95));`,
            )
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              float roadPatch = sin(vEnvWorldPos.x * 0.032 + vEnvWorldPos.z * 0.021) * cos(vEnvWorldPos.z * 0.038 - vEnvWorldPos.x * 0.017);
              ${isAsphalt ? 'diffuseColor.rgb *= (0.94 + roadPatch * 0.075);' : ''}
              float wetDarken = mix(1.0, ${isAsphalt ? '0.56' : '0.70'}, uWetness);
              diffuseColor.rgb *= wetDarken;
              ${isAsphalt ? 'float edgeSnow = 0.0;' : 'float edgeSnow = clamp(uSnowCover * 0.55, 0.0, 0.55);'}
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.99), edgeSnow);`,
            )
        }
        mat.customProgramCacheKey = () => `track-weather-v2-${isAsphalt ? 'asphalt' : 'kerb'}`
        mat.needsUpdate = true
      })
    })

    // Realistic terrain: world-space macro meadow breakup, slope-based striated rock cliffs, dampness & snow
    const tMat = this.scenery.terrainMat
    const isVolcano = this.track.trackId === 'volcano-rush'
    tMat.onBeforeCompile = shader => {
      shader.uniforms.uWetness = uniforms.uWetness
      shader.uniforms.uSnowCover = uniforms.uSnowCover
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTerrWorldPos;\nvarying vec3 vTerrWorldNorm;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvTerrWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrWorldNorm = normalize(mat3(modelMatrix) * objectNormal);',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWetness;\nuniform float uSnowCover;\nvarying vec3 vTerrWorldPos;\nvarying vec3 vTerrWorldNorm;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Eliminate repetitive tiling with multi-scale world-space foliage/earth variation
          float macroA = sin(vTerrWorldPos.x * 0.028) * cos(vTerrWorldPos.z * 0.024);
          float macroB = sin(vTerrWorldPos.x * 0.095 + vTerrWorldPos.z * 0.072);
          float macroTone = 0.90 + macroA * 0.09 + macroB * 0.045;
          vec3 dryGrassTint = diffuseColor.rgb * vec3(1.10, 1.02, 0.84);
          diffuseColor.rgb = mix(diffuseColor.rgb, dryGrassTint, smoothstep(0.15, 0.85, macroA * 0.5 + 0.5) * 0.36) * macroTone;

          // Automatic stratified rock cliff shading on steep hillsides
          float slopeRock = 1.0 - smoothstep(0.58, 0.86, vTerrWorldNorm.y);
          float strata = 0.5 + 0.5 * sin(vTerrWorldPos.y * 1.45 + sin(vTerrWorldPos.x * 0.14 + vTerrWorldPos.z * 0.12) * 2.2);
          vec3 rockBase = ${isVolcano ? 'vec3(0.14, 0.11, 0.12)' : 'vec3(0.24, 0.25, 0.24)'};
          vec3 rockBand = ${isVolcano ? 'vec3(0.24, 0.16, 0.14)' : 'vec3(0.36, 0.35, 0.32)'};
          vec3 rockCol = mix(rockBase, rockBand, strata) * (0.85 + 0.22 * macroB);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, slopeRock * 0.88);

          // Dampness darkening & horizontal snow accumulation
          diffuseColor.rgb *= mix(1.0, 0.72, uWetness * 0.75);
          float flatUp = smoothstep(0.50, 0.88, vTerrWorldNorm.y);
          float snowPatch = smoothstep(-0.3, 0.65, sin(vTerrWorldPos.x * 0.08) * cos(vTerrWorldPos.z * 0.08));
          float snowAmt = clamp(uSnowCover * flatUp * (0.65 + 0.35 * snowPatch), 0.0, 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.95, 1.0), snowAmt);`,
        )
    }
    tMat.customProgramCacheKey = () => `terrain-weather-v2-${isVolcano ? 'volc' : 'nat'}`
    tMat.needsUpdate = true
  }

  private buildLivingWorldDetails(): void {
    // 1. High circling birds (well above track canopy at y=28..44)
    const birdMat = new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 0.75 })
    const birdBodyGeo = new THREE.ConeGeometry(0.16, 0.75, 5)
    birdBodyGeo.rotateX(Math.PI / 2)
    const wingGeo = new THREE.PlaneGeometry(0.95, 0.36)
    wingGeo.rotateX(-Math.PI / 2)

    for (let i = 0; i < 20; i += 1) {
      const root = new THREE.Group()
      const body = new THREE.Mesh(birdBodyGeo, birdMat)
      const wingL = new THREE.Mesh(wingGeo, birdMat)
      wingL.material = new THREE.MeshStandardMaterial({ color: '#3b4252', side: THREE.DoubleSide, roughness: 0.75 })
      wingL.position.x = -0.45
      const wingR = wingL.clone()
      wingR.position.x = 0.45
      root.add(body, wingL, wingR)
      this.extrasGroup.add(root)
      const angle = (i / 20) * Math.PI * 2
      this.birds.push({
        root,
        wingL,
        wingR,
        centerX: Math.cos(angle) * 75,
        centerZ: Math.sin(angle) * 75,
        radius: 36 + (i % 5) * 14,
        height: 28 + (i % 4) * 4.5,
        speed: 0.14 + (i % 3) * 0.04,
        phase: i * 1.3,
      })
    }

    // 2. Roadside butterflies positioned strictly OUTSIDE track barrier clearance
    const bfColors = ['#fde047', '#f472b6', '#38bdf8', '#c084fc']
    const bfWingGeo = new THREE.PlaneGeometry(0.24, 0.28)
    for (let i = 0; i < 20; i += 1) {
      const s = (i / 20) * this.track.length
      const smp = this.track.main.at(s)
      const side = i % 2 === 0 ? 1 : -1
      const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 5.2 + (i % 3) * 2.5))
      if (this.scenery.roadFieldQuery(pos.x, pos.z, 4).d < 3.0) continue
      const y = this.scenery.groundHeightAt(pos.x, pos.z) + 1.35
      const root = new THREE.Group()
      const mat = new THREE.MeshBasicMaterial({ color: bfColors[i % bfColors.length], side: THREE.DoubleSide })
      const wingL = new THREE.Mesh(bfWingGeo, mat)
      wingL.position.x = -0.12
      const wingR = new THREE.Mesh(bfWingGeo, mat)
      wingR.position.x = 0.12
      root.add(wingL, wingR)
      root.position.set(pos.x, y, pos.z)
      this.extrasGroup.add(root)
      this.butterflies.push({
        root,
        wingL,
        wingR,
        anchorX: pos.x,
        anchorY: y,
        anchorZ: pos.z,
        phase: i * 0.9,
        speed: 1.4 + (i % 4) * 0.35,
      })
    }

    // 3. Wind-fluttering Cat vs Dog pennants/flags placed cleanly outside barriers
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.6, 8)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.65, roughness: 0.35 })
    const flagGeo = new THREE.PlaneGeometry(1.9, 0.95, 6, 2)
    flagGeo.translate(0.95, 0, 0)
    const catFlagMat = new THREE.MeshStandardMaterial({ color: '#9d4edd', emissive: '#4c1d95', emissiveIntensity: 0.15, side: THREE.DoubleSide, roughness: 0.6 })
    const dogFlagMat = new THREE.MeshStandardMaterial({ color: '#ff7b29', emissive: '#9a3412', emissiveIntensity: 0.15, side: THREE.DoubleSide, roughness: 0.6 })

    for (let i = 0; i < 14; i += 1) {
      const s = 45 + (i / 14) * (this.track.length - 90)
      const smp = this.track.main.at(s)
      const side = i % 2 === 0 ? 1 : -1
      const pos = smp.pos.clone().addScaledVector(smp.right, side * (WALL + 3.8))
      if (this.scenery.roadFieldQuery(pos.x, pos.z, 4).d < 2.8) continue
      const y = Math.min(smp.pos.y + 0.15, Math.max(smp.pos.y - 0.65, this.scenery.groundHeightAt(pos.x, pos.z) - 0.18))
      const pole = new THREE.Mesh(poleGeo, poleMat)
      pole.position.set(pos.x, y + 2.3, pos.z)
      pole.castShadow = true
      const cloth = new THREE.Mesh(flagGeo, i % 2 === 0 ? catFlagMat : dogFlagMat)
      cloth.position.set(pos.x, y + 4.0, pos.z)
      const baseYaw = Math.atan2(smp.tan.x, smp.tan.z)
      cloth.rotation.y = baseYaw
      this.extrasGroup.add(pole, cloth)
      this.banners.push({ cloth, phase: i * 1.1, baseYaw })
    }
  }

  setQuality(q: Quality): void {
    this.profile = getEnvironmentQualityProfile(q)
    this.rain.setBudget(this.profile.rainCount)
    this.snow.setBudget(this.profile.snowCount)
    this.wind.setBudget(this.profile.windParticleCount)
    this.water.setBudget(this.profile.waterRipples)
  }

  setWeatherMode(mode: WeatherMode, immediate = false): void {
    this.weather.setMode(mode, immediate)
  }

  setWeatherOverrides(patch: WeatherOverrides): void {
    this.weather.setOverrides(patch)
  }

  clearWeatherOverrides(): void {
    this.weather.clearOverrides()
  }

  setTimeOfDay(mode: TimeOfDayMode): void {
    this.dayNight.setMode(mode)
  }

  getState(): EnvironmentStateSnapshot {
    return {
      weatherMode: this.weather.mode,
      activePreset: this.weather.activePresetName,
      timeOfDay: this.dayNight.mode,
      stage: this.dayNight.sample.stage,
      state: { ...this.weather.current },
      intensity: this.weather.intensity,
      transitionDuration: this.weather.transitionDuration,
    }
  }

  update(dt: number, time: number, focus: THREE.Vector3, racers: Racer[], activeRace: boolean): void {
    this.weather.update(dt)
    const w = this.weather.current

    this.dayNight.update(dt, this.weather.mode, w.stormDarkness, w.fogDensity)
    const dn = this.dayNight.sample

    this.lighting.update(focus, dn, w, this.weather.lightningFlash, racers, this.profile.headlightsSpotlight)
    this.fog.update(dt, dn, w)
    this.wind.update(dt, time, w.windStrength, focus)
    this.rain.update(dt, w.rainDensity, w.windStrength, this.wind.direction, focus)
    this.snow.update(dt, time, w.snowDensity, w.windStrength, this.wind.direction, focus)
    this.water.update(dt, time, w.rainDensity, w.windStrength, racers, this.fx)

    if (activeRace) {
      this.rain.emitWheelSpray(dt, w.wetness, racers, this.fx, focus)
      this.snow.emitWheelSpray(dt, w.snowCover, racers, this.fx, focus)
    }

    // Update road & terrain weather uniforms
    this.surfaceUniforms.uTime.value = time
    this.surfaceUniforms.uWetness.value = this.profile.wetReflections ? w.wetness : w.wetness * 0.45
    this.surfaceUniforms.uSnowCover.value = this.profile.snowAccumulation ? w.snowCover : 0

    // Cloud coverage & mood color
    const clouds = this.scenery.clouds
    if (clouds.children.length > 0) {
      const firstChild = clouds.children[0] as THREE.Group
      const sprite = firstChild.children[0] as THREE.Mesh | undefined
      const mat = sprite?.material as THREE.MeshBasicMaterial | undefined
      if (mat) {
        this.cloudColorTarget
          .set(this.track.trackId === 'volcano-rush' ? '#d8a690' : '#ffffff')
          .lerp(this.cloudColorStorm, w.stormDarkness * 0.72)
          .lerp(this.cloudColorNight, dn.nightFactor * 0.75)
        mat.color.copy(this.cloudColorTarget)
        mat.opacity = THREE.MathUtils.clamp(0.08 + w.cloudCoverage * 0.44, 0, 0.56)
      }
      clouds.visible = w.cloudCoverage > 0.04
    }

    // Animate circling birds
    const calmWeather = w.rainDensity < 0.5 && w.snowDensity < 0.5
    for (let i = 0; i < this.birds.length; i += 1) {
      const b = this.birds[i]
      const show = i < this.profile.birdCount && dn.nightFactor < 0.75 && w.stormDarkness < 0.65
      b.root.visible = show
      if (!show) continue
      const ang = time * b.speed + b.phase
      b.root.position.set(
        b.centerX + Math.cos(ang) * b.radius,
        b.height + Math.sin(time * 0.9 + b.phase) * 1.8,
        b.centerZ + Math.sin(ang) * b.radius,
      )
      b.root.rotation.y = -ang
      const flap = Math.sin(time * 8.5 + b.phase) * 0.48
      b.wingL.rotation.z = flap
      b.wingR.rotation.z = -flap
    }

    // Animate roadside butterflies in pleasant daytime weather
    for (let i = 0; i < this.butterflies.length; i += 1) {
      const bf = this.butterflies[i]
      const show = i < this.profile.butterflyCount && calmWeather && dn.nightFactor < 0.45 && w.windStrength < 0.7
      bf.root.visible = show
      if (!show) continue
      bf.root.position.set(
        bf.anchorX + Math.sin(time * bf.speed + bf.phase) * 1.4,
        bf.anchorY + Math.sin(time * 2.8 + bf.phase) * 0.45,
        bf.anchorZ + Math.cos(time * bf.speed * 0.9 + bf.phase) * 1.4,
      )
      bf.root.rotation.y = time * 1.6 + bf.phase
      const flap = Math.sin(time * 22 + bf.phase) * 0.85
      bf.wingL.rotation.y = flap
      bf.wingR.rotation.y = -flap
    }

    // Animate wind-fluttering Cat vs Dog flags
    const windSpeed = 4.5 + w.windStrength * 11
    const windAmp = 0.08 + w.windStrength * 0.24
    for (const b of this.banners) {
      b.cloth.rotation.y = b.baseYaw + Math.sin(time * windSpeed + b.phase) * windAmp
      b.cloth.rotation.z = Math.cos(time * (windSpeed * 0.7) + b.phase) * (windAmp * 0.35)
    }

    this.ambientAudio.update(time, w, dn.nightFactor, activeRace)
  }

  dispose(): void {
    this.ambientAudio.dispose()
    this.extrasGroup.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.dispose()
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose()
    })
  }
}
