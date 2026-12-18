/**
 * 從 Blender 匯出的 GLB 產生網頁專用的精簡模型，原檔不會被改動。
 *   npm run model -- <來源 GLB 的路徑>
 *
 * 1. 樹葉抽稀：只留一部分葉片並攤平葉脈折線，再依比例放大，樹冠疏密大致不變。
 * 2. 移除遠看不見的葉柄、細枝。
 * 3. 把合併成一個網格的街屋拆成獨立物件，才能各自 hover、點擊。
 * 4. 每棵樹加一個低面數的影子替身（Shadow_Proxy），陰影圖只畫它。
 * 5. 把木料、磚石的 2.7 公分倒角收回成直角方盒，網頁的鏡頭距離下看不出差別。
 */
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { compactPrimitive, draco, prune } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'

const TARGET_PATH = fileURLToPath(new URL('../public/models/island.glb', import.meta.url))

const LEAF_KEEP_RATIO = 0.45
const LEAF_SCALE = 1.55
const TWIG_MAX_TRIANGLES = 28
const SHADOW_LEAF_COUNT = 260
const SHADOW_LEAF_SCALE = 2.1
const SHADOW_BRANCH_MINIMUM_TRIANGLES = 33
const STREET_HOUSE_COUNT = 5
const PLANT_NODE_PATTERN = /^(Tree_Instances\.|Underplanting|Planter_Shrubs)/
const BEVEL_REACH_METERS = 0.036
const FLAT_ALIGNMENT = 0.997
/** 倒角方盒的三角形數，對應到它該有幾個大面（整盒、去掉兩端的木料、木料端面）。 */
const FLAT_FACES_BY_TRIANGLE_COUNT = new Map([[108, 6], [72, 4], [18, 1]])

const [sourcePath] = process.argv.slice(2)
if (!sourcePath) {
  console.error('請指定來源模型，例如：npm run model -- ~/Desktop/tainan-blender/the_loop_tainan_v5_web.glb')
  process.exit(1)
}

const io = await createModelIO()
const model = await io.read(sourcePath)
const triangleCountBefore = countSceneTriangles(model)

simplifyPlants(model)
addTreeShadowProxies(model)
splitStreetHouses(model)
squareBeveledBoxes(model)

await model.transform(prune(), draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 }))
await io.write(TARGET_PATH, model)

console.log(`triangles per frame: ${triangleCountBefore} -> ${countSceneTriangles(model)}`)

async function createModelIO() {
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  })
}

function simplifyPlants(document) {
  const plantNodes = document.getRoot().listNodes().filter((node) => PLANT_NODE_PATTERN.test(node.getName()))
  for (const node of plantNodes) {
    for (const primitive of node.getMesh().listPrimitives()) {
      const isBark = primitive.getMaterial().getName() === 'Bark'
      if (isBark) removeTwigs(primitive)
      else thinLeaves(primitive)
      compactPrimitive(primitive)
    }
  }
}

function removeTwigs(primitive) {
  const branches = groupConnectedTriangles(primitive).filter((part) => part.length / 3 > TWIG_MAX_TRIANGLES)
  setTriangleIndices(primitive, branches.flat())
}

function thinLeaves(primitive) {
  const leaves = groupConnectedTriangles(primitive)
  const keptLeaves = leaves.filter((_, leafIndex) => pseudoRandom(leafIndex) < LEAF_KEEP_RATIO)
  if (keptLeaves.length === 0) return
  keptLeaves.forEach((leaf) => scaleAroundCentroid(primitive.getAttribute('POSITION'), leaf, LEAF_SCALE))
  setTriangleIndices(primitive, keptLeaves.flatMap((leaf) => flattenLeaf(primitive, leaf)))
}

