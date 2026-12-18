import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { createPresence, createFadingMaterial } from './presence.js'

const MODEL_URL = `${import.meta.env.BASE_URL}models/island.glb`
const DRACO_PATH = `${import.meta.env.BASE_URL}draco/`
const CASTING_NODE_PATTERN = /^(Island_Base|Street_House|Museum_Taiwan|Tainan_Fire|Sculpture_|Planter_|Loop_(Posts|Nuki|Roof|Through))/
const FLUSH_DETAIL_PATTERN = /^(Window_|NMTL_Rolled_Seam|NMTL_Ashlar_Joints|NMTL_Timber|Fire_Teak|Fire_SkyReflection|Timber_Endcut|Aged_Brass|Stone_Reveal)/
const CROWN_SHADE = 0.52
const FINE_DETAIL_PATTERN = /^(Loop_Recessed_Pegs|Loop_Footings)$/

/** 載入小島，並把每個標的的網格換成可以各自淡化的材質。 */
export async function loadIsland(landmarks, reportProgress) {
  const gltf = await loadModel(reportProgress)
  const group = new THREE.Group()
  group.add(gltf.scene)

  const surroundings = createPresence()
  const presences = new Map(landmarks.map((landmark) => [landmark.id, createPresence()]))
  assignPresences(gltf.scene, landmarks, presences, surroundings)
  configureShadows(gltf.scene)
  shadeCrowns(gltf.scene)

  const fineDetails = gltf.scene.children.filter((node) => FINE_DETAIL_PATTERN.test(node.name))

  /** 木栓、柱腳螺栓在全島視角小於一個像素，拉近時才需要畫。 */
  function setFineDetailVisible(isVisible) {
    for (const detail of fineDetails) detail.visible = isVisible
  }

  const hitAreas = landmarks.flatMap(createHitAreas)
  group.add(...hitAreas)

  return { group, hitAreas, presences, surroundings, scene: gltf.scene, setFineDetailVisible }
}

function loadModel(reportProgress) {
  const dracoLoader = new DRACOLoader().setDecoderPath(DRACO_PATH)
  const loader = new GLTFLoader().setDRACOLoader(dracoLoader)
  return loader.loadAsync(MODEL_URL, (event) => {
    if (event.total > 0) reportProgress(event.loaded / event.total)
  })
}

function assignPresences(scene, landmarks, presences, surroundings) {
  const materialCache = new Map()
  scene.traverse((object) => {
    if (!object.isMesh) return
    const landmark = findOwnerLandmark(object, landmarks)
    const presence = landmark ? presences.get(landmark.id) : surroundings
    const cacheKey = `${landmark?.id ?? 'surroundings'}/${object.material.uuid}`
    if (!materialCache.has(cacheKey)) {
      materialCache.set(cacheKey, createFadingMaterial(refineMaterial(object.material.clone()), presence))
    }
    object.material = materialCache.get(cacheKey)
  })
}

/** 一個 glTF 節點可能拆成好幾個網格，所以要連同上層名稱一起比對。 */
function findOwnerLandmark(object, landmarks) {
  for (let current = object; current; current = current.parent) {
    const owner = landmarks.find((landmark) => landmark.nodePattern.test(current.name))
    if (owner) return owner
  }
  return null
}

function refineMaterial(material) {
  if (material.name === 'Shadow_Proxy') {
    material.colorWrite = false
    material.depthWrite = false
    material.side = THREE.DoubleSide
    return material
  }
  if (isFoliage(material) || material.name === 'Bark') return createFoliageMaterial(material)
  if (material.map) material.map.anisotropy = 8
  return material
}

/** 植栽佔了大半面數，改用較輕的 Lambert，並補一點透光的亮度。 */
function createFoliageMaterial({ name, color }) {
  const isBark = name === 'Bark'
  return new THREE.MeshLambertMaterial({
    name,
    color: color.clone().multiplyScalar(isBark ? 1.2 : 1.45),
    side: THREE.DoubleSide,
    vertexColors: !isBark,
  })
}

function isFoliage(material) {
  return material.name.startsWith('Canopy_')
}

