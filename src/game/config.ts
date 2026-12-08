import type { KartSpec } from '../engine/kart'

/**
 * All gameplay tuning in one place. Change numbers here before touching game code; tests read
 * the same values so rule changes stay covered.
 */
export const BASE_KART: KartSpec = {
  radius: 0.62,
  rideHeight: 0.62,
  mass: 1,
  maxSpeed: 25,
  accel: 13,
  reverseSpeed: 8,
  brakeDecel: 25,
  coastDecel: 3.4,
  turnRate: 1.75,
  grip: 10.2,
  driftGrip: 2.4,
  driftWide: 0.2,
  driftTight: 0.82,
  driftMinSpeed: 10,
  hopSpeed: 5.4,
  gravity: -34,
  maxFall: -42,
  tiers: [0.75, 1.65, 2.7],
  tierBoost: [0.55, 1.0, 1.5],
  boostSpeed: 32,
  boostAccel: 46,
  wallGlance: 0.6,
}

export const CONFIG = {
  race: {
    laps: 2,
    racers: 8,
    countdown: 3,
    /** Throttle held within this window before GO earns a start boost. */
    startBoostWindow: 0.45,
    /** Throttle held earlier than this (seconds before GO) stalls the engine briefly. */
    stallBefore: 1.6,
    killDepth: 14,
    respawnSeconds: 1.1,
    /** Seconds after the player finishes before the results screen. */
    resultsDelay: 3.2,
  },
  surface: {
    offroadSpeed: 0.74,
    offroadGrip: 0.85,
    fluffSpeed: 0.5,
  },
  items: {
    boxRespawn: 3.2,
    roulette: 1.1,
    /** Timed protection supplied by the bubble item. */
    shieldSeconds: 6.5,
    cheeseShieldSeconds: 10,
    rocketSeconds: 2.7,
    rocketPower: 1.38,
    thunderSeconds: 1.45,
    thunderPower: 1.62,
    trapStick: 1.35,
    trapLife: 40,
    maxTraps: 10,
    beeSpeed: 40,
    beeLife: 9,
    beeSpin: 1.25,
    /** Distance at which a fish missile gives up following the racing line and homes directly. */
    beeHoming: 22,
    boneFuse: 1.25,
    boneRadius: 5,
    pawRange: 5.2,
    pawSpin: 0.9,
  },
  ai: {
    /** Catch-up: top-speed multiplier range relative to the player's track distance. */
    catchUpMax: 0.07,
    slowDownMax: 0.06,
    catchUpRange: 140,
    shortcutChance: [0.15, 0.35, 0.55, 0.7, 0.85],
  },
  camera: {
    fov: 64,
    boostFov: 80,
    distance: 6.2,
    height: 2.35,
    lookAhead: 5,
    follow: 9,
  },
} as const

export type ItemKind = 'fish' | 'bone' | 'banana' | 'cheese' | 'rocket' | 'bubble' | 'paw' | 'thunder'
export const ITEM_KINDS: ItemKind[] = ['fish', 'bone', 'banana', 'cheese', 'rocket', 'bubble', 'paw', 'thunder']

/** Character stats on a 1..5 scale; mapped to small spec deltas so every pick is viable. */
export type Stats = { speed: number; accel: number; handling: number; weight: number }

export function specFor(stats: Stats): KartSpec {
  const d = (v: number) => (v - 3) / 2 // -1..1
  return {
    ...BASE_KART,
    maxSpeed: BASE_KART.maxSpeed * (1 + d(stats.speed) * 0.035),
    boostSpeed: BASE_KART.boostSpeed * (1 + d(stats.speed) * 0.025),
    accel: BASE_KART.accel * (1 + d(stats.accel) * 0.14),
    turnRate: BASE_KART.turnRate * (1 + d(stats.handling) * 0.07),
    driftTight: BASE_KART.driftTight * (1 + d(stats.handling) * 0.05),
    grip: BASE_KART.grip * (1 + d(stats.handling) * 0.12),
    mass: 1 + d(stats.weight) * 0.35,
  }
}
