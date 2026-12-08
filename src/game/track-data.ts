export type TrackId = 'pet-city' | 'dog-park' | 'cat-kingdom' | 'candy-island' | 'jungle-chaos' | 'volcano-rush'

export type TrackInfo = {
  id: TrackId
  name: string
  description: string
}

/** The six courses exposed to the course selector. */
export const TRACKS: readonly TrackInfo[] = [
  { id: 'pet-city', name: 'Barcelona Street Circuit', description: 'Sweep through downtown avenues, grandstands, and long chicanes on a wide city grand prix circuit.' },
  { id: 'dog-park', name: 'Scandinavia Mountain Run', description: 'Carve along alpine peaks and evergreen valleys on a fast, flowing mountain circuit.' },
  { id: 'cat-kingdom', name: 'Moonview Highway', description: 'Climb moonlit overpasses and sweeping skyline curves on an elevated night circuit.' },
  { id: 'candy-island', name: 'Mushroom Grotto', description: 'Twist past candy peaks, frosted arches, and marshmallow hollows on a colorful forest circuit.' },
  { id: 'jungle-chaos', name: 'NJXZ Alpine Circuit', description: 'Link tight jungle hairpins and fast ridge S-bends on an adventurous mountain circuit.' },
  { id: 'volcano-rush', name: 'Dryptopia Wasteland', description: 'Charge around ember ridges, obsidian canyons, and volcanic straights on an intense wasteland circuit.' },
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
  'pet-city': { road: '#454b50', roadAlt: '#50565a', lane: '#e5d8ae', kerbA: '#cc3b3b', kerbB: '#e6e8ea', shoulder: '#777a78', ground: '#5c7051', groundAlt: '#707b60', accent: '#e08248', sky: '#8cb3d1', water: '#4e8396', wall: '#4a5053' },
  'dog-park': { road: '#454b50', roadAlt: '#50565a', lane: '#e5d8ae', kerbA: '#6c805d', kerbB: '#b2b69e', shoulder: '#9c9273', ground: '#4f6e44', groundAlt: '#687852', accent: '#c68355', sky: '#8eb2ca', water: '#4b8d9c', wall: '#536447' },
  'cat-kingdom': { road: '#303642', roadAlt: '#3e4554', lane: '#ffd966', kerbA: '#4d607d', kerbB: '#d8e0eb', shoulder: '#4b5263', ground: '#2a3731', groundAlt: '#3b4a42', accent: '#5fd4ff', sky: '#1a2847', water: '#1b4965', wall: '#3b4457' },
  'candy-island': { road: '#59483a', roadAlt: '#6b5544', lane: '#e8d9bc', kerbA: '#b85a3a', kerbB: '#efe3d1', shoulder: '#7a654f', ground: '#38683e', groundAlt: '#4f7f48', accent: '#e88a3e', sky: '#94cbd4', water: '#3f95a6', wall: '#524438' },
  'jungle-chaos': { road: '#524533', roadAlt: '#6b5739', lane: '#d5c890', kerbA: '#478f4f', kerbB: '#c8e079', shoulder: '#806742', ground: '#2f6b41', groundAlt: '#538e46', accent: '#f5b83d', sky: '#95cb9c', water: '#2da8ad', wall: '#325438' },
  'volcano-rush': { road: '#35343b', roadAlt: '#4b4046', lane: '#ffbf56', kerbA: '#e84828', kerbB: '#ffc947', shoulder: '#5c3c42', ground: '#47383e', groundAlt: '#6b4742', accent: '#ff572e', sky: '#cc7b59', water: '#eb5a2d', wall: '#2e2930' },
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

/** Six unmistakably distinct track silhouettes, elevations, and non-intersecting shortcuts. */
export const TRACK_LAYOUTS: Record<TrackId, TrackLayout> = {
  // 1. Barcelona Street Circuit: Crisp F1 street grid with 90-degree avenues, north chicane bay, and long pit straight.
  'pet-city': {
    points: [
      [-160, 110, 0], [-88, 116, 0], [-14, 116, 0], [56, 116, 0],
      [122, 108, 0], [148, 66, 0], [148, 2, 0], [144, -68, 0],
      [112, -108, 0], [52, -110, 0], [18, -76, 0], [-22, -76, 0],
      [-58, -110, 0], [-122, -106, 0], [-152, -60, 0], [-150, 18, 0], [-142, 74, 0],
    ],
    shortcut: { from: [148, 2], via: [[108, -28, 0], [70, -48, 0], [42, -56, 0]], to: [18, -76] },
    rampAt: [-58, -110],
    padsAt: [[56, 116], [144, -68], [-150, 18]],
    itemsAt: [[-14, 116], [112, -108], [-152, -60]],
  },
  // 2. Scandinavia Mountain Run: Sweeping alpine ridge climb + valley pass curving through mountains.
  'dog-park': {
    points: [
      [-140, 70, 0], [-118, 119, 2], [-62, 138, 6], [2, 122, 10],
      [48, 91, 13], [71, 52, 14], [87, 12, 11], [111, -23, 8],
      [123, -70, 5], [105, -112, 2], [62, -129, 0], [16, -119, 1],
      [-15, -88, 3], [-31, -47, 5], [-61, -22, 6], [-87, -48, 4],
      [-104, -87, 2], [-130, -104, 1], [-157, -77, 0], [-158, -18, 0], [-146, 29, 0],
    ],
    shortcut: { from: [71, 52], via: [[46, 8, 9], [34, -36, 5], [28, -76, 2.5]], to: [16, -119] },
    rampAt: [-62, 138],
    padsAt: [[2, 122], [105, -112], [-158, -18]],
    itemsAt: [[48, 91], [62, -129], [-130, -104]],
  },
  // 3. Moonview Highway: Sweeping twin-lobe peanut/kidney highway climbing high onto an elevated bridge overpass!
  'cat-kingdom': {
    points: [
      [-155, 16, 1], [-142, 76, 3], [-92, 114, 7], [-24, 120, 12],
      [42, 102, 16], [98, 72, 17], [148, 34, 14], [166, -24, 9],
      [140, -82, 5], [82, -108, 2], [22, -92, 1], [-18, -56, 2],
      [-58, -54, 4], [-104, -86, 3], [-148, -68, 1], [-164, -26, 1],
    ],
    shortcut: { from: [148, 34], via: [[102, 6, 10], [64, -28, 6], [42, -62, 3]], to: [22, -92] },
    rampAt: [42, 102],
    padsAt: [[-92, 114], [140, -82], [-104, -86]],
    itemsAt: [[98, 72], [82, -108], [-148, -68]],
  },
  // 4. Mushroom Grotto: Distinct 3-lobe trefoil cavern loop winding between mossy chambers and sunken hollow.
  'candy-island': {
    points: [
      [-150, 28, 0], [-124, 86, 2], [-66, 118, 4], [-10, 96, 5],
      [14, 52, 3], [58, 34, 1], [108, 62, 2], [154, 34, 4],
      [162, -26, 6], [122, -74, 4], [62, -72, 2], [28, -98, 0],
      [-12, -138, 1], [-74, -142, 3], [-116, -108, 5], [-102, -58, 3],
      [-124, -22, 1],
    ],
    shortcut: { from: [154, 34], via: [[112, -2, 3], [84, -36, 2.5]], to: [62, -72] },
    rampAt: [-66, 118],
    padsAt: [[108, 62], [122, -74], [-116, -108]],
    itemsAt: [[-10, 96], [28, -98], [-124, -22]],
  },
  // 5. NJXZ Mountain Circuit: Technical alpine serpentine switchbacks climbing into a sweeping gorge arc.
  'jungle-chaos': {
    points: [
      [-165, 38, 0], [-126, 81, 2], [-76, 93, 5], [-42, 64, 7],
      [-38, 17, 9], [-75, -8, 10], [-111, -6, 11], [-131, -35, 12],
      [-113, -75, 10], [-66, -94, 8], [-21, -74, 6], [8, -36, 5],
      [43, -30, 4], [76, -55, 3], [104, -91, 2], [145, -80, 1],
      [166, -40, 0], [151, 3, 1], [116, 24, 2], [93, 64, 4],
      [55, 89, 5], [4, 126, 3], [-62, 138, 2], [-132, 130, 1],
      [-186, 94, 0], [-196, 36, 0],
    ],
    shortcut: { from: [-113, -75], via: [[-66, -52, 7.5], [-28, -38, 6]], to: [8, -36] },
    rampAt: [-66, -94],
    padsAt: [[-126, 81], [104, -91], [55, 89]],
    itemsAt: [[-75, -8], [151, 3], [-62, 138]],
  },
  // 6. Dryptopia Wasteland: Dramatic volcanic caldera rim spiral & obsidian hairpin wrapping central crater.
  'volcano-rush': {
    points: [
      [-168, 12, 0], [-146, 68, 3], [-92, 102, 6], [-32, 92, 9],
      [12, 56, 12], [56, 56, 14], [96, 92, 15], [148, 84, 12],
      [174, 38, 8], [166, -24, 4], [126, -74, 2], [68, -108, 2],
      [8, -124, 4], [-56, -118, 6], [-104, -92, 7], [-88, -52, 6],
      [-116, -24, 5], [-156, -42, 2], [-178, -18, 0],
    ],
    shortcut: { from: [174, 38], via: [[124, 4, 6], [96, -38, 4]], to: [68, -108] },
    rampAt: [8, -124],
    padsAt: [[-92, 102], [166, -24], [-104, -92]],
    itemsAt: [[56, 56], [126, -74], [-156, -42]],
  },
}

