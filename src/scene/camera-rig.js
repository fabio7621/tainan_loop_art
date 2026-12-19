import * as THREE from 'three'
import { toIslandPoint } from './island.js'
import { GROUND_RADIUS } from './stage.js'

const OVERVIEW_ELEVATION = 33
/** 島的幾何中心。文學館讓島往北凸出，對準這裡，轉到任何角度才都在畫面中央。 */
const OVERVIEW_TARGET = { x: 2, y: 2.5, z: -13 }
const PORTRAIT_HALF_WIDTH = 77
/** 接近正方形的視窗上下空間少，島縮小並上移，讓出下方的文字。 */
const SQUARISH_MINIMUM_ASPECT = 0.75
const SQUARISH_HALF_HEIGHT = 108
const SQUARISH_OVERVIEW_LIFT = 0.1
const LANDSCAPE_HALF_HEIGHT = 65
/** 透視會讓靠近觀者的一側顯得較大，整體往上移一點才會看起來置中。 */
const OVERVIEW_LIFT = 0.05
const PORTRAIT_OVERVIEW_LIFT = -0.04
const FOCUS_REFERENCE_ASPECT = 1.1
const COLUMN_WIDTH_SHARE = 0.4
const COLUMN_HEIGHT_SHARE = 0.58
const PORTRAIT_DISTANCE_SCALE = 1.55
/** 橫式收尾時島往右讓，左下角放結語。 */
const FINALE_SIDE_SHIFT = -0.13
/** 直式收尾回到木環特寫。RING 是木環在畫面上的半寬與半高（公尺），含一點留白。 */
const FINALE_TARGET = { x: 0, y: 2.2, z: 0 }
/** 俯角要夠高，島轉動時前景的消防塔和屋頂才不會擋到木環。 */
const FINALE_ELEVATION = 41
const FINALE_RING_HALF_WIDTH = 20
const FINALE_RING_HALF_HEIGHT = 14.5
/** 結語上方的空間裡，木環最多占多少高度、中心放在多低的位置。 */
const FINALE_RING_HEIGHT_SHARE = 0.7
const FINALE_RING_CENTER = 0.53

/** 不管對準島上哪一點，整片地面都在這個距離內。 */
const SCENE_REACH = GROUND_RADIUS * 2
const NEAREST_VIEW = 8

const VERTICAL_AXIS = new THREE.Vector3(0, 1, 0)

/**
 * 鏡頭固定在正前方，靠「轉島＋推近」來取景，像把轉盤上的模型轉到面前。
 * 一個 pose 描述完整的取景：島的轉角、俯角、距離、畫面位移，以及對準的點（島的本地座標）。
 * pose.focus 為 0 是全島遠景，1 是停在某一站；pose.closing 為 1 是直式收尾的木環特寫。
 */
