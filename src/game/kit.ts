import * as THREE from 'three'

/**
 * Kenney model kits (CC0) used for scenery and spectators. Each GLB is normalised once so its
 * largest dimension is 1, centred on x/z with its base on y = 0, and its mesh transforms are baked
 * into the geometry. Placements then only need a per-instance matrix, so every kit is drawn with
 * one InstancedMesh per part.
 */

/** Nature kit props placed around each circuit (`public/models/nature/<name>.glb`). */
export const NATURE_MODELS = [
  'plant_bush', 'plant_bushSmall', 'plant_bushLarge', 'plant_bushDetailed', 'plant_bushLargeTriangle', 'plant_flatTall',
  'grass_leafs', 'grass_leafsLarge', 'hanging_moss',
  'flower_redA', 'flower_redC', 'flower_yellowA', 'flower_yellowB', 'flower_purpleA', 'flower_purpleB', 'flower_purpleC',
  'mushroom_redGroup', 'mushroom_tanGroup', 'stump_round', 'log_large',
  'tree_default', 'tree_oak', 'tree_detailed', 'tree_fat', 'tree_pineRoundA', 'tree_pineRoundB', 'tree_pineTallA',
  'tree_palmDetailedTall', 'tree_palmTall', 'tree_palmBend',
  'rock_largeA', 'rock_largeB', 'rock_largeC', 'rock_largeD', 'rock_tallA', 'rock_tallB', 'rock_tallC', 'rock_tallD',
  'stone_tallA', 'stone_tallB',
] as const

/** Cube Pets animals (`public/models/pets/animal-<name>.glb`). Cat, dog and tiger also drive racers. */
export const PET_MODELS = [
  'bunny', 'cat', 'chick', 'cow', 'dog', 'elephant', 'giraffe', 'hog', 'lion', 'monkey', 'parrot', 'pig', 'tiger',
] as const

/**
 * Stylized Nature MegaKit (CC0, Quaternius) models in `public/models/nature-mega/<name>.gltf`. They
 * load as glTF with their textures, and are registered as `mega-<name>` in the nature kit.
 */
export const MEGA_MODELS = [
  'CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5',
  'Pine_1', 'Pine_2', 'Pine_3', 'Pine_4',
  'TwistedTree_1', 'TwistedTree_2', 'TwistedTree_3', 'TwistedTree_4',
  'DeadTree_1', 'DeadTree_2',
  'Bush_Common', 'Bush_Common_Flowers', 'Fern_1', 'Plant_1_Big', 'Plant_7', 'Plant_7_Big', 'Clover_1',
  'Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wispy_Tall',
  'Flower_3_Group', 'Flower_4_Group', 'Flower_3_Single',
  'Mushroom_Common', 'Mushroom_Laetiporus',
  'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Pebble_Round_1', 'Pebble_Round_2', 'Pebble_Square_1',
] as const

/** Racing kit props lining the circuit (`public/models/racing/<name>.glb`, CC0). */
export const RACING_MODELS = [
  'pylon', 'flagCheckers', 'flagCheckersSmall', 'flagGreen', 'flagRed',
  'lightPostLarge', 'lightPostModern', 'lightPost_exclusive', 'lightRed', 'lightRedDouble',
  'billboard', 'billboardLow', 'billboardLower', 'billboardDouble_exclusive',
  'bannerTowerRed', 'bannerTowerGreen',
  'barrierRed', 'barrierWhite', 'barrierWall',
  'fenceStraight', 'fenceCurved', 'rail', 'railDouble',
  'grandStand', 'grandStandCovered', 'grandStandRound', 'grandStandAwning', 'grandStandCoveredRound',
  'tent', 'tentClosed', 'tentLong', 'tentClosedLong', 'tentRoof', 'tentRoofDouble',
  'pitsGarage', 'pitsGarageClosed', 'pitsGarageCorner', 'pitsOffice', 'pitsOfficeCorner', 'pitsOfficeRoof',
  'overhead', 'overheadLights', 'overheadRound', 'overheadRoundColored',
  'radarEquipment', 'camera_exclusive',
  'sedan', 'sedan-premium', 'raceCarRed', 'raceCarWhite', 'raceCarOrange', 'raceCarGreen',
  'treeLarge', 'treeSmall', 'grass',
] as const

/** Stylized Trees FBX files (`public/models/trees/<name>.fbx`). They are loaded at runtime. */
export const TREE_MODELS = [
  'STOak1', 'STOak2', 'STOak3', 'STPine1', 'STPine2', 'STPine3', 'STWillow1', 'STWillow2', 'STColumnar1', 'STColumnar2', 'STSwiggly1', 'STSwiggly2',
] as const