/** 葉片是沿葉脈對折的兩個四邊形；改成只連外側四點的單一四邊形，面數減半。 */
function flattenLeaf(primitive, leaf) {
  const positions = primitive.getAttribute('POSITION')
  const [firstHalf, secondHalf] = [leaf.slice(0, 6), leaf.slice(6, 12)]
  if (leaf.length !== 12) return leaf
  const toKey = (vertex) => positions.getElement(vertex, []).map((value) => Math.round(value * 1000)).join()
  const pickOuterVertices = (half, otherHalf) => {
    const otherKeys = new Set(otherHalf.map(toKey))
    return [...new Set(half)].filter((vertex) => !otherKeys.has(toKey(vertex)))
  }
  const firstEdge = pickOuterVertices(firstHalf, secondHalf)
  const secondEdge = pickOuterVertices(secondHalf, firstHalf)
  if (firstEdge.length !== 2 || secondEdge.length !== 2) return leaf

  const point = (vertex) => positions.getElement(vertex, [])
  const distance = (a, b) => Math.hypot(...subtract(point(a), point(b)))
  const [a, b] = firstEdge
  const [c, d] = distance(b, secondEdge[0]) < distance(b, secondEdge[1]) ? secondEdge : secondEdge.toReversed()
  const faceNormal = cross(subtract(point(b), point(a)), subtract(point(c), point(a)))
  const isFacingOut = dot(faceNormal, primitive.getAttribute('NORMAL').getElement(a, [])) > 0
  return isFacingOut ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
}

/** 影子只需要樹冠輪廓與主枝，所以取少量放大的葉片加上粗枝，合成一個網格。 */
function addTreeShadowProxies(document) {
  const material = document.createMaterial('Shadow_Proxy')
  const trees = document.getRoot().listNodes().filter((node) => node.getName().startsWith('Tree_Instances.'))
  for (const tree of trees) {
    const primitives = tree.getMesh().listPrimitives()
    const isBark = (primitive) => primitive.getMaterial().getName() === 'Bark'
    const leaves = primitives.filter((primitive) => !isBark(primitive)).flatMap(collectPartPoints)
    const branches = primitives
      .filter(isBark)
      .flatMap(collectPartPoints)
      .filter((points) => points.length / 3 >= SHADOW_BRANCH_MINIMUM_TRIANGLES)
    const leafStep = Math.max(1, leaves.length / SHADOW_LEAF_COUNT)
    const sampledLeaves = Array.from({ length: Math.min(SHADOW_LEAF_COUNT, leaves.length) }, (_, i) =>
      scalePoints(leaves[Math.floor(i * leafStep)], SHADOW_LEAF_SCALE),
    )
    tree.getMesh().addPrimitive(createPointPrimitive(document, [...sampledLeaves, ...branches].flat(), material))
  }
}

function collectPartPoints(primitive) {
  const positions = primitive.getAttribute('POSITION')
  const parts = groupConnectedTriangles(primitive)
  return parts.map((part) => part.map((vertex) => positions.getElement(vertex, [])))
}

function scalePoints(points, scale) {
  const centroid = [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length)
  return points.map((point) => point.map((value, axis) => centroid[axis] + (value - centroid[axis]) * scale))
}

function createPointPrimitive(document, points, material) {
  const buffer = document.getRoot().listBuffers()[0]
  const positions = document.createAccessor().setType('VEC3').setArray(new Float32Array(points.flat())).setBuffer(buffer)
  const indices = document.createAccessor().setType('SCALAR').setArray(Uint32Array.from(points, (_, i) => i)).setBuffer(buffer)
  return document.createPrimitive().setAttribute('POSITION', positions).setIndices(indices).setMaterial(material)
}

/** 依「共用頂點位置」把三角形分群，每群是一段相連的索引。 */
function groupConnectedTriangles(primitive) {
  const weldedIds = weldByPosition(primitive.getAttribute('POSITION'))
  const indices = primitive.getIndices().getArray()
  const parents = Array.from({ length: weldedIds.length }, (_, id) => id)

  const findRoot = (id) => {
    let root = id
    while (parents[root] !== root) root = parents[root] = parents[parents[root]]
    return root
  }

  for (let i = 0; i < indices.length; i += 3) {
    const root = findRoot(weldedIds[indices[i]])
    parents[findRoot(weldedIds[indices[i + 1]])] = root
    parents[findRoot(weldedIds[indices[i + 2]])] = root
  }

  const groups = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    const root = findRoot(weldedIds[indices[i]])
    if (!groups.has(root)) groups.set(root, [])
    groups.get(root).push(indices[i], indices[i + 1], indices[i + 2])
  }
  return [...groups.values()]
}