/** 樹冠底部與內側較暗。先算進頂點顏色，就不必替每片樹葉即時計算陰影。 */
function shadeCrowns(scene) {
  const meshesByPlant = new Map()
  scene.traverse((object) => {
    if (!object.isMesh || !isFoliage(object.material)) return
    const plant = object.parent === scene ? object : object.parent
    meshesByPlant.set(plant, [...(meshesByPlant.get(plant) ?? []), object])
  })
  for (const [plant, meshes] of meshesByPlant) {
    const isTree = plant.name.startsWith('Tree_Instances')
    const bounds = measureGeometryBounds(meshes)
    for (const { geometry } of meshes) {
      geometry.setAttribute('color', createCrownColors(geometry.attributes.position, isTree ? bounds : null))
    }
  }
}

function measureGeometryBounds(meshes) {
  return meshes.reduce((bounds, { geometry }) => {
    geometry.computeBoundingBox()
    return bounds.union(geometry.boundingBox)
  }, new THREE.Box3())
}

function createCrownColors(positions, crownBounds) {
  const colors = new Float32Array(positions.count * 3).fill(1)
  if (crownBounds) {
    const { min, max } = crownBounds
    const crownRadius = Math.max(max.x - min.x, max.z - min.z) / 2
    for (let i = 0; i < positions.count; i++) {
      const height = (positions.getY(i) - min.y) / (max.y - min.y)
      const outerness = Math.min(Math.hypot(positions.getX(i), positions.getZ(i)) / crownRadius, 1)
      const exposure = THREE.MathUtils.smoothstep(height * 0.72 + outerness * 0.28, 0.12, 0.82)
      colors.fill(THREE.MathUtils.lerp(CROWN_SHADE, 1.08, exposure), i * 3, i * 3 + 3)
    }
  }
  return new THREE.BufferAttribute(colors, 3)
}

/** 只有撐起輪廓的構件投影；窗框、飾線這類細節的影子小到看不見。 */
function configureShadows(scene) {
  scene.traverse((object) => {
    if (!object.isMesh) return
    const isProxy = object.material.name === 'Shadow_Proxy'
    const nodeName = object.parent === scene ? object.name : `${object.parent.name} ${object.name}`
    const isCastingNode = nodeName.split(' ').some((name) => CASTING_NODE_PATTERN.test(name))
    object.receiveShadow = !isProxy && !isFoliage(object.material)
    object.castShadow = isProxy || (isCastingNode && !FLUSH_DETAIL_PATTERN.test(object.material.name))
  })
}

/** 樹縫、木架的空隙會讓 hover 閃爍，所以用簡化的實心形狀感應。 */
function createHitAreas(landmark) {
  return landmark.hitAreas.map((area) => {
    const mesh = new THREE.Mesh(createHitGeometry(area))
    mesh.rotation.y = -THREE.MathUtils.degToRad(landmark.angle)
    mesh.visible = false
    mesh.userData.landmark = landmark
    return mesh
  })
}

function createHitGeometry(area) {
  if (area.type === 'cylinder') {
    return new THREE.CylinderGeometry(area.radius, area.radius, area.height, 16).translate(0, area.height / 2, 0)
  }
  if (area.type === 'ring') {
    const { innerRadius, outerRadius, height } = area
    const outline = [
      [innerRadius, 0], [outerRadius, 0], [outerRadius, height], [innerRadius, height * 0.75], [innerRadius, 0],
    ].map(([radius, y]) => new THREE.Vector2(radius, y))
    return new THREE.LatheGeometry(outline, 48)
  }
  const [radialMin, radialMax] = area.radial
  const [tangentialMin, tangentialMax] = area.tangential
  return new THREE.BoxGeometry(radialMax - radialMin, area.height, tangentialMax - tangentialMin).translate(
    (radialMin + radialMax) / 2,
    area.height / 2,
    (tangentialMin + tangentialMax) / 2,
  )
}

/** 把「徑向、切向、高度」換成島的本地座標。 */
export function toIslandPoint(angleDegrees, { radial, tangential = 0, height }) {
  const angle = THREE.MathUtils.degToRad(angleDegrees)
  return new THREE.Vector3(
    radial * Math.cos(angle) - tangential * Math.sin(angle),
    height,
    radial * Math.sin(angle) + tangential * Math.cos(angle),
  )
}