/** The pack's FBX files point at a texture that is not in the zip, so each species gets its own leaf and trunk map here. */
const TREE_TEXTURES: Record<string, { leaf: string; trunk: string }> = {
  Oak: { leaf: 'STOakLeafTexture1.png', trunk: 'STOakTrunkTexture.png' },
  Pine: { leaf: 'STPineLeafTexture.png', trunk: 'STPineTrunkTexture.png' },
  Willow: { leaf: 'STWillowLeafTexture.png', trunk: 'STWillowTrunkTexture.png' },
  Columnar: { leaf: 'STLeafTexture1.png', trunk: 'STColumnarTrunkTexture.png' },
  Swiggly: { leaf: 'STLeafTexture2.png', trunk: 'STSwigglyTrunkTexture.png' },
}

/** Loads the stylized trees and gives their leaf and trunk materials the species textures. Missing models are skipped. */
export async function loadStylizedTrees(): Promise<Record<string, THREE.Object3D>> {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const loader = new FBXLoader()
  const textureLoader = new THREE.TextureLoader()
  const textures = new Map<string, THREE.Texture>()
  const texture = (file: string) => {
    let tex = textures.get(file)
    if (!tex) {
      tex = textureLoader.load(`/models/trees/Textures/${file}`)
      tex.colorSpace = THREE.SRGBColorSpace
      textures.set(file, tex)
    }
    return tex
  }
  const out: Record<string, THREE.Object3D> = {}
  await Promise.all(TREE_MODELS.map(async name => {
    try {
      const tree = await loader.loadAsync(`/models/trees/${name}.fbx`)
      const species = /ST(Oak|Pine|Willow|Columnar|Swiggly)/.exec(name)?.[1]
      const maps = species ? TREE_TEXTURES[species] : undefined
      if (maps) {
        tree.traverse(object => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          mesh.material = materials.map(source => {
            const leaf = /leaf/i.test(source.name)
            return new THREE.MeshStandardMaterial({
              name: source.name,
              map: texture(leaf ? maps.leaf : maps.trunk),
              roughness: 0.9,
              alphaTest: leaf ? 0.4 : 0,
              side: leaf ? THREE.DoubleSide : THREE.FrontSide,
            })
          })
        })
      }
      out[name] = tree
    } catch (error) {
      console.warn(`Tree "${name}" unavailable; skipped.`, error)
    }
  }))
  return out
}

/** Shared clock for foliage sway. The game loop advances it once per frame. */
export const WIND_TIME = { value: 0 }

const windCache = new WeakMap<THREE.Material, THREE.Material>()

/**
 * Clone a kit material and bend it in the vertex shader. Height is taken from the normalised geometry
 * (base at y = 0, top near y = 1), so trunks stay planted while leaves drift. The phase comes from the
 * instance position, which keeps every tree moving on its own beat without per-instance uniforms.
 */
