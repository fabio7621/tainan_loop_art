import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const GROUND_HEIGHT = -2.8

const FIELD_OF_VIEW = 24
const SHADOW_HALF_EXTENT = 96
export const GROUND_RADIUS = 126
const SUN_POSITION = [-86, 128, 74]

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  return renderer
}

/** 看得到的遠近範圍由 camera-rig 依鏡頭距離決定。 */
export function createCamera() {
  return new THREE.PerspectiveCamera(FIELD_OF_VIEW)
}

/** 光源固定在畫面左前方，島轉動時受光面才會跟著變化。 */
export function createStage(renderer) {
  const scene = new THREE.Scene()
  scene.environment = createStudioEnvironment(renderer)
  scene.environmentIntensity = 0.62
  const sun = createSun()
  scene.add(sun, createSkyFill(), createGround())
  return { scene, sun }
}

function createStudioEnvironment(renderer) {
  const generator = new THREE.PMREMGenerator(renderer)
  const environment = generator.fromScene(new RoomEnvironment(), 0.04).texture
  generator.dispose()
  return environment
}

function createSun() {
  const sun = new THREE.DirectionalLight(0xfff0d6, 3.1)
  sun.position.set(...SUN_POSITION)
  sun.castShadow = true
  sun.shadow.mapSize.set(3072, 3072)
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.06
  sun.shadow.radius = 2.2
  sun.shadow.camera.near = 40
  sun.shadow.camera.far = 300
  sun.shadow.camera.left = sun.shadow.camera.bottom = -SHADOW_HALF_EXTENT
  sun.shadow.camera.right = sun.shadow.camera.top = SHADOW_HALF_EXTENT
  return sun
}

function createSkyFill() {
  return new THREE.HemisphereLight(0xf3f1ea, 0xcbb799, 0.9)
}

/** 透明桌面，只接影子，讓島穩穩放在紙色背景上。 */
function createGround() {
  const material = new THREE.ShadowMaterial({ color: 0x4a3a2a, opacity: 0.3, depthWrite: true })
  const ground = new THREE.Mesh(new THREE.CircleGeometry(GROUND_RADIUS, 48).rotateX(-Math.PI / 2), material)
  ground.position.y = GROUND_HEIGHT
  ground.receiveShadow = true
  ground.renderOrder = 1
  return ground
}
