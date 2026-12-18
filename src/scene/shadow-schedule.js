import * as THREE from 'three'

const VERTICAL_AXIS = new THREE.Vector3(0, 1, 0)
const REFRESH_SECONDS = 1 / 12

/**
 * 陰影圖是最貴的一步，所以每秒只重畫 12 次。
 * 中間的畫格把舊陰影圖跟著島一起轉，影子會貼在島上，不會抖動。
 */
export function createShadowSchedule(renderer, sun) {
  const capturedMatrix = new THREE.Matrix4()
  const turnBack = new THREE.Matrix4()
  let capturedSpin = 0
  let secondsSinceCapture = Infinity
  renderer.shadowMap.autoUpdate = false

  function prepareFrame(islandSpin, deltaSeconds, isSceneStill) {
    secondsSinceCapture += deltaSeconds
    const hasTurned = islandSpin !== capturedSpin
    const isDue = secondsSinceCapture >= REFRESH_SECONDS && (hasTurned || !isSceneStill)
    if (isDue) {
      renderer.shadowMap.needsUpdate = true
      capturedSpin = islandSpin
      secondsSinceCapture = 0
      return
    }
    turnBack.makeRotationAxis(VERTICAL_AXIS, capturedSpin - islandSpin)
    sun.shadow.matrix.multiplyMatrices(capturedMatrix, turnBack)
  }

  /** 重畫後 three.js 會算好新的陰影矩陣，留著給後面幾格換算。 */
  function rememberCapture() {
    if (secondsSinceCapture === 0) capturedMatrix.copy(sun.shadow.matrix)
  }

  return { prepareFrame, rememberCapture }
}
