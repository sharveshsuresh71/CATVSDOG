import { BASE_KART, CONFIG } from './config'

type ApplyMode = 'LIVE' | 'NEXT_RUN'
type Boundary = 'run'
type Integrity = 'COSMETIC' | 'GAMEPLAY'
type Control = {
  id: string
  type: 'number'
  category: string
  label: string
  description: string
  unit: string
  default: number
  min: number
  max: number
  step: number
  applyMode: ApplyMode
  integrity: Integrity
}
type Binding = { control: Control; boundary?: Boundary; read(): number; write(value: number): void }

type MutableRecord = Record<string, number>
const bindings: Binding[] = []
const defaultValues: Record<string, number> = {}

function control(
  id: string,
  category: string,
  label: string,
  unit: string,
  target: MutableRecord,
  key: string,
  min: number,
  max: number,
  step: number,
  integrity: Integrity,
  boundary?: Boundary,
): void {
  const initial = target[key]
  const applyMode: ApplyMode = boundary ? 'NEXT_RUN' : 'LIVE'
  const descriptor: Control = Object.freeze({
    id,
    type: 'number',
    category,
    label,
    description: boundary ? 'Applies when the next race starts.' : 'Updates the active race immediately.',
    unit,
    default: initial,
    min,
    max,
    step,
    applyMode,
    integrity,
  })
  defaultValues[id] = initial
  bindings.push({
    control: descriptor,
    boundary,
    read: () => target[key],
    write: value => { target[key] = value },
  })
}

// These controls intentionally match existing runtime consumers. Kart physics are
// copied into each Racer at spawn, so those values take effect at the next race.
control('kart.maxSpeed', 'Kart handling', 'Top speed', 'm/s', BASE_KART as unknown as MutableRecord, 'maxSpeed', 18, 34, 0.5, 'GAMEPLAY', 'run')
control('kart.accel', 'Kart handling', 'Acceleration', 'm/s²', BASE_KART as unknown as MutableRecord, 'accel', 10, 28, 0.5, 'GAMEPLAY', 'run')
control('kart.turnRate', 'Kart handling', 'Steering response', '×', BASE_KART as unknown as MutableRecord, 'turnRate', 1, 3.5, 0.05, 'GAMEPLAY', 'run')
control('kart.grip', 'Kart handling', 'Tire grip', '×', BASE_KART as unknown as MutableRecord, 'grip', 5, 20, 0.5, 'GAMEPLAY', 'run')
control('kart.driftGrip', 'Kart handling', 'Drift grip', '×', BASE_KART as unknown as MutableRecord, 'driftGrip', 0.8, 5, 0.1, 'GAMEPLAY', 'run')
control('kart.boostSpeed', 'Kart handling', 'Boost speed', 'm/s', BASE_KART as unknown as MutableRecord, 'boostSpeed', 24, 42, 0.5, 'GAMEPLAY', 'run')
control('camera.fov', 'Camera', 'Field of view', '°', CONFIG.camera as unknown as MutableRecord, 'fov', 45, 85, 1, 'COSMETIC')
control('camera.boostFov', 'Camera', 'Boost field of view', '°', CONFIG.camera as unknown as MutableRecord, 'boostFov', 55, 100, 1, 'COSMETIC')
control('camera.distance', 'Camera', 'Chase distance', 'm', CONFIG.camera as unknown as MutableRecord, 'distance', 4, 10, 0.1, 'COSMETIC')
control('camera.height', 'Camera', 'Chase height', 'm', CONFIG.camera as unknown as MutableRecord, 'height', 1, 4, 0.1, 'COSMETIC')
control('camera.lookAhead', 'Camera', 'Look-ahead distance', 'm', CONFIG.camera as unknown as MutableRecord, 'lookAhead', 2, 10, 0.5, 'COSMETIC')
control('camera.follow', 'Camera', 'Follow smoothing', '×', CONFIG.camera as unknown as MutableRecord, 'follow', 3, 16, 0.5, 'COSMETIC')
control('race.countdown', 'Race', 'Countdown duration', 's', CONFIG.race as unknown as MutableRecord, 'countdown', 2, 5, 0.5, 'GAMEPLAY')

const byId = new Map(bindings.map(binding => [binding.control.id, binding]))
let requested: Record<string, number> = { ...defaultValues }
let unranked = false

function differsFromDefaults(): boolean {
  return bindings.some(binding => binding.control.integrity === 'GAMEPLAY' && binding.read() !== binding.control.default)
}

export const tuning = {
  get unranked(): boolean { return unranked },
  controls: Object.freeze(bindings.map(binding => binding.control)),
  read() {
    return {
      requested: { ...requested },
      active: Object.fromEntries(bindings.map(binding => [binding.control.id, binding.read()])),
    }
  },
  apply(patch: unknown): void {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Invalid patch')
    const entries = Object.entries(patch)
    if (entries.length > bindings.length) throw new Error('Invalid patch')
    for (const [id, value] of entries) {
      const descriptor = byId.get(id)?.control
      if (!descriptor || typeof value !== 'number' || !Number.isFinite(value) || value < descriptor.min || value > descriptor.max) throw new Error('Invalid value')
      const steps = (value - descriptor.min) / descriptor.step
      if (value !== descriptor.default && Math.abs(steps - Math.round(steps)) > 1e-7) throw new Error('Invalid increment')
    }
    requested = { ...requested, ...Object.fromEntries(entries) }
    for (const [id, value] of entries) {
      const binding = byId.get(id)!
      if (binding.control.applyMode === 'LIVE') binding.write(value)
    }
    unranked ||= differsFromDefaults()
  },
  activate(boundary: Boundary): void {
    for (const binding of bindings) if (binding.boundary === boundary) binding.write(requested[binding.control.id])
    unranked = differsFromDefaults()
  },
}
