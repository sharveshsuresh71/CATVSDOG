export type TrackId = 'pet-city' | 'dog-park' | 'cat-kingdom' | 'candy-island' | 'jungle-chaos' | 'volcano-rush'

export type TrackInfo = {
  id: TrackId
  name: string
  description: string
}

/** The six courses exposed to the course selector. */
export const TRACKS: readonly TrackInfo[] = [
  { id: 'pet-city', name: 'Barcelona Street Circuit', description: 'Race the supplied Barcelona city environment on a clean grand prix circuit.' },
  { id: 'dog-park', name: 'Scandinavia Mountain Run', description: 'Race through the supplied mountain environment on a clean winding circuit.' },
  { id: 'cat-kingdom', name: 'Moonview Highway', description: 'Race the supplied moonlit highway environment on a clean night circuit.' },
  { id: 'candy-island', name: 'Mushroom Grotto', description: 'Race through the supplied mushroom grotto environment on a clean forest circuit.' },
  { id: 'jungle-chaos', name: 'NJXZ Alpine Circuit', description: 'Race through the supplied NJXZ environment on a clean mountain circuit.' },
  { id: 'volcano-rush', name: 'Dryptopia Wasteland', description: 'Race through the supplied Dryptopia environment on a clean wasteland circuit.' },
] as const

export type TrackPalette = {
  road: string
  roadAlt: string
  lane: string
  kerbA: string
  kerbB: string
  shoulder: string
  ground: string
  groundAlt: string
  accent: string
  sky: string
  water: string
  wall: string
}

export const TRACK_PALETTES: Record<TrackId, TrackPalette> = {
  'pet-city': { road: '#454b50', roadAlt: '#50565a', lane: '#e5d8ae', kerbA: '#777b7d', kerbB: '#c6c7c3', shoulder: '#777a78', ground: '#65765a', groundAlt: '#7c8268', accent: '#d49a70', sky: '#9eb5c5', water: '#668f99', wall: '#4a5053' },
  'dog-park': { road: '#454b50', roadAlt: '#50565a', lane: '#e5d8ae', kerbA: '#6c805d', kerbB: '#b2b69e', shoulder: '#b2a887', ground: '#58784c', groundAlt: '#70805a', accent: '#c68355', sky: '#99b7c9', water: '#5c9caa', wall: '#536447' },
  'cat-kingdom': { road: '#8882a5', roadAlt: '#aaa0c3', lane: '#fff3d1', kerbA: '#c27bdb', kerbB: '#f4dcff', shoulder: '#d5c7df', ground: '#8e8da9', groundAlt: '#c1b5d0', accent: '#e5a9ff', sky: '#d6d7ff', water: '#77c8ec', wall: '#64577e' },
  'candy-island': { road: '#7b4b3f', roadAlt: '#724338', lane: '#f4d9c8', kerbA: '#ff5f8f', kerbB: '#fff4f7', shoulder: '#ffe9c9', ground: '#78d489', groundAlt: '#a6e071', accent: '#ff7aa8', sky: '#ffcfe3', water: '#86e3ff', wall: '#ff5f8f' },
  'jungle-chaos': { road: '#594b36', roadAlt: '#77603b', lane: '#d5c890', kerbA: '#50a65a', kerbB: '#d1ef85', shoulder: '#927447', ground: '#36794b', groundAlt: '#65a64c', accent: '#ffc34e', sky: '#a9d9a7', water: '#37bfc3', wall: '#365c3d' },
  'volcano-rush': { road: '#38383f', roadAlt: '#51444b', lane: '#ffbf56', kerbA: '#ff522d', kerbB: '#ffd34b', shoulder: '#68434a', ground: '#514047', groundAlt: '#79504a', accent: '#ff572e', sky: '#e89b75', water: '#f06438', wall: '#342e35' },
}

export type TrackLayout = {
  /** [x, z, y] control points for one closed lap. */
  points: [number, number, number][]
  shortcut: { from: [number, number]; via: [number, number, number][]; to: [number, number] }
  /** Anchor points used for the course ramp and scenic boost pads. */
  rampAt: [number, number]
  padsAt: [number, number][]
  itemsAt: [number, number][]
}

