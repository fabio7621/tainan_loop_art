import * as THREE from 'three'
import { toIslandPoint } from './island.js'

/** 在標的與畫面座標之間換算：游標指著哪一棟、標籤該接在畫面的哪裡。 */
export function createLandmarkLocator(camera, island) {
  const raycaster = new THREE.Raycaster()

  function pickLandmark(pointerPosition) {
    raycaster.setFromCamera(pointerPosition, camera)
    const [nearest] = raycaster.intersectObjects(island.hitAreas, false)
    return nearest?.object.userData.landmark ?? null
  }

  function projectAnchor(landmark) {
    const point = toIslandPoint(landmark.angle, landmark.anchor).applyMatrix4(island.group.matrixWorld)
    return projectToScreen(point)
  }

  /** 標的在畫面上的左右範圍。 */
  function measureScreenSpan(landmark) {
    const positions = island.hitAreas
      .filter((area) => area.userData.landmark === landmark)
      .flatMap((area) => listBoundingCorners(area).map((corner) => projectToScreen(area.localToWorld(corner)).x))
    return { left: Math.min(...positions), right: Math.max(...positions) }
  }

  function projectToScreen(worldPoint) {
    const point = worldPoint.project(camera)
    return { x: ((point.x + 1) / 2) * window.innerWidth, y: ((1 - point.y) / 2) * window.innerHeight }
  }

  return { pickLandmark, projectAnchor, measureScreenSpan }
}

function listBoundingCorners({ geometry }) {
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z))))
}
