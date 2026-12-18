import * as THREE from 'three'
import { createPresence, createFadingMaterial } from './presence.js'

const WORD = 'TAINAN'
const LETTER_HEIGHT = 2.8
const LETTER_DEPTH = 0.22
const LETTER_GAP = 1.65
const WORD_GAP_MINIMUM = 11
const FLOATING_HEIGHT = -0.9
const LEAN_BACK = THREE.MathUtils.degToRad(78)

/** 字形以字高為 1 描述。T、A、I、N 都只有直線筆畫。 */
const GLYPHS = {
  T: {
    width: 0.74,
    outline: [[0, 1], [0.74, 1], [0.74, 0.865], [0.4425, 0.865], [0.4425, 0], [0.2975, 0], [0.2975, 0.865], [0, 0.865]],
  },
  A: {
    width: 0.9,
    outline: [[0, 0], [0.37, 1], [0.53, 1], [0.9, 0], [0.745, 0], [0.665, 0.225], [0.235, 0.225], [0.155, 0]],
    hole: [[0.283, 0.36], [0.617, 0.36], [0.45, 0.83]],
  },
  I: { width: 0.145, outline: [[0, 0], [0, 1], [0.145, 1], [0.145, 0]] },
  N: {
    width: 0.8,
    outline: [[0, 0], [0, 1], [0.155, 1], [0.655, 0.25], [0.655, 1], [0.8, 1], [0.8, 0], [0.645, 0], [0.145, 0.75], [0.145, 0]],
  },
}

/** 小字 TAINAN 重複排滿一圈，沿著海岸線繞行。 */
export function createRimText(coastline, color) {
  const presence = createPresence()
  const material = createFadingMaterial(new THREE.MeshStandardMaterial({ color, roughness: 0.8 }), presence)
  const perimeter = coastline.getLength()
  const placements = layoutWords(perimeter)
  const group = new THREE.Group()
  const letterMeshes = Object.entries(GLYPHS).map(([character, glyph]) => {
    const stations = placements.filter((placement) => placement.character === character).map(({ station }) => station)
    const mesh = new THREE.InstancedMesh(createGlyphGeometry(glyph), material, stations.length)
    mesh.frustumCulled = false
    group.add(mesh)
    return { mesh, stations }
  })

  let travelled = 0
  advance(0)

  /** 沿岸前進 distance 公尺；負值讓靠近觀者的那側由右往左走，字才會從 T 開始讀到。 */
  function advance(distance) {
    travelled = THREE.MathUtils.euclideanModulo(travelled + distance, perimeter)
    for (const { mesh, stations } of letterMeshes) {
      stations.forEach((station, index) => {
        const progress = THREE.MathUtils.euclideanModulo(station + travelled, perimeter) / perimeter
        mesh.setMatrixAt(index, createRimMatrix(coastline, progress))
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  return { group, presence, advance }
}

function layoutWords(perimeter) {
  const widths = [...WORD].map((character) => GLYPHS[character].width * LETTER_HEIGHT)
  const wordWidth = widths.reduce((sum, width) => sum + width, 0) + LETTER_GAP * (WORD.length - 1)
  const wordCount = Math.floor(perimeter / (wordWidth + WORD_GAP_MINIMUM))
  return Array.from({ length: wordCount }, (_, wordIndex) => {
    let cursor = (wordIndex / wordCount) * perimeter
    return [...WORD].map((character, letterIndex) => {
      const station = cursor + widths[letterIndex] / 2
      cursor += widths[letterIndex] + LETTER_GAP
      return { character, station }
    })
  }).flat()
}

/** 字幾乎平躺，字頂朝島心，繞到兩側時仍讀得出來。 */
function createRimMatrix(coastline, progress) {
  const position = coastline.getPointAt(progress)
  const tangent = coastline.getTangentAt(progress)
  const outward = new THREE.Vector3(-tangent.z, 0, tangent.x)
  const facing = Math.atan2(outward.x, outward.z)
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-LEAN_BACK, facing, 0, 'YXZ'))
  return new THREE.Matrix4().compose(position.setY(FLOATING_HEIGHT), rotation, new THREE.Vector3(1, 1, 1))
}

function createGlyphGeometry({ width, outline, hole }) {
  const toPoint = ([x, y]) => new THREE.Vector2((x - width / 2) * LETTER_HEIGHT, y * LETTER_HEIGHT)
  const shape = new THREE.Shape(outline.map(toPoint))
  if (hole) shape.holes.push(new THREE.Path(hole.map(toPoint)))
  return new THREE.ExtrudeGeometry(shape, { depth: LETTER_DEPTH, bevelEnabled: false }).translate(0, 0, -LETTER_DEPTH / 2)
}
