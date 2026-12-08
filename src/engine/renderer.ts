import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import type { Quality } from './save'

type Preset = { pixelRatio: number; shadows: boolean; shadowMap: number; bloom: boolean; antialias: boolean }
export const QUALITY_PRESETS: Record<Quality, Preset> = {
  low: { pixelRatio: 1, shadows: false, shadowMap: 512, bloom: false, antialias: false },
  medium: { pixelRatio: 1.5, shadows: true, shadowMap: 1024, bloom: false, antialias: true },
  high: { pixelRatio: 2, shadows: true, shadowMap: 2048, bloom: true, antialias: true },
  ultra: { pixelRatio: 2, shadows: true, shadowMap: 4096, bloom: true, antialias: true },
}

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.18 },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.06 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // Subtle linear saturation boost without clipping highlights
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum), c, uSaturation);
      // Gentle S-curve contrast around mid-grey
      c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);
      // Warm sunlit highlights, slightly cooler deep shadows
      vec3 shadowTint = vec3(0.97, 0.99, 1.03);
      vec3 highTint = vec3(1.02, 1.005, 0.985);
      c *= mix(shadowTint, highTint, smoothstep(0.05, 0.75, lum));
      // Soft broadcast lens vignette
      vec2 d = (vUv - 0.5) * vec2(1.15, 1.0);
      float vig = 1.0 - smoothstep(0.38, 0.92, dot(d, d)) * uVignette;
      gl_FragColor = vec4(c * vig, tex.a);
    }
  `,
}

/** Pick a starting quality from device hints; the player can override it in Settings. */
export function suggestQuality(): Quality {
  const coarse = matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency ?? 4
  if (coarse || cores <= 4) return 'medium'
  return 'high'
}

/**
 * Owns the WebGL renderer, the optional post-processing chain and resize handling.
 * Scenes call `render(scene, camera)`; they never touch the composer directly.
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer
  readonly isSoftwareGl: boolean
  private composer?: EffectComposer
  private bloom?: UnrealBloomPass
  private grade?: ShaderPass
  private preset: Preset
  private scene?: THREE.Scene
  private camera?: THREE.PerspectiveCamera

  constructor(readonly canvas: HTMLCanvasElement, quality: Quality) {
    this.preset = QUALITY_PRESETS[quality]
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: this.preset.antialias, powerPreference: 'high-performance' })
    const rawGl = this.gl.getContext()
    const dbg = rawGl.getExtension('WEBGL_debug_renderer_info')
    const glName = dbg ? String(rawGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : ''
    this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glName)
    this.gl.outputColorSpace = THREE.SRGBColorSpace
    this.gl.toneMapping = THREE.ACESFilmicToneMapping
    this.gl.toneMappingExposure = 1.06
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap
    this.applyQuality(quality)
    window.addEventListener('resize', () => this.resize())
  }

  get shadowMapSize(): number {
    return this.isSoftwareGl ? Math.min(512, this.preset.shadowMap) : this.preset.shadowMap
  }

  applyQuality(quality: Quality): void {
    this.preset = QUALITY_PRESETS[quality]
    this.gl.shadowMap.enabled = this.isSoftwareGl ? false : this.preset.shadows
    this.gl.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.preset.pixelRatio))
    this.bloom?.dispose()
    this.grade?.dispose()
    this.composer?.dispose()
    this.composer = undefined
    this.bloom = undefined
    this.grade = undefined
    this.resize()
  }

  private ensureComposer(scene: THREE.Scene, camera: THREE.PerspectiveCamera): EffectComposer | undefined {
    if (!this.preset.bloom || this.isSoftwareGl) return undefined
    if (this.composer && this.scene === scene && this.camera === camera) return this.composer
    this.scene = scene
    this.camera = camera
    const size = this.gl.getSize(new THREE.Vector2())
    this.composer = new EffectComposer(this.gl)
    this.composer.addPass(new RenderPass(scene, camera))
    // Selective HDR bloom for sun glint, LED gantry lights, boost chevrons, and night lamps.
    this.bloom = new UnrealBloomPass(size, 0.22, 0.34, 1.12)
    this.composer.addPass(this.bloom)
    this.grade = new ShaderPass(FilmicGradeShader)
    this.composer.addPass(this.grade)
    this.composer.addPass(new OutputPass())
    this.composer.setSize(size.x, size.y)
    return this.composer
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.gl.setSize(w, h, false)
    this.composer?.setSize(w, h)
    if (this.camera) {
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    if (Math.abs(camera.aspect - w / h) > 1e-3) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const composer = this.ensureComposer(scene, camera)
    if (composer) composer.render()
    else this.gl.render(scene, camera)
  }

  async waitSoftwareFrame(): Promise<void> {
    if (!this.isSoftwareGl) return
    const raw = this.gl.getContext() as WebGL2RenderingContext
    if (typeof raw.fenceSync === 'function') {
      const sync = raw.fenceSync(raw.SYNC_GPU_COMMANDS_COMPLETE, 0)
      if (sync) {
        raw.flush()
        for (let i = 0; i < 40; i += 1) {
          const status = raw.clientWaitSync(sync, 0, 0)
          if (status === raw.ALREADY_SIGNALED || status === raw.CONDITION_SATISFIED) break
          await new Promise(r => setTimeout(r, 8))
        }
        raw.deleteSync(sync)
      }
    }
    await new Promise(r => setTimeout(r, 60))
  }
}
