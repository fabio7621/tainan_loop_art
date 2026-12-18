import * as THREE from 'three'

const ANGLE_BINS = 360
const SMOOTHING_PASSES = 14

/**
 * 量出島底座的外緣，回傳一條往外推 offset 公尺的封閉路徑。
 * 路徑以弧長取點，字在凹凸的岸邊也能等速前進。
 */
export function traceCoastline(islandScene, offset) {
  const radii = smoothRadii(fillEmptyBins(measureOuterRadii(islandScene)))
  const points = radii.map((radius, index) => {
    const angle = (index / ANGLE_BINS) * Math.PI * 2
    return new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(radius + offset)
  })
  const curve = new THREE.CatmullRomCurve3(points, true)
  curve.arcLengthDivisions = ANGLE_BINS * 4
  return curve
}

function measureOuterRadii(islandScene) {
  const radii = new Array(ANGLE_BINS).fill(0)
  const point = new THREE.Vector3()
  islandScene.getObjectByName('Island_Base').traverse((object) => {
    if (!object.isMesh) return
    const positions = object.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i)
      const angle = (Math.atan2(point.x, point.z) + Math.PI * 2) % (Math.PI * 2)
      const bin = Math.floor((angle / (Math.PI * 2)) * ANGLE_BINS) % ANGLE_BINS
      radii[bin] = Math.max(radii[bin], Math.hypot(point.x, point.z))
    }
  })
  return radii
}

function fillEmptyBins(radii) {
  return radii.map((radius, index) => {
    if (radius > 0) return radius
    const previous = findNearestRadius(radii, index, -1)
    const next = findNearestRadius(radii, index, 1)
    const span = previous.distance + next.distance
    return (previous.radius * next.distance + next.radius * previous.distance) / span
  })
}

function findNearestRadius(radii, startIndex, step) {
  for (let distance = 1; distance < radii.length; distance++) {
    const radius = radii[(startIndex + step * distance + radii.length * distance) % radii.length]
    if (radius > 0) return { radius, distance }
  }
  throw new Error('島底座沒有頂點，無法計算海岸線')
}

function smoothRadii(radii) {
  let smoothed = radii
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    const current = smoothed
    smoothed = current.map((radius, index) => {
      const previous = current[(index - 1 + current.length) % current.length]
      const next = current[(index + 1) % current.length]
      return (previous + radius * 2 + next) / 4
    })
  }
  return smoothed
}
