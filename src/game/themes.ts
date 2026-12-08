import type { Species } from './characters'

/** Each cat and dog has a short theme motif (played at race start) and a motto shown on the intro card. */
export type CharacterTheme = { motto: string; notes: number[]; wave: OscillatorType }

export const CHARACTER_THEMES: Partial<Record<Species, CharacterTheme>> = {
  tiger: { motto: 'Fearless. Fierce. Fast.', notes: [392, 523, 659, 784], wave: 'sawtooth' },
  snowball: { motto: 'Cool under pressure.', notes: [523, 659, 784, 988], wave: 'triangle' },
  shadow: { motto: 'Here, then gone.', notes: [294, 349, 440, 523], wave: 'square' },
  orangecat: { motto: 'Lucky on every lap.', notes: [440, 554, 659, 880], wave: 'triangle' },
  ninjacat: { motto: 'Silent. Sharp. Smoky.', notes: [330, 392, 311, 466], wave: 'square' },
  goldenretriever: { motto: 'Always fetches the win.', notes: [494, 587, 740, 880], wave: 'sine' },
  bulldog: { motto: 'Stubborn as the finish line.', notes: [196, 262, 294, 392], wave: 'sawtooth' },
  husky: { motto: 'Born for the snow trail.', notes: [349, 440, 523, 698], wave: 'triangle' },
  corgi: { motto: 'Short legs, big zoomies.', notes: [587, 659, 880, 1047], wave: 'square' },
  dalmatian: { motto: 'Spotted for speed.', notes: [466, 587, 698, 932], wave: 'sine' },
}
