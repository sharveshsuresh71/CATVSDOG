export type TrackId = 'pet-city' | 'dog-park' | 'cat-kingdom' | 'candy-island' | 'jungle-chaos' | 'volcano-rush'

export type TrackInfo = {
  id: TrackId
  name: string
  description: string
}

/** The six courses exposed to the course selector. */
export const TRACKS: readonly TrackInfo[] = [
  { id: 'pet-city', name: 'Pet City', description: 'Colorful downtown streets, neon signs, and a quick alley shortcut.' },
  { id: 'dog-park', name: 'Dog Park', description: 'Sunny lawns, playground hurdles, and a winding park path.' },
  { id: 'cat-kingdom', name: 'Cat Kingdom', description: 'A high-flying rooftop route beneath the kingdom’s giant fish.' },
  { id: 'candy-island', name: 'Candy Island', description: 'Chocolate roads, candy shores, and a fluffy shortcut through Sugarloop Valley.' },
  { id: 'jungle-chaos', name: 'Jungle Chaos', description: 'A muddy rainforest run past a roaring waterfall and fallen logs.' },
  { id: 'volcano-rush', name: 'Volcano Rush', description: 'A fiery circuit of black-rock roads, lava flows, and big ramps.' },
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
  'pet-city': { road: '#555c70', roadAlt: '#737b91', lane: '#ffe36e', kerbA: '#ff4f9a', kerbB: '#f5f7ff', shoulder: '#8f9cb8', ground: '#8496b4', groundAlt: '#b4c2d4', accent: '#ff4f9a', sky: '#bddfff', water: '#55c9e9', wall: '#39445f' },
  'dog-park': { road: '#72634c', roadAlt: '#89775a', lane: '#fff1b0', kerbA: '#68c94f', kerbB: '#efffbd', shoulder: '#cbb785', ground: '#73bd58', groundAlt: '#9cdb6d', accent: '#f28b42', sky: '#b9eaff', water: '#69d5ee', wall: '#5a8b42' },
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
    points: [[-42, 0, 0], [22, 0, 0], [68, -8, 0], [92, 2, 0.2], [120, -4, 0.4], [145, -26, 0.6], [158, -60, 0.8], [154, -100, 0.8], [132, -132, 0.6], [105, -148, 0.5], [88, -116, 0.6], [50, -132, 0.4], [20, -112, 0.2], [12, -80, 0], [-18, -56, 0], [-52, -54, 0], [-76, -78, 0.3], [-86, -116, 0.6], [-112, -144, 0.4], [-148, -130, 0.2], [-157, -92, 0], [-132, -48, 0], [-100, -8, 0]],
    shortcut: { from: [68, -8], via: [[67, -36, 0], [57, -73, 0], [48, -104, 0.2]], to: [50, -132] }, rampAt: [88, -116], padsAt: [[22, 0], [-18, -56], [-132, -48]], itemsAt: [[22, 0], [-52, -54], [-148, -130]],
  },
  'dog-park': {
    points: [[-40, 0, 0], [25, -2, 0], [70, -15, 0], [101, -48, 0.2], [98, -91, 0.4], [75, -124, 0.5], [38, -132, 0.5], [7, -110, 0.3], [-10, -80, 0.1], [-42, -59, 0], [-70, -75, 0.2], [-86, -113, 0.4], [-105, -149, 0.3], [-139, -148, 0], [-157, -115, 0], [-143, -69, 0], [-110, -25, 0], [-76, 8, 0]],
    shortcut: { from: [70, -15], via: [[67, -43, 0], [60, -78, 0], [52, -108, 0.2]], to: [38, -132] }, rampAt: [-86, -113], padsAt: [[25, -2], [-42, -59], [-143, -69]], itemsAt: [[25, -2], [-70, -75], [-139, -148]],
  },
  'cat-kingdom': {
    points: [[-43, 4, 3], [19, 2, 4], [63, -9, 6], [94, -39, 9], [103, -79, 12], [81, -112, 13], [49, -124, 10], [18, -103, 7], [8, -73, 5], [-19, -50, 4], [-49, -49, 4], [-73, -72, 6], [-82, -108, 9], [-106, -137, 7], [-140, -133, 4], [-154, -97, 3], [-133, -53, 3], [-99, -13, 3]],
    shortcut: { from: [63, -9], via: [[61, -37, 6.4], [54, -69, 7.5], [48, -98, 8]], to: [49, -124] }, rampAt: [81, -112], padsAt: [[19, 2], [-19, -50], [-133, -53]], itemsAt: [[19, 2], [-49, -49], [-140, -133]],
  },
  'candy-island': {
    points: [[-40, 0, 0], [30, 0, 0], [75, -10, 0], [98, -45, 0.5], [95, -90, 1], [70, -118, 1], [35, -120, 1], [12, -100, 1.5], [10, -70, 2.0], [-10, -48, 2.5], [-40, -45, 3], [-62, -65, 5], [-72, -100, 7.5], [-80, -140, 4], [-100, -165, 1.5], [-135, -165, 1], [-155, -135, 1], [-150, -90, 0.5], [-128, -45, 0], [-100, -8, 0]],
    shortcut: { from: [84, -22], via: [[74, -50, 0.4], [69, -82, 0.8]], to: [55, -110] }, rampAt: [-72, -100], padsAt: [[10, -78], [-150, -96]], itemsAt: [[12, 0], [-30, -44], [-152, -118]],
  },
  'jungle-chaos': {
    points: [[-44, 0, 0], [18, -4, 0], [59, -17, 0], [91, -46, 0.2], [94, -83, 0.1], [72, -115, 0], [39, -128, 0], [11, -105, 0.1], [3, -75, 0], [-24, -55, 0], [-52, -60, 0], [-78, -84, 0.1], [-92, -119, 0], [-116, -147, 0], [-148, -138, 0], [-157, -102, 0], [-135, -59, 0], [-101, -16, 0]],
    shortcut: { from: [59, -17], via: [[56, -42, 0], [47, -75, 0], [43, -103, 0]], to: [39, -128] }, rampAt: [-92, -119], padsAt: [[18, -4], [-24, -55], [-135, -59]], itemsAt: [[18, -4], [-52, -60], [-148, -138]],
  },
  'volcano-rush': {
    points: [[-42, 0, 0], [22, -2, 0], [65, -11, 1], [96, -41, 2], [101, -78, 4], [79, -111, 5], [47, -126, 3], [18, -105, 1], [7, -75, 0], [-20, -52, 0], [-49, -52, 1], [-74, -75, 3], [-88, -110, 6], [-112, -144, 4], [-145, -142, 2], [-158, -105, 1], [-137, -62, 0], [-103, -18, 0]],
    shortcut: { from: [65, -11], via: [[61, -40, 1], [55, -75, 2], [49, -105, 2.5]], to: [47, -126] }, rampAt: [79, -111], padsAt: [[22, -2], [-20, -52], [-137, -62]], itemsAt: [[22, -2], [-49, -52], [-145, -142]],
  },
}