function windMaterial(source: THREE.Material): THREE.Material {
  const cached = windCache.get(source)
  if (cached) return cached
  const material = source.clone()
  material.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = WIND_TIME
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windSeed = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9;
        #else
          float windSeed = 0.0;
        #endif
        float windHeight = clamp(position.y, 0.0, 1.2);
        float windAmt = windHeight * windHeight * 0.055;
        transformed.x += sin(uWindTime * 1.7 + windSeed) * windAmt;
        transformed.z += cos(uWindTime * 1.25 + windSeed * 1.3) * windAmt * 0.7;`,
      )
  }
  material.customProgramCacheKey = () => 'kit-wind'
  material.needsUpdate = true
  windCache.set(source, material)
  return material
}

export type KitPart = { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }
export type PreparedKit = { parts: KitPart[]; size: { x: number; y: number; z: number } }

type SignVariant = { title: string; subtitle: string; accent: string; accent2: string }
const SIGN_VARIANTS: Record<string, SignVariant> = {
  garage: { title: 'CAT VS DOG', subtitle: 'GRAND PRIX PADDOCK', accent: '#dc2626', accent2: '#f59e0b' },
  billboard: { title: 'APEX CIRCUIT', subtitle: 'WORLD CHAMPIONSHIP', accent: '#e11d48', accent2: '#38bdf8' },
  billboardDouble: { title: 'PAWS & CLAWS', subtitle: 'GRAND PRIX SERIES', accent: '#f59e0b', accent2: '#a855f7' },
  billboardLow: { title: 'TURBO SECTOR', subtitle: 'FIA CIRCUIT SPEC', accent: '#0ea5e9', accent2: '#f97316' },
}
const signTextureCache = new Map<string, THREE.CanvasTexture>()

/**
 * Generates crisp original 2:1 motorsport signage matching the glTF banner UV layout
 * (`flipY = false`) so third-party placeholder sponsor logos from the CC0 racing kit are removed.
 */
function circuitSignTexture(key: keyof typeof SIGN_VARIANTS): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined
  const cached = signTextureCache.get(key)
  if (cached) return cached
  const spec = SIGN_VARIANTS[key] ?? SIGN_VARIANTS.garage
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  // Brushed dark carbon-slate motorsport backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#11161f')
  bg.addColorStop(0.5, '#1b2230')
  bg.addColorStop(1, '#0e131b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Subtle horizontal brushed-metal micro-grain
  ctx.fillStyle = 'rgba(255,255,255,0.025)'
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1)

  // Diagonal racing stripes on left and right margins
  ctx.save()
  ctx.fillStyle = spec.accent
  ctx.beginPath()
  ctx.moveTo(0, 0); ctx.lineTo(132, 0); ctx.lineTo(72, h); ctx.lineTo(0, h)
  ctx.closePath(); ctx.fill()
  ctx.fillStyle = spec.accent2
  ctx.beginPath()
  ctx.moveTo(148, 0); ctx.lineTo(182, 0); ctx.lineTo(122, h); ctx.lineTo(88, h)
  ctx.closePath(); ctx.fill()

  ctx.fillStyle = spec.accent
  ctx.beginPath()
  ctx.moveTo(w, 0); ctx.lineTo(w - 76, 0); ctx.lineTo(w - 136, h); ctx.lineTo(w, h)
  ctx.closePath(); ctx.fill()
  ctx.restore()

  // Top & bottom subtle metallic trim + mini checkered corner strips
  ctx.fillStyle = '#e5e7eb'
  ctx.fillRect(0, 0, w, 18)
  ctx.fillRect(0, h - 18, w, 18)
  ctx.fillStyle = '#111827'
  for (let i = 0; i < 32; i += 2) {
    ctx.fillRect(i * 32, 0, 32, 18)
    ctx.fillRect((i + 1) * 32, h - 18, 32, 18)
  }

  // Fine inset border line
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.lineWidth = 3
  ctx.strokeRect(24, 34, w - 48, h - 68)

  // Crisp centered headline & subtitle
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 4
  ctx.fillStyle = '#f8fafc'
  ctx.font = '900 108px Sora, system-ui, -apple-system, sans-serif'
  ctx.fillText(spec.title, w * 0.52, h * 0.44)

  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  ctx.fillStyle = spec.accent2
  ctx.fillRect(w * 0.52 - 190, h * 0.62, 380, 5)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = '700 36px Figtree, system-ui, -apple-system, sans-serif'
  ctx.fillText(spec.subtitle, w * 0.52, h * 0.74)

  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  signTextureCache.set(key, tex)
  return tex
}

function signKeyForModel(modelName?: string): keyof typeof SIGN_VARIANTS {
  if (!modelName) return 'garage'
  if (/pits/i.test(modelName)) return 'garage'
  if (/double/i.test(modelName)) return 'billboardDouble'
  if (/low/i.test(modelName)) return 'billboardLow'
  return 'billboard'
}

/** Boost texture filtering anisotropy so grazing-angle kit textures stay sharp. */
function sharpenMaps(mat: THREE.MeshStandardMaterial): void {
  for (const map of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap]) {
    if (map) map.anisotropy = Math.max(map.anisotropy || 1, 8)
  }
}

/** Bake a loaded GLB into unit-size, origin-centred parts. Safe to call once per model. */
export function prepareKit(root: THREE.Object3D, modelName?: string): PreparedKit {
  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const centre = bounds.getCenter(new THREE.Vector3())
  const largest = Math.max(size.x, size.y, size.z)
  const s = largest > 0 ? 1 / largest : 1
  // p' = (p - (cx, minY, cz)) * s
  const normalise = new THREE.Matrix4()
    .makeScale(s, s, s)
    .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -bounds.min.y, -centre.z))
  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const isPaddockCar = !!modelName && /^(sedan|raceCar)/i.test(modelName)
  const parts: KitPart[] = []
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const local = new THREE.Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld)
    const geometry = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalise, local))
    const realisticMaterial = (source: THREE.Material): THREE.Material => {
      if (!(source instanceof THREE.MeshStandardMaterial)) return source
      const matName = source.name || ''
      const mapName = source.map?.name || ''
      const label = `${matName} ${mapName} ${mesh.name || ''}`.toLowerCase()

      // Strip third-party "tankco" placeholder branding embedded in the CC0 racing kit GLBs.
      if (/tankco/i.test(label) || /tankco/i.test(modelName ?? '')) {
        const replacement = circuitSignTexture(signKeyForModel(modelName))
        return new THREE.MeshStandardMaterial({
          name: 'circuit-signage',
          color: '#ffffff',
          map: replacement ?? null,
          roughness: 0.34,
          metalness: 0.18,
          envMapIntensity: 1.05,
        })
      }

      // Architectural & vehicle glass → reflective clearcoat glazing
      if (/\b(glass|window|windshield)\b/.test(label)) {
        const glass = new THREE.MeshPhysicalMaterial({
          name: source.name,
          color: source.color ? source.color.clone().lerp(new THREE.Color('#203448'), 0.45) : new THREE.Color('#2c445c'),
          roughness: 0.08,
          metalness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.55,
          transparent: source.transparent,
          opacity: source.transparent ? source.opacity : 1,
        })
        return glass
      }

      // Paddock showcase cars → automotive clearcoat paint
      if (isPaddockCar && !/(tire|tyre|wheel|rubber|dark|black|chrome|metal|light|lamp)/.test(label)) {
        const carMat = new THREE.MeshPhysicalMaterial({
          name: source.name,
          color: source.color ? source.color.clone() : new THREE.Color('#ffffff'),
          map: source.map ?? null,
          normalMap: source.normalMap ?? null,
          roughness: 0.24,
          metalness: 0.32,
          clearcoat: 0.96,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.4,
        })
        sharpenMaps(carMat)
        return carMat
      }

      const material = source.clone()
      material.flatShading = false
      sharpenMaps(material)

      if (/(tire|tyre|rubber)/.test(label)) {
        material.roughness = 0.9
        material.metalness = 0.03
        material.envMapIntensity = 0.6
      } else if (/(metal|iron|steel|chrome|silver|alu|rail|pole|camera|radar|lightpost)/.test(label)) {
        material.metalness = Math.max(material.metalness, 0.72)
        material.roughness = Math.min(Math.max(material.roughness, 0.24), 0.38)
        material.envMapIntensity = 1.3
      } else if (/(leaf|leaves|foliage|grass|bush|fern|moss|flower|clover|petal)/.test(label)) {
        material.roughness = Math.max(material.roughness, 0.8)
        material.metalness = 0
        material.envMapIntensity = 0.62
      } else if (/(concrete|asphalt|road|stone|rock|bark|wood|trunk|brick|wall|dirt|sand)/.test(label)) {
        material.roughness = Math.max(material.roughness, 0.86)
        material.metalness = Math.min(material.metalness, 0.04)
        material.envMapIntensity = 0.68
      } else {
        material.roughness = Math.max(material.roughness, 0.56)
        material.envMapIntensity = Math.max(material.envMapIntensity, 0.9)
      }
      return material
    }
    const material = Array.isArray(mesh.material) ? mesh.material.map(realisticMaterial) : realisticMaterial(mesh.material)
    parts.push({ geometry, material })
  })
  return { parts, size: { x: size.x * s, y: size.y * s, z: size.z * s } }
}

/** One kit drawn `count` times. Call `set` for every instance, then `commit` once. */
export class KitInstances {
  readonly meshes: THREE.InstancedMesh[]
  private colored = false

  constructor(scene: THREE.Scene, kit: PreparedKit, count: number, opts: { castShadow?: boolean; frustumCulled?: boolean; wind?: boolean } = {}) {
    const n = Math.max(1, count)
    this.meshes = kit.parts.map(part => {
      const material = opts.wind
        ? Array.isArray(part.material)
          ? part.material.map(m => windMaterial(m))
          : windMaterial(part.material)
        : part.material
      const mesh = new THREE.InstancedMesh(part.geometry, material, n)
      mesh.count = count
      mesh.castShadow = opts.castShadow ?? false
      mesh.receiveShadow = opts.castShadow ?? false
      mesh.frustumCulled = opts.frustumCulled ?? true
      scene.add(mesh)
      return mesh
    })
  }

  set(index: number, matrix: THREE.Matrix4): void {
    for (const mesh of this.meshes) mesh.setMatrixAt(index, matrix)
  }

  setColor(index: number, color: THREE.Color): void {
    this.colored = true
    for (const mesh of this.meshes) mesh.setColorAt(index, color)
  }

  commit(): void {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true
      if (this.colored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