function weldByPosition(positions) {
  const idByKey = new Map()
  const point = []
  return Array.from({ length: positions.getCount() }, (_, vertexIndex) => {
    const key = positions.getElement(vertexIndex, point).map((value) => Math.round(value * 1000)).join()
    if (!idByKey.has(key)) idByKey.set(key, idByKey.size)
    return idByKey.get(key)
  })
}

function scaleAroundCentroid(positions, vertexIndices, scale) {
  const vertices = [...new Set(vertexIndices)]
  const points = vertices.map((vertexIndex) => positions.getElement(vertexIndex, []))
  const centroid = [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length)
  vertices.forEach((vertexIndex, i) => {
    const scaled = points[i].map((value, axis) => centroid[axis] + (value - centroid[axis]) * scale)
    positions.setElement(vertexIndex, scaled)
  })
}

function squareBeveledBoxes(document) {
  const solidNodes = document.getRoot().listNodes().filter((node) => node.getMesh() && !PLANT_NODE_PATTERN.test(node.getName()))
  for (const node of solidNodes) {
    const primitives = node.getMesh().listPrimitives()
    const countBefore = countTriangles(primitives)
    for (const primitive of primitives) {
      const parts = groupConnectedTriangles(primitive).map((part) => squareBox(primitive, part) ?? part)
      setTriangleIndices(primitive, parts.flat())
      compactPrimitive(primitive)
    }
    const countAfter = countTriangles(primitives)
    if (countAfter < countBefore) console.log(`${node.getName().padEnd(28)} ${countBefore} -> ${countAfter}`)
  }
}

/** 若這個零件是倒角方盒，就把大面推到外緣並回傳只剩大面的索引；否則回傳 null。 */
function squareBox(primitive, part) {
  const expectedFaceCount = FLAT_FACES_BY_TRIANGLE_COUNT.get(part.length / 3)
  if (!expectedFaceCount) return null

  const positions = primitive.getAttribute('POSITION')
  const triangles = measureTriangles(positions, part)
  const axes = findBoxAxes(triangles)
  if (!axes) return null

  const vertices = [...new Set(part)]
  const localPoints = new Map(
    vertices.map((vertex) => [vertex, axes.map((axis) => dot(axis, positions.getElement(vertex, [])))]),
  )
  const bounds = axes.map((_, i) => {
    const values = [...localPoints.values()].map((point) => point[i])
    return [Math.min(...values), Math.max(...values)]
  })
  const isBox = [...localPoints.values()].every((point) =>
    point.every((value, i) => Math.min(value - bounds[i][0], bounds[i][1] - value) <= BEVEL_REACH_METERS),
  )
  if (!isBox) return null

  const flatTriangles = triangles.filter(({ normal }) => axes.some((axis) => Math.abs(dot(axis, normal)) > FLAT_ALIGNMENT))
  const faceDirections = new Set(flatTriangles.map(({ normal }) => axes.map((axis) => Math.round(dot(axis, normal))).join()))
  if (faceDirections.size !== expectedFaceCount) return null

  for (const { normal, vertexIndices } of flatTriangles) {
    for (const vertex of vertexIndices) {
      const snapped = localPoints.get(vertex).map((value, i) => {
        const [minimum, maximum] = bounds[i]
        return value - minimum < maximum - value ? minimum : maximum
      })
      positions.setElement(vertex, [0, 1, 2].map((k) => axes.reduce((sum, axis, i) => sum + axis[k] * snapped[i], 0)))
      primitive.getAttribute('NORMAL').setElement(vertex, normal)
    }
  }
  return flatTriangles.flatMap(({ vertexIndices }) => vertexIndices)
}

function measureTriangles(positions, part) {
  return Array.from({ length: part.length / 3 }, (_, i) => {
    const vertexIndices = part.slice(i * 3, i * 3 + 3)
    const [a, b, c] = vertexIndices.map((vertex) => positions.getElement(vertex, []))
    const edgeNormal = cross(subtract(b, a), subtract(c, a))
    const doubleArea = Math.hypot(...edgeNormal)
    return { vertexIndices, area: doubleArea / 2, normal: edgeNormal.map((value) => value / (doubleArea || 1)) }
  })
}

