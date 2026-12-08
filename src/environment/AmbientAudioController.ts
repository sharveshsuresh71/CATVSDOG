import type { Audio } from '../engine/audio'
import type { TrackId } from '../game/track-data'
import type { WeatherState } from './WeatherController'

export class AmbientAudioController {
  private started = false
  private rainGain?: GainNode
  private rainFilter?: BiquadFilterNode
  private windGain?: GainNode
  private windFilter?: BiquadFilterNode
  private envGain?: GainNode
  private envFilter?: BiquadFilterNode
  private rainSrc?: AudioBufferSourceNode
  private windSrc?: AudioBufferSourceNode
  private envSrc?: AudioBufferSourceNode
  private cricketOsc?: OscillatorNode
  private cricketGain?: GainNode

  constructor(private readonly audio: Audio, private readonly trackId: TrackId) {}

  private ensureStarted(): void {
    if (this.started || !this.audio.running) return
    this.started = true
    const ctx = this.audio.ctx

    // Rain noise loop on weatherBus
    this.rainSrc = ctx.createBufferSource()
    this.rainSrc.buffer = this.audio.noise
    this.rainSrc.loop = true
    this.rainFilter = ctx.createBiquadFilter()
    this.rainFilter.type = 'bandpass'
    this.rainFilter.frequency.value = 1800
    this.rainFilter.Q.value = 0.65
    this.rainGain = ctx.createGain()
    this.rainGain.gain.value = 0
    this.rainSrc.connect(this.rainFilter).connect(this.rainGain).connect(this.audio.weatherBus)
    this.rainSrc.start()

    // Wind / Blizzard howl on weatherBus
    this.windSrc = ctx.createBufferSource()
    this.windSrc.buffer = this.audio.noise
    this.windSrc.loop = true
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.frequency.value = 420
    this.windFilter.Q.value = 2.6
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.audio.weatherBus)
    this.windSrc.start()

    // Biome ambient air / distant water / forest bed on envBus
    this.envSrc = ctx.createBufferSource()
    this.envSrc.buffer = this.audio.noise
    this.envSrc.loop = true
    this.envFilter = ctx.createBiquadFilter()
    this.envFilter.type = 'lowpass'
    this.envFilter.frequency.value = this.trackId === 'jungle-chaos' ? 950 : this.trackId === 'volcano-rush' ? 320 : 620
    this.envGain = ctx.createGain()
    this.envGain.gain.value = 0
    this.envSrc.connect(this.envFilter).connect(this.envGain).connect(this.audio.envBus)
    this.envSrc.start()

    // Subtle night cricket shimmer on envBus
    this.cricketOsc = ctx.createOscillator()
    this.cricketOsc.type = 'triangle'
    this.cricketOsc.frequency.value = 3950
    this.cricketGain = ctx.createGain()
    this.cricketGain.gain.value = 0
    this.cricketOsc.connect(this.cricketGain).connect(this.audio.envBus)
    this.cricketOsc.start()
  }

  update(time: number, weather: WeatherState, nightFactor: number, activeRace: boolean): void {
    if (!this.audio.running) return
    this.ensureStarted()
    const ctx = this.audio.ctx
    const t = ctx.currentTime

    const masterActive = activeRace ? 1 : 0.45
    const targetRain = weather.rainDensity * 0.22 * masterActive
    const targetWind = (weather.windStrength * 0.14 + weather.snowDensity * 0.12) * masterActive
    const targetEnv = (0.045 + weather.windStrength * 0.025) * masterActive

    this.rainGain?.gain.setTargetAtTime(targetRain, t, 0.18)
    this.rainFilter?.frequency.setTargetAtTime(1400 + weather.rainDensity * 1400, t, 0.2)

    this.windGain?.gain.setTargetAtTime(targetWind, t, 0.2)
    this.windFilter?.frequency.setTargetAtTime(280 + weather.windStrength * 480 + Math.sin(time * 0.9) * 85, t, 0.15)

    this.envGain?.gain.setTargetAtTime(targetEnv, t, 0.25)

    // Night cricket chirp pulse envelope
    if (this.cricketGain) {
      const chirp = nightFactor > 0.45 && weather.rainDensity < 0.35
        ? (Math.sin(time * 28) > 0.35 ? 0.009 * nightFactor * masterActive : 0)
        : 0
      this.cricketGain.gain.setTargetAtTime(chirp, t, 0.03)
    }
  }

  triggerThunder(strength: number): void {
    if (!this.audio.running) return
    this.audio.play('weather_thunder', { gain: Math.min(1, 0.55 + strength * 0.45) }, 1.2)
  }

  dispose(): void {
    if (!this.started) return
    this.started = false
    try { this.rainSrc?.stop() } catch {}
    try { this.windSrc?.stop() } catch {}
    try { this.envSrc?.stop() } catch {}
    try { this.cricketOsc?.stop() } catch {}
    this.rainGain?.disconnect()
    this.windGain?.disconnect()
    this.envGain?.disconnect()
    this.cricketGain?.disconnect()
  }
}
