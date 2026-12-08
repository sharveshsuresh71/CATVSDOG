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
  'pet-city': { road: '#2b3038', roadAlt: '#363c46', lane: '#e8e2d0', kerbA: '#c42b2b', kerbB: '#e9ecef', shoulder: '#555b62', ground: '#4a5d3f', groundAlt: '#5f6c4f', accent: '#e07a38', sky: '#7ea8cc', water: '#2f687e', wall: '#3c434b' },
  'dog-park': { road: '#2e333b', roadAlt: '#3a404a', lane: '#e4dec9', kerbA: '#4e6949', kerbB: '#dde0d6', shoulder: '#6c6656', ground: '#3e5736', groundAlt: '#576645', accent: '#c97c46', sky: '#80a8c4', water: '#2b6d80', wall: '#465242' },
  'cat-kingdom': { road: '#1f2430', roadAlt: '#2a3142', lane: '#f7cf60', kerbA: '#3b5070', kerbB: '#d6deea', shoulder: '#343b4a', ground: '#212d28', groundAlt: '#303e37', accent: '#52cff8', sky: '#14203b', water: '#153a54', wall: '#2e3647' },
  'candy-island': { road: '#3d342c', roadAlt: '#4a4036', lane: '#e8dcc4', kerbA: '#b24b30', kerbB: '#ece2d2', shoulder: '#615241', ground: '#325a36', groundAlt: '#486e42', accent: '#e08036', sky: '#86bfca', water: '#2c7d8f', wall: '#473c32' },
  'jungle-chaos': { road: '#363027', roadAlt: '#443c31', lane: '#d8cca0', kerbA: '#3b7b43', kerbB: '#d2de96', shoulder: '#5e4f38', ground: '#275835', groundAlt: '#44743c', accent: '#ebb038', sky: '#88be96', water: '#1e8890', wall: '#2b4730' },
  'volcano-rush': { road: '#24232a', roadAlt: '#322e35', lane: '#f5b44c', kerbA: '#d63e22', kerbB: '#f2c144', shoulder: '#473136', ground: '#3b2e32', groundAlt: '#593c38', accent: '#f25028', sky: '#ba6d4d', water: '#e04f22', wall: '#28242a' },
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