/** Control points are deliberately irregular and each route is a distinct closed loop. */
export const TRACK_LAYOUTS: Record<TrackId, TrackLayout> = {
  'pet-city': {
    points: [[-160, 110, 0], [-90, 118, 0], [-18, 118, 0], [54, 118, 0], [118, 95, 0], [144, 50, 0], [144, -22, 0], [125, -82, 0], [82, -112, 0], [15, -112, 0], [-52, -112, 0], [-112, -92, 0], [-145, -48, 0], [-145, 24, 0], [-130, 77, 0]],
    shortcut: { from: [91, 4], via: [[76, -31, 0], [53, -69, 0], [34, -108, 0]], to: [12, -168] }, rampAt: [151, -81], padsAt: [[30, 12], [-63, -123], [-143, -93]], itemsAt: [[91, 4], [-101, -111], [-164, -18]],
  },
  'dog-park': {
    points: [[-140, 70, 0], [-118, 119, 0], [-62, 138, 0], [2, 122, 0], [48, 91, 0], [71, 52, 0], [87, 12, 0], [111, -23, 0], [123, -70, 0], [105, -112, 0], [62, -129, 0], [16, -119, 0], [-15, -88, 0], [-31, -47, 0], [-61, -22, 0], [-87, -48, 0], [-104, -87, 0], [-130, -104, 0], [-157, -77, 0], [-158, -18, 0], [-146, 29, 0]],
    shortcut: { from: [39, -4], via: [[29, -39, 0], [8, -67, 0], [-7, -105, 0]], to: [-45, -83] }, rampAt: [143, -118], padsAt: [[-29, 14], [62, -164], [-153, -134]], itemsAt: [[99, -30], [-84, -96], [-170, -48]],
  },
  'cat-kingdom': {
    points: [[-152, 12, 1], [-119, 65, 2], [-62, 98, 3], [4, 104, 4], [70, 89, 5], [120, 58, 5], [145, 14, 4], [135, -34, 3], [103, -73, 2], [51, -96, 1], [-4, -105, 1], [-57, -91, 2], [-102, -62, 3], [-137, -23, 2]],
    shortcut: { from: [33, -2], via: [[27, -36, 6.4], [12, -68, 7.5], [4, -90, 8]], to: [-31, -66] }, rampAt: [101, -148], padsAt: [[-97, 22], [52, -158], [-137, -137]], itemsAt: [[92, -27], [-72, -73], [-171, -115]],
  },
  'candy-island': {
    points: [[-155, 4, 0], [-108, 42, 0], [-51, 57, 0], [12, 44, 0], [68, 12, 0], [113, -26, 0], [139, -73, 0], [129, -121, 0], [88, -148, 0], [36, -137, 1], [5, -106, 2], [-10, -65, 3], [-44, -45, 4], [-83, -55, 3], [-111, -87, 1], [-150, -91, 0], [-175, -58, 0], [-174, -13, 0]],
    shortcut: { from: [100, -13], via: [[79, -42, 0.4], [50, -65, 0.8], [10, -100, 1.4]], to: [-8, -69] }, rampAt: [-72, -77], padsAt: [[42, 8], [69, -151], [-151, -149]], itemsAt: [[100, -13], [-42, -57], [-170, -61]],
  },
  'jungle-chaos': {
    points: [[-165, 38, 0], [-126, 81, 0], [-76, 93, 0], [-42, 64, 0], [-38, 17, 0], [-75, -8, 0], [-111, -6, 0], [-131, -35, 0], [-113, -75, 0], [-66, -94, 0], [-21, -74, 0], [8, -36, 0], [43, -30, 0], [76, -55, 0], [104, -91, 0], [145, -80, 0], [166, -40, 0], [151, 3, 0], [116, 24, 0], [93, 64, 0], [55, 89, 0], [16, 72, 0], [-2, 38, 0]],
    shortcut: { from: [29, -7], via: [[22, -39, 0], [8, -71, 0], [2, -103, 0]], to: [-20, -74] }, rampAt: [-111, -124], padsAt: [[-34, 12], [55, -164], [-143, -151]], itemsAt: [[87, -33], [-58, -62], [-176, -128]],
  },
  'volcano-rush': {
    points: [[-165, 4, 0], [-131, 50, 0], [-81, 75, 1], [-32, 70, 2], [8, 45, 3], [16, 8, 3], [-7, -23, 2], [-54, -29, 2], [-81, -55, 3], [-68, -91, 4], [-25, -112, 5], [29, -115, 4], [78, -95, 3], [111, -58, 2], [142, -46, 1], [169, -12, 0], [164, 35, 0], [129, 69, 0], [81, 91, 0], [34, 79, 0]],
    shortcut: { from: [28, -6], via: [[20, -39, 1], [5, -72, 2], [6, -103, 2.5]], to: [-18, -75] }, rampAt: [105, -151], padsAt: [[-35, 12], [55, -162], [-145, -154]], itemsAt: [[88, -32], [-54, -65], [-177, -126]],
  },
}

