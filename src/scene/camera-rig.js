import * as THREE from 'three'
import { toIslandPoint } from './island.js'

const OVERVIEW_ELEVATION = 33
/** 島的幾何中心。文學館讓島往北凸出，對準這裡，轉到任何角度才都在畫面中央。 */
const OVERVIEW_TARGET = { x: 2, y: 2.5, z: -13 }
const PORTRAIT_HALF_WIDTH = 77
/** 接近正方形的視窗上下空間少，島縮小並上移，讓出下方的文字。 */
const SQUARISH_MINIMUM_ASPECT = 0.75
const SQUARISH_HALF_HEIGHT = 108
const SQUARISH_OVERVIEW_LIFT = 0.1
const PORTRAIT_FINALE_LIFT = 0.06
const LANDSCAPE_HALF_HEIGHT = 65
/** 透視會讓靠近觀者的一側顯得較大，整體往上移一點才會看起來置中。 */
const OVERVIEW_LIFT = 0.05
const PORTRAIT_OVERVIEW_LIFT = -0.04
const FOCUS_REFERENCE_ASPECT = 1.1
const COLUMN_WIDTH_SHARE = 0.4
const COLUMN_HEIGHT_SHARE = 0.58
const PORTRAIT_DISTANCE_SCALE = 1.55

const VERTICAL_AXIS = new THREE.Vector3(0, 1, 0)

/**
 * 鏡頭固定在正前方，靠「轉島＋推近」來取景，像把轉盤上的模型轉到面前。
 * 一個 pose 描述完整的取景：島的轉角、俯角、距離、畫面位移，以及對準的點（島的本地座標）。
 * pose.focus 為 0 是全島遠景，1 是停在某一站。
 */
export function createCameraRig(camera, island, rimRadius) {
  const viewport = { width: 1, height: 1 }

  function resize(width, height) {
    viewport.width = width
    viewport.height = height
    camera.aspect = width / height
  }

  function createOverviewPose(spin, sideShift = 0) {
    const isPortrait = isPortraitLayout(viewport)
    const finaleLift = isPortrait && sideShift !== 0 ? PORTRAIT_FINALE_LIFT : 0
    return {
      spin,
      elevation: OVERVIEW_ELEVATION,
      distance: fitOverviewDistance(),
      shiftX: isPortrait ? 0 : sideShift,
      shiftY: pickOverviewLift(isPortrait) + finaleLift,
      ...OVERVIEW_TARGET,
      focus: 0,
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
    }
  }

  function pickOverviewLift(isPortrait) {
    if (!isPortrait) return OVERVIEW_LIFT
    return isSquarish(viewport) ? SQUARISH_OVERVIEW_LIFT : PORTRAIT_OVERVIEW_LIFT
  }

  /** 橫式畫面要看得到整圈字；直式畫面以島為主，轉到兩側的字可以出畫面。 */
  function fitOverviewDistance() {
    const tanVertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const tanHorizontal = tanVertical * (viewport.width / viewport.height)
    if (!isPortraitLayout(viewport)) return Math.max(rimRadius / tanHorizontal, LANDSCAPE_HALF_HEIGHT / tanVertical)
    const halfHeight = isSquarish(viewport) ? SQUARISH_HALF_HEIGHT : LANDSCAPE_HALF_HEIGHT
    return Math.max(PORTRAIT_HALF_WIDTH / tanHorizontal, halfHeight / tanVertical)
  }

  function applyPose(pose) {
    island.rotation.y = pose.spin
    const target = new THREE.Vector3(pose.x, pose.y, pose.z).applyAxisAngle(VERTICAL_AXIS, pose.spin)
    const elevation = THREE.MathUtils.degToRad(pose.elevation)
    camera.position.set(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(pose.distance).add(target)
    camera.lookAt(target)
    const { width, height } = viewport
    camera.setViewOffset(width, height, pose.shiftX * width, pose.shiftY * height, width, height)
    camera.updateMatrixWorld()
    island.updateMatrixWorld(true)
  }

  return { resize, createOverviewPose, createStationPose, applyPose, isPortrait: () => isPortraitLayout(viewport) }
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