/** 木料端面只有一個大面，第二軸改從最大的倒角斜面推得。 */
function findBoxAxes(triangles) {
  const byArea = triangles.toSorted((a, b) => b.area - a.area)
  const first = byArea[0].normal
  const perpendicular = byArea.find(({ normal }) => Math.abs(dot(normal, first)) < 0.08)
  const slanted = byArea.find(({ normal }) => Math.abs(dot(normal, first)) < 0.99)
  const guide = (perpendicular ?? slanted)?.normal
  if (!guide) return null
  const alongFirst = dot(guide, first)
  const rejected = guide.map((value, i) => value - first[i] * alongFirst)
  const length = Math.hypot(...rejected)
  const second = rejected.map((value) => value / length)
  return [first, second, cross(first, second)]
}

function subtract(a, b) {
  return a.map((value, i) => value - b[i])
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function splitStreetHouses(document) {
  const root = document.getRoot()
  const source = root.listNodes().find((node) => node.getName() === 'Context_Buildings')
  const parts = source.getMesh().listPrimitives().flatMap((primitive) =>
    groupConnectedTriangles(primitive).map((triangles) => ({
      primitive,
      triangles,
      angle: measureAngle(primitive.getAttribute('POSITION'), triangles),
    })),
  )
  const houses = clusterByAngle(parts, STREET_HOUSE_COUNT)

  houses.forEach((houseParts, houseIndex) => {
    const mesh = document.createMesh(`Street_House_${houseIndex + 1}`)
    for (const primitive of new Set(houseParts.map((part) => part.primitive))) {
      const triangles = houseParts.filter((part) => part.primitive === primitive).flatMap((part) => part.triangles)
      mesh.addPrimitive(copyPrimitive(primitive, triangles))
    }
    root.listScenes()[0].addChild(document.createNode(`Street_House_${houseIndex + 1}`).setMesh(mesh))
  })
  source.dispose()
}

function measureAngle(positions, vertexIndices) {
  let sumX = 0
  let sumZ = 0
  const point = []
  for (const vertexIndex of vertexIndices) {
    positions.getElement(vertexIndex, point)
    sumX += point[0]
    sumZ += point[2]
  }
  return Math.atan2(sumZ, sumX)
}

/** 街屋之間隔著道路，所以沿圓周最大的幾個空隙就是分界。 */
function clusterByAngle(parts, clusterCount) {
  const sorted = parts.toSorted((a, b) => a.angle - b.angle)
  const gaps = sorted.map((part, i) => {
    const next = sorted[(i + 1) % sorted.length]
    const wrap = i === sorted.length - 1 ? Math.PI * 2 : 0
    return { afterIndex: i, size: next.angle + wrap - part.angle }
  })
  const cuts = gaps
    .toSorted((a, b) => b.size - a.size)
    .slice(0, clusterCount)
    .map((gap) => gap.afterIndex + 1)
    .toSorted((a, b) => a - b)
  return cuts.map((start, i) => {
    const isLastCut = i === cuts.length - 1
    return isLastCut ? [...sorted.slice(start), ...sorted.slice(0, cuts[0])] : sorted.slice(start, cuts[i + 1])
  })
}

function copyPrimitive(source, triangles) {
  const copy = source.clone()
  for (const semantic of source.listSemantics()) {
    copy.setAttribute(semantic, source.getAttribute(semantic).clone())
  }
  copy.setIndices(source.getIndices().clone())
  setTriangleIndices(copy, triangles)
  compactPrimitive(copy)
  return copy
}

function setTriangleIndices(primitive, triangles) {
  primitive.getIndices().setArray(new Uint32Array(triangles))
}

/** 固定亂數，重跑腳本會得到同一棵樹。 */
function pseudoRandom(seed) {
  const wave = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453
  return wave - Math.floor(wave)
}

function countSceneTriangles(document) {
  return document.getRoot().listNodes().reduce((total, node) => {
    const mesh = node.getMesh()
    if (!mesh) return total
    const instancing = node.getExtension('EXT_mesh_gpu_instancing')
    const instanceCount = instancing ? instancing.listAttributes()[0].getCount() : 1
    return total + countTriangles(mesh.listPrimitives()) * instanceCount
  }, 0)
}

function countTriangles(primitives) {
  return primitives.reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0)
}
