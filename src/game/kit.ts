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
  'pylon', 'flagCheckers', 'flagCheckersSmall', 'flagGreen', 'flagRed', 'flagTankco',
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
export type PreparedKit = { parts: KitPart[] }

/** Bake a loaded GLB into unit-size, origin-centred parts. Safe to call once per model. */
export function prepareKit(root: THREE.Object3D): PreparedKit {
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
  const parts: KitPart[] = []
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const local = new THREE.Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld)
    const geometry = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalise, local))
    const realisticMaterial = (source: THREE.Material): THREE.Material => {
      if (!(source instanceof THREE.MeshStandardMaterial)) return source
      const material = source.clone()
      material.flatShading = false
      material.roughness = Math.max(material.roughness, 0.58)
      material.envMapIntensity = Math.max(material.envMapIntensity, 0.8)
      return material
    }
    const material = Array.isArray(mesh.material) ? mesh.material.map(realisticMaterial) : realisticMaterial(mesh.material)
    parts.push({ geometry, material })
  })
  return { parts }
}

/** One kit drawn `count` times. Call `set` for every instance, then `commit` once. */
export class KitInstances {
  readonly meshes: THREE.InstancedMesh[]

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

  commit(): void {
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true
  }
}