export function createCameraRig(camera, island, rimRadius) {
  const viewport = { width: 1, height: 1, finaleTextTop: 1 }

  /** finaleTextTop 是結語上緣在畫面上的高度比例，0 是頂端。 */
  function resize(width, height, finaleTextTop) {
    viewport.width = width
    viewport.height = height
    viewport.finaleTextTop = finaleTextTop
    camera.aspect = width / height
  }

  function createOverviewPose(spin) {
    return {
      spin,
      elevation: OVERVIEW_ELEVATION,
      distance: fitOverviewDistance(),
      shiftX: 0,
      shiftY: pickOverviewLift(isPortraitLayout(viewport)),
      ...OVERVIEW_TARGET,
      focus: 0,
      closing: 0,
    }
  }

  function createFinalePose(spin) {
    const overview = createOverviewPose(spin)
    if (!isPortraitLayout(viewport)) return { ...overview, shiftX: FINALE_SIDE_SHIFT }
    return {
      ...overview,
      elevation: FINALE_ELEVATION,
      distance: fitFinaleDistance(),
      shiftY: 0.5 - viewport.finaleTextTop * FINALE_RING_CENTER,
      ...FINALE_TARGET,
      closing: 1,
    }
  }

  function createStationPose({ angle, view }) {
    const isPortrait = isPortraitLayout(viewport)
    const usableAspect = isPortrait
      ? viewport.width / (viewport.height * (1 - COLUMN_HEIGHT_SHARE))
      : (viewport.width * (1 - COLUMN_WIDTH_SHARE)) / viewport.height
    const { x, y, z } = toIslandPoint(angle, view.target)
    return {
      spin: THREE.MathUtils.degToRad(angle + 90 + view.yaw),
      elevation: view.elevation,
      distance: view.distance * Math.max(1, FOCUS_REFERENCE_ASPECT / usableAspect) * (isPortrait ? PORTRAIT_DISTANCE_SCALE : 1),
      shiftX: isPortrait ? 0 : COLUMN_WIDTH_SHARE / 2,
      shiftY: isPortrait ? COLUMN_HEIGHT_SHARE / 2 : 0,
      x,
      y,
      z,
      focus: 1,
      closing: 0,
    }
  }

  function pickOverviewLift(isPortrait) {
    if (!isPortrait) return OVERVIEW_LIFT
    return isSquarish(viewport) ? SQUARISH_OVERVIEW_LIFT : PORTRAIT_OVERVIEW_LIFT
  }

  /** 橫式畫面要看得到整圈字；直式畫面以島為主，轉到兩側的字可以出畫面。 */
  function fitOverviewDistance() {
    const { tanVertical, tanHorizontal } = measureViewSlopes()
    if (!isPortraitLayout(viewport)) return Math.max(rimRadius / tanHorizontal, LANDSCAPE_HALF_HEIGHT / tanVertical)
    const halfHeight = isSquarish(viewport) ? SQUARISH_HALF_HEIGHT : LANDSCAPE_HALF_HEIGHT
    return Math.max(PORTRAIT_HALF_WIDTH / tanHorizontal, halfHeight / tanVertical)
  }

  /** 木環盡量撐滿寬度；結語上方空間不夠高時才退遠一點。 */
  function fitFinaleDistance() {
    const { tanVertical, tanHorizontal } = measureViewSlopes()
    const usableHeight = viewport.finaleTextTop * FINALE_RING_HEIGHT_SHARE
    return Math.max(FINALE_RING_HALF_WIDTH / tanHorizontal, FINALE_RING_HALF_HEIGHT / (tanVertical * usableHeight))
  }

  function measureViewSlopes() {
    const tanVertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    return { tanVertical, tanHorizontal: tanVertical * (viewport.width / viewport.height) }
  }

  function applyPose(pose) {
    island.rotation.y = pose.spin
    const target = new THREE.Vector3(pose.x, pose.y, pose.z).applyAxisAngle(VERTICAL_AXIS, pose.spin)
    const elevation = THREE.MathUtils.degToRad(pose.elevation)
    camera.position.set(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(pose.distance).add(target)
    camera.lookAt(target)
    // 窄螢幕的鏡頭退得很遠，可視範圍要跟著移動：太近會切到地面後緣，範圍太長則深度不準，環境遮蔽會出現橫紋
    camera.near = Math.max(NEAREST_VIEW, pose.distance - SCENE_REACH)
    camera.far = pose.distance + SCENE_REACH
    const { width, height } = viewport
    camera.setViewOffset(width, height, pose.shiftX * width, pose.shiftY * height, width, height)
    camera.updateMatrixWorld()
    island.updateMatrixWorld(true)
  }

  return {
    resize,
    createOverviewPose,
    createStationPose,
    createFinalePose,
    applyPose,
    isPortrait: () => isPortraitLayout(viewport),
  }
}

export function blendPoses(from, to, amount) {
  return Object.fromEntries(Object.keys(from).map((key) => [key, THREE.MathUtils.lerp(from[key], to[key], amount)]))
}

export function getShortestTurn(fromAngle, toAngle) {
  return Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle))
}

function isPortraitLayout({ width, height }) {
  return width <= 760 || width <= height
}

function isSquarish({ width, height }) {
  return width / height >= SQUARISH_MINIMUM_ASPECT
}
