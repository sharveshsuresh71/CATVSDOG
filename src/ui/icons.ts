import type { ItemKind } from '../game/config'

/** Original item icons (inline SVG, 64×64). Thick ink outlines match the UI style. */
const INK = '#2b1633'

export const ITEM_ICONS: Record<ItemKind, string> = {
  fish: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 32c11-17 34-18 44-2l8-9v22l-8-9C42 50 19 49 8 32z" fill="#ff9b52" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M25 20l7 12-7 12M37 19l-5 13 5 13" fill="none" stroke="#ffd367" stroke-width="4"/><circle cx="19" cy="29" r="3.5" fill="#fff"/><circle cx="20" cy="29" r="1.8" fill="${INK}"/></svg>`,
  bone: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 17a9 9 0 1 0-8 14l27 27a9 9 0 1 0 14-8l-27-27a9 9 0 0 0-6-6z" fill="#fff2d2" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M18 24l22 22" stroke="#d8c39d" stroke-width="3" stroke-linecap="round"/></svg>`,
  banana: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M11 42c15 11 34 4 42-18 2 22-13 36-31 31-8-2-13-6-16-13z" fill="#ffd83f" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M48 18l5 4M11 40l-3 5" stroke="#77472b" stroke-width="6" stroke-linecap="round"/><path d="M19 44c11 5 23-1 28-12" fill="none" stroke="#fff2a0" stroke-width="4" stroke-linecap="round"/></svg>`,
  cheese: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 43L39 12l18 31-49 9z" fill="#ffd84d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M8 43l49 0M39 12l18 31" fill="none" stroke="#ef9b2f" stroke-width="3"/><circle cx="34" cy="36" r="4" fill="#e99b2e"/><circle cx="47" cy="43" r="3" fill="#e99b2e"/><circle cx="40" cy="25" r="3" fill="#e99b2e"/></svg>`,
  rocket: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M37 8c11 4 17 15 17 26L37 50 16 29C19 18 27 11 37 8z" fill="#ff596e" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="38" cy="27" r="6" fill="#9fe8ff" stroke="${INK}" stroke-width="3"/><path d="M16 29L7 34l-1 12 15-5M37 50l-5 9-12 1 5-15" fill="#ffc44d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M26 46l-5 10M33 51l-2 8" stroke="#ff9b3d" stroke-width="4" stroke-linecap="round"/></svg>`,
  bubble: `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="bubble-g" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#f5ffff"/><stop offset=".56" stop-color="#8fe8ff"/><stop offset="1" stop-color="#bd9cff"/></radialGradient></defs><circle cx="32" cy="33" r="25" fill="url(#bubble-g)" stroke="${INK}" stroke-width="4"/><path d="M18 27a15 15 0 0 1 12-11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="45" cy="45" r="3.5" fill="#fff" opacity=".9"/><circle cx="24" cy="44" r="2" fill="#fff" opacity=".7"/></svg>`,
  paw: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 37c-5 3-7 10-3 14 4 4 10 0 17 0s13 4 17 0c4-4 2-11-3-14-5-4-9-8-14-8s-9 4-14 8z" fill="#ff83af" stroke="${INK}" stroke-width="4"/><ellipse cx="15" cy="23" rx="6" ry="8" fill="#ff83af" stroke="${INK}" stroke-width="3" transform="rotate(-28 15 23)"/><ellipse cx="29" cy="17" rx="6" ry="8" fill="#ff83af" stroke="${INK}" stroke-width="3"/><ellipse cx="43" cy="20" rx="6" ry="8" fill="#ff83af" stroke="${INK}" stroke-width="3" transform="rotate(22 43 20)"/><ellipse cx="53" cy="30" rx="5" ry="7" fill="#ff83af" stroke="${INK}" stroke-width="3" transform="rotate(35 53 30)"/></svg>`,
  thunder: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M36 5L12 36h17l-3 23 27-35H36z" fill="#ffe45c" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M37 15L24 33h12l-2 12 10-15H33z" fill="#fff7bd"/></svg>`,
}

/** Small glyph for a key or button prompt. */
export function keyCap(label: string, wide = false): string {
  return `<kbd class="cap${wide ? ' wide' : ''}">${label}</kbd>`
}

export const PAD_GLYPH: Record<string, string> = {
  A: '<kbd class="cap pad pad-a">A</kbd>',
  B: '<kbd class="cap pad pad-b">B</kbd>',
  X: '<kbd class="cap pad pad-x">X</kbd>',
  Y: '<kbd class="cap pad pad-y">Y</kbd>',
  RT: '<kbd class="cap pad wide">RT</kbd>',
  LT: '<kbd class="cap pad wide">LT</kbd>',
  RB: '<kbd class="cap pad wide">RB</kbd>',
  LS: '<kbd class="cap pad wide">L-stick</kbd>',
  START: '<kbd class="cap pad wide">☰</kbd>',
}

export const ICON = {
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v3a5 5 0 0 1-10 0z" /><path d="M7 5H4v1a3 3 0 0 0 3 3M17 5h3v1a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="10.5" y="11" width="3" height="5"/><rect x="7" y="16" width="10" height="3" rx="1"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="2" height="18" rx="1"/><path d="M6 4h13l-3 4 3 4H6z"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 4.6-1.8.4a7 7 0 0 1-.7 1.7l1 1.6-1.9 1.9-1.6-1a7 7 0 0 1-1.7.7l-.4 1.8h-2.6l-.4-1.8a7 7 0 0 1-1.7-.7l-1.6 1-1.9-1.9 1-1.6a7 7 0 0 1-.7-1.7l-1.8-.4v-2.6l1.8-.4a7 7 0 0 1 .7-1.7l-1-1.6 1.9-1.9 1.6 1a7 7 0 0 1 1.7-.7l.4-1.8h2.6l.4 1.8a7 7 0 0 1 1.7.7l1.6-1 1.9 1.9-1 1.6a7 7 0 0 1 .7 1.7l1.8.4z"/></svg>`,
}
