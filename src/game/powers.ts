import type { KartSpec } from '../engine/kart'
import type { Species } from './characters'
import type { ItemKind } from './config'

/**
 * Each cat and dog has one active power on its own cooldown (press Q, gamepad B or the POWER button).
 * Effects are built from the same primitives the item system already uses, so they stay consistent
 * with the rest of the race: boosts, shields, cheese guard, drift cancel and one item effect.
 */
export type PowerEffect = {
  /** [seconds, power multiplier] applied through the kart's boost system. */
  boost?: [number, number]
  /** Seconds of bubble shield. */
  shield?: number
  /** Seconds of cheese guard. */
  cheese?: number
  cancelDrift?: boolean
  /** Fires an item effect from the racer's position without using a held item. */
  fire?: ItemKind
}

export type PowerVfx = 'burst' | 'frost' | 'smoke' | 'gold' | 'sparkle' | 'slam' | 'sled' | 'zoom' | 'bounce'

export type PowerDef = {
  name: string
  blurb: string
  cooldown: number
  color: string
  /** Visual signature played when the power fires. */
  vfx: PowerVfx
  effect: PowerEffect
}

export const POWERS: Partial<Record<Species, PowerDef>> = {
  tiger: { name: 'Pounce', blurb: 'Leap forward with a big boost and a paw swipe.', cooldown: 15, color: '#f59b3d', vfx: 'burst', effect: { boost: [1.8, 1.5], fire: 'paw' } },
  snowball: { name: 'Snow Veil', blurb: 'A frosty shield while you keep your speed.', cooldown: 14, color: '#8bd7f5', vfx: 'frost', effect: { shield: 5, boost: [1.2, 1.2] } },
  shadow: { name: 'Shadow Step', blurb: 'Vanish behind a shield and drop a fish trap.', cooldown: 16, color: '#756fe0', vfx: 'smoke', effect: { shield: 3.5, fire: 'fish' } },
  orangecat: { name: 'Lucky Roll', blurb: 'Golden cheese guard and a quick rocket boost.', cooldown: 15, color: '#ffad48', vfx: 'gold', effect: { cheese: 6, boost: [1.5, 1.35] } },
  ninjacat: { name: 'Smoke Bomb', blurb: 'Shield up and leave a banana behind.', cooldown: 13, color: '#e84d68', vfx: 'smoke', effect: { shield: 4, fire: 'banana' } },
  goldenretriever: { name: 'Fetch Dash', blurb: 'Dash forward and throw a bone at the racer ahead.', cooldown: 14, color: '#edbd62', vfx: 'sparkle', effect: { boost: [1.4, 1.3], fire: 'bone' } },
  bulldog: { name: 'Bulldozer', blurb: 'Plow through with a short shield and a paw slap.', cooldown: 17, color: '#c99175', vfx: 'slam', effect: { shield: 2, boost: [1.2, 1.25], fire: 'paw' } },
  husky: { name: 'Sled Burst', blurb: 'A long, straight slide-boost that cancels your drift.', cooldown: 15, color: '#75badb', vfx: 'sled', effect: { boost: [2.2, 1.45], cancelDrift: true } },
  corgi: { name: 'Zoomies', blurb: 'Short, fast bursts of speed with a little shield.', cooldown: 12, color: '#ed9e51', vfx: 'zoom', effect: { boost: [2.5, 1.25], shield: 1.5 } },
  dalmatian: { name: 'Spot Trail', blurb: 'Drop a banana trail and keep rolling.', cooldown: 14, color: '#e85d61', vfx: 'bounce', effect: { fire: 'banana', boost: [1, 1.2] } },
}

export function powerFor(id: Species): PowerDef | undefined {
  return POWERS[id]
}

/** Kart perks: one handling trait per vehicle class, applied on top of the racer's stats. */
export const KART_PERKS: Record<string, { name: string; blurb: string }> = {
  speed: { name: 'Turbo Frame', blurb: 'Higher top speed and stronger boost.' },
  monster: { name: 'Monster Tread', blurb: 'Extra grip on every surface.' },
  rocket: { name: 'Rocket Start', blurb: 'Quicker acceleration off the line.' },
  sports: { name: 'Drift Pro', blurb: 'Tighter drift arcs and sharper steering.' },
  legendary: { name: 'Crown Tuning', blurb: 'Balanced steering with a little extra grip.' },
  master: { name: 'Apex Control', blurb: 'Precision steering with a stronger launch.' },
}

/** Returns a copy of the spec with the kart class perk applied. Unknown kart ids are left unchanged. */
export function applyKartPerk(spec: KartSpec, kartId?: string): KartSpec {
  switch (kartId) {
    case 'speed': return { ...spec, maxSpeed: spec.maxSpeed * 1.04, boostSpeed: spec.boostSpeed * 1.05 }
    case 'monster': return { ...spec, grip: spec.grip * 1.15, driftGrip: spec.driftGrip * 1.1 }
    case 'rocket': return { ...spec, accel: spec.accel * 1.1, boostSpeed: spec.boostSpeed * 1.03 }
    case 'sports': return { ...spec, driftTight: spec.driftTight * 1.1, turnRate: spec.turnRate * 1.05 }
    case 'legendary': return { ...spec, turnRate: spec.turnRate * 1.06, grip: spec.grip * 1.05 }
    case 'master': return { ...spec, accel: spec.accel * 1.05, turnRate: spec.turnRate * 1.04, grip: spec.grip * 1.04 }
    default: return spec
  }
}

/** Passive animal trait: one stat edge per cat or dog, applied on top of its kart perk. */
export const ANIMAL_TRAITS: Partial<Record<Species, { name: string; blurb: string; apply: (s: KartSpec) => KartSpec }>> = {
  tiger: { name: 'Pounce Reflex', blurb: '+10% acceleration', apply: s => ({ ...s, accel: s.accel * 1.1 }) },
  snowball: { name: 'Ice Foot', blurb: '+10% grip', apply: s => ({ ...s, grip: s.grip * 1.1 }) },
  shadow: { name: 'Shadow Boost', blurb: '+6% boost speed', apply: s => ({ ...s, boostSpeed: s.boostSpeed * 1.06 }) },
  orangecat: { name: 'Nimble Paws', blurb: '+6% steering', apply: s => ({ ...s, turnRate: s.turnRate * 1.06 }) },
  ninjacat: { name: 'Ninja Drift', blurb: 'Tighter drift arcs', apply: s => ({ ...s, driftTight: s.driftTight * 1.1 }) },
  goldenretriever: { name: 'Fetch Speed', blurb: '+3% top speed', apply: s => ({ ...s, maxSpeed: s.maxSpeed * 1.03 }) },
  bulldog: { name: 'Bulldog Grip', blurb: '+12% grip', apply: s => ({ ...s, grip: s.grip * 1.12 }) },
  husky: { name: 'Sled Grip', blurb: '+15% drift grip', apply: s => ({ ...s, driftGrip: s.driftGrip * 1.15 }) },
  corgi: { name: 'Zoomies Start', blurb: '+6% acceleration', apply: s => ({ ...s, accel: s.accel * 1.06 }) },
  dalmatian: { name: 'Spot Shine', blurb: '+5% boost speed', apply: s => ({ ...s, boostSpeed: s.boostSpeed * 1.05 }) },
}

export function applyAnimalTrait(spec: KartSpec, id: Species): KartSpec {
  const trait = ANIMAL_TRAITS[id]
  return trait ? trait.apply(spec) : spec
}
