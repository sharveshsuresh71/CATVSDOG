import * as THREE from 'three'
import type { Racer } from '../game/racer'
import type { DayNightSample } from './DayNightController'
import type { WeatherState } from './WeatherController'

type HeadlightRig = {
  cones: THREE.Group
  spot?: THREE.SpotLight
  targetObj?: THREE.Object3D
}

export class LightingController {
  private readonly rigs = new Map<number, HeadlightRig>()
  private readonly flashColor = new THREE.Color('#d8ecff')
  private readonly beamMat: THREE.MeshBasicMaterial
  private readonly beamGeo: THREE.ConeGeometry
  private readonly poolMat: THREE.MeshBasicMaterial
  private readonly poolGeo: THREE.CircleGeometry

  constructor(
    private readonly scene: THREE.Scene,
    private readonly handles: {
      sun: THREE.DirectionalLight
      hemi: THREE.HemisphereLight
      ambient: THREE.AmbientLight
      rim: THREE.DirectionalLight
      skyMat: THREE.ShaderMaterial
      lampBulbs: THREE.Mesh[]
    },
  ) {
    this.beamMat = new THREE.MeshBasicMaterial({
      color: '#fff6d6',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    this.beamGeo = new THREE.ConeGeometry(1.15, 7.2, 12, 1, true)
    this.beamGeo.rotateX(-Math.PI / 2)
    this.beamGeo.translate(0, 0, 3.6)

    this.poolMat = new THREE.MeshBasicMaterial({
      color: '#fff5cc',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    this.poolGeo = new THREE.CircleGeometry(2.3, 18)
    this.poolGeo.rotateX(-Math.PI / 2)
  }

  private ensureRig(r: Racer, allowSpotlight: boolean): HeadlightRig {
    let rig = this.rigs.get(r.id)
    if (rig) return rig
    const cones = new THREE.Group()
    cones.name = `kart-headlights-${r.id}`
    for (const side of [-0.46, 0.46]) {
      const cone = new THREE.Mesh(this.beamGeo, this.beamMat)
      cone.position.set(side, 0.48, 0.95)
      cone.rotation.x = 0.08
      const pool = new THREE.Mesh(this.poolGeo, this.poolMat)
      pool.position.set(side * 1.4, 0.07, 4.4)
      pool.scale.set(0.95, 1, 2.2)
      cones.add(cone, pool)
    }
    r.view.root.add(cones)
    rig = { cones }
    if (r.isPlayer && allowSpotlight) {
      const spot = new THREE.SpotLight('#fff4d6', 28, 52, Math.PI / 4.2, 0.55, 1.35)
      spot.position.set(0, 0.85, 1.1)
      const targetObj = new THREE.Object3D()
      targetObj.position.set(0, 0.2, 14)
      r.view.root.add(spot, targetObj)
      spot.target = targetObj
      rig.spot = spot
      rig.targetObj = targetObj
    }
    this.rigs.set(r.id, rig)
    return rig
  }

  update(
    focus: THREE.Vector3,
    dayNight: DayNightSample,
    weather: WeatherState,
    lightningFlash: number,
    racers: Racer[],
    allowSpotlight: boolean,
  ): void {
    const { sun, hemi, ambient, rim, skyMat, lampBulbs } = this.handles
    sun.position.copy(focus).addScaledVector(dayNight.sunDir, 110)
    sun.target.position.copy(focus)

    const flash = lightningFlash * 2.4
    sun.color.copy(dayNight.sunColor).lerp(this.flashColor, Math.min(1, lightningFlash * 0.7))
    sun.intensity = dayNight.sunIntensity + flash * 1.25

    hemi.color.copy(dayNight.hemiSky)
    hemi.groundColor.copy(dayNight.hemiGround)
    hemi.intensity = dayNight.hemiIntensity + flash * 0.45

    ambient.color.copy(dayNight.ambientColor)
    ambient.intensity = dayNight.ambientIntensity + flash * 0.35

    rim.color.copy(dayNight.rimColor)
    rim.intensity = dayNight.rimIntensity

    skyMat.uniforms.uSun.value.copy(dayNight.sunDir)
    skyMat.uniforms.uTop.value.copy(dayNight.skyTop).lerp(this.flashColor, lightningFlash * 0.35)
    skyMat.uniforms.uMid.value.copy(dayNight.skyMid).lerp(this.flashColor, lightningFlash * 0.45)
    skyMat.uniforms.uHorizon.value.copy(dayNight.skyHorizon).lerp(this.flashColor, lightningFlash * 0.5)
    skyMat.uniforms.uSunColor.value.copy(dayNight.sunColor)
    skyMat.uniforms.uNight.value = dayNight.nightFactor

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(dayNight.skyHorizon).lerp(dayNight.skyMid, 0.5)
    }
    this.scene.environmentIntensity = THREE.MathUtils.clamp(
      0.56 + dayNight.nightFactor * 0.1 + weather.wetness * 0.25 - weather.stormDarkness * 0.14,
      0.32,
      0.95,
    )

    // Track streetlamp glow at dusk/night/storm
    for (const bulb of lampBulbs) {
      bulb.visible = dayNight.streetlightsOn
    }

    // Headlights on karts in evening/night/storm/dense fog
    const showLights = dayNight.headlightsOn
    for (const r of racers) {
      if (r.eliminated) continue
      const rig = this.ensureRig(r, allowSpotlight)
      rig.cones.visible = showLights && r.respawnTime <= 0
      if (rig.spot) rig.spot.visible = showLights && allowSpotlight && r.respawnTime <= 0
    }
  }
}
