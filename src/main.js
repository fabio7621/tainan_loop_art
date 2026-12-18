import '@fontsource/line-seed-tw/400.css'
import '@fontsource/line-seed-tw/700.css'
import '@fontsource/line-seed-tw/800.css'
import './styles/display-font.css'
import './styles/style.css'
import * as THREE from 'three'
import { LANDMARKS, STATIONS } from './landmarks.js'
import { loadIsland } from './scene/island.js'
import { traceCoastline } from './scene/coastline.js'
import { createRimText } from './scene/rim-text.js'
import { createStage, createRenderer, createCamera } from './scene/stage.js'
import { createShadowSchedule } from './scene/shadow-schedule.js'
import { createFilmPipeline } from './scene/film.js'
import { createCameraRig } from './scene/camera-rig.js'
import { createLandmarkLocator } from './scene/landmark-locator.js'
import { createQualityGovernor } from './scene/quality.js'
import { createStory } from './story/story.js'
import { createJourney } from './story/journey.js'
import { createStationColumns } from './page/station-columns.js'
import { createStationIndex } from './page/station-index.js'
import { createOpening } from './page/opening.js'
import { createCallout } from './page/callout.js'
import { createLoader } from './page/loader.js'
import { createPaperGrain } from './page/paper-grain.js'
import { watchPointer } from './page/pointer.js'
import { createCursorRing } from './page/cursor-ring.js'

const RIM_TEXT_OFFSET = 5.4
const RIM_TEXT_COLOR = '#4a3a2c'
const RIM_TEXT_SPEED = -10
const RIM_RADIUS = 94
const ISLAND_SPIN_SPEED = 0.1
const HOVER_SPEED_SCALE = 0.1
const SPIN_DAMPING = 4
/** 拖曳一個像素，島轉多少弧度；放手後的慣性以每秒 60 格換算，並限制最快轉速。 */
const DRAG_RADIANS_PER_PIXEL = 0.0045
const DRAG_FRAMES_PER_SECOND = 60
const FASTEST_DRAG_SPIN = 2.5
const GRAIN_STRENGTH = 0.115
/** 捲動的黏滯感：數字越小，鏡頭跟得越慢、越滑順。 */
const SCROLL_DAMPING = 4.5
const PRESENCE_DAMPING = 7
const SETTLE_SECONDS = 0.8
/** 第一格的時間差可能是負數，切回分頁時則可能很大，兩者都要擋掉。 */
const LONGEST_FRAME_SECONDS = 0.1
const HERO_LEAVE_RANGE = [0.12, 0.85]
/** 離故事結尾剩多少捲動長度時，結語開始浮現。 */
const FINALE_LEAD = 0.6
const OVERVIEW_MAXIMUM_FOCUS = 0.02
const FINE_DETAIL_MINIMUM_FOCUS = 0.6
const HOVER_RESTING_PRESENCE = 0.5
const STATION_RESTING_PRESENCE = 0.7

/** 直式收尾的特寫主角。 */
const FINALE_SUBJECT = STATIONS.find(({ id }) => id === 'loop')

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const hasHover = window.matchMedia('(hover: hover)').matches
const hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches
const find = (name) => document.querySelector(`[data-${name}]`)
const readColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()

const loader = createLoader(find('loader'))
document.documentElement.style.setProperty('--grain', createPaperGrain())
startExperience().catch((error) => {
  console.error(error)
  loader.showFailure()
})

async function startExperience() {
  const canvas = find('stage')
  const renderer = createRenderer(canvas)
  const camera = createCamera()
  const { scene, sun } = createStage(renderer)
  const [island] = await Promise.all([
    loadIsland(LANDMARKS, loader.showProgress),
    document.fonts.load("900 1em 'Loop Display'", '臺南藝術雙年展'),
  ])
  const rimText = createRimText(traceCoastline(island.scene, RIM_TEXT_OFFSET), RIM_TEXT_COLOR)
  island.group.add(rimText.group)
  scene.add(island.group)

  const haze = { openness: 1, columnHaze: 0, closingHaze: 0, whiteout: 1 }
  const film = createFilmPipeline(renderer, {
    colors: { paper: readColor('paper'), backdrop: readColor('backdrop'), haze: readColor('haze') },
    haze,
    grainStrength: GRAIN_STRENGTH,
    isGrainMoving: !prefersReducedMotion,
  })
  const rig = createCameraRig(camera, island.group, RIM_RADIUS)
  const locator = createLandmarkLocator(camera, island)
  const story = createStory(STATIONS, rig, { isStepped: prefersReducedMotion })
  const track = find('track')
  document.documentElement.style.setProperty('--story-length', story.totalLength)

  const opening = createOpening(find('hero'), find('credit'))
  const columns = createStationColumns(find('stations'), STATIONS)
  const callout = createCallout(find('callout'))
  const index = createStationIndex(find('index'), STATIONS, visitStation)
  const finale = find('finale')

  let position = readScrollPosition()
  let moment = story.findMoment(position)
  let pose = null
  let journey = null
  let idleSpin = 0
  let spinVelocity = 0
  let hovered = null
  let highlighted = null
  let secondsSinceChange = 0
  let isCanvasCleared = false

  const pointer = watchPointer(canvas, {
    onLeave: () => (hovered = null),
    onDrag: spinByDrag,
    onTap: (tapPosition) => {
      const stationIndex = STATIONS.indexOf(locator.pickLandmark(tapPosition))
      if (stationIndex >= 0 && stationIndex !== moment.arrivedIndex) visitStation(stationIndex)
    },
  })
  const cursorRing = hasMouse ? createCursorRing(find('cursor-ring'), { isAnimated: !prefersReducedMotion }) : null
  find('restart').addEventListener('click', () => travelTo(0))

  const quality = createQualityGovernor(resizeStage)
  window.addEventListener('resize', resizeStage)
  // 內文字型較晚載入，換行可能改變，結語的高度要重量一次
  document.fonts.ready.then(resizeStage)
  resizeStage()
  pose = story.createPose(moment, idleSpin)

  const shadowSchedule = createShadowSchedule(renderer, sun)
  updateScene(0)
  renderFrame(0, 0)
  await loader.finish()
  revealOpening()

  const timer = new THREE.Timer()
  timer.connect(document)
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp)
    const deltaSeconds = THREE.MathUtils.clamp(timer.getDelta(), 0, LONGEST_FRAME_SECONDS)
    cursorRing?.advance(deltaSeconds)
    advanceStory(deltaSeconds)
    updateScene(deltaSeconds)
    const isStill = secondsSinceChange > SETTLE_SECONDS
    quality.setStill(isStill)
    quality.recordFrame(timestamp)
    if (isStill && !isCanvasCleared && !film.isGrainDue(timer.getElapsed())) return
    isCanvasCleared = false
    renderFrame(timer.getElapsed(), deltaSeconds)
  })

  function revealOpening() {
    if (prefersReducedMotion || position > HERO_LEAVE_RANGE[0]) opening.showImmediately(loader, haze)
    else opening.play(loader, haze)
  }

  function resizeStage() {
    const { innerWidth: width, innerHeight: height } = window
    const pixelRatio = quality.getPixelRatio()
    const finaleTextTop = finale.offsetTop / height
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    isCanvasCleared = true
    film.resize(width, height, pixelRatio)
    rig.resize(width, height, finaleTextTop)
    film.setLayout(rig.isPortrait(), finaleTextTop)
    camera.updateProjectionMatrix()
  }

  function measureScrollUnit() {
    return track.offsetHeight / (story.totalLength + 1)
  }

  function readScrollPosition() {
    return window.scrollY / measureScrollUnit()
  }

  function visitStation(stationIndex) {
    travelTo(story.getStationPosition(stationIndex))
  }

  /** 直接跳到指定位置，鏡頭則另外走一段完整的運鏡。 */
  function travelTo(destination) {
    journey = prefersReducedMotion ? null : createJourney(pose, rig)
    window.scrollTo({ top: destination * measureScrollUnit(), behavior: 'instant' })
    position = destination
    // 減少動態時沒有運鏡，advanceStory 看不出位置變了，要在這裡通知重畫
    secondsSinceChange = 0
  }

  function advanceStory(deltaSeconds) {
    const previousPosition = position
    const scrollPosition = readScrollPosition()
    position = prefersReducedMotion
      ? scrollPosition
      : THREE.MathUtils.damp(position, scrollPosition, SCROLL_DAMPING, deltaSeconds)
    moment = story.findMoment(position)
    advanceIdleSpin(deltaSeconds)

    const destinationPose = story.createPose(moment, idleSpin)
    journey?.advance(deltaSeconds)
    pose = journey ? journey.blendToward(destinationPose) : destinationPose
    if (journey?.isFinished()) journey = null

    const isMoving = Math.abs(position - previousPosition) > 1e-5 || journey || pose.focus < 1
    secondsSinceChange = isMoving ? 0 : secondsSinceChange + deltaSeconds
  }

  /** 遠景時島會自己慢慢轉；靠近某一站的途中，這段轉角會逐漸歸零。 */
  function advanceIdleSpin(deltaSeconds) {
    const { focus } = story.createPose(moment, 0)
    if (focus === 1) idleSpin = 0
    if (focus === 0) idleSpin = Math.atan2(Math.sin(idleSpin), Math.cos(idleSpin))
    if (pointer.isDragging() || prefersReducedMotion) return
    const speedScale = highlighted ? HOVER_SPEED_SCALE : 1
    spinVelocity = THREE.MathUtils.damp(spinVelocity, ISLAND_SPIN_SPEED * speedScale, SPIN_DAMPING, deltaSeconds)
    idleSpin += spinVelocity * (1 - focus) * deltaSeconds
  }

  function spinByDrag(deltaX) {
    const radians = deltaX * DRAG_RADIANS_PER_PIXEL
    idleSpin += radians
    spinVelocity = THREE.MathUtils.clamp(radians * DRAG_FRAMES_PER_SECOND, -FASTEST_DRAG_SPIN, FASTEST_DRAG_SPIN)
  }

  function updateScene(deltaSeconds) {
    rig.applyPose(pose)
    const isOverview = pose.focus < OVERVIEW_MAXIMUM_FOCUS && !journey
    updateHover(isOverview)
    highlightLandmark(hovered ?? pickUpcomingStation(isOverview))
    if (highlighted) callout.moveTo(locator.projectAnchor(highlighted))
    updatePresences(deltaSeconds)
    updateHaze()
    updatePageLayers()
    if (!prefersReducedMotion && rimText.group.visible) rimText.advance(RIM_TEXT_SPEED * deltaSeconds)
  }

  function renderFrame(elapsedSeconds, deltaSeconds) {
    island.setFineDetailVisible(pose.focus > FINE_DETAIL_MINIMUM_FOCUS)
    shadowSchedule.prepareFrame(pose.spin, deltaSeconds, pose.focus === 1)
    film.render(scene, camera, elapsedSeconds)
    shadowSchedule.rememberCapture()
  }

  function updateHover(isOverview) {
    if (!hasHover || !pointer.isInside()) return
    const candidate = pointer.isDragging() || journey ? null : locator.pickLandmark(pointer.getPosition())
    hovered = isOverview ? candidate : null
    const isStation = STATIONS.includes(candidate) && candidate !== STATIONS[moment.arrivedIndex]
    canvas.dataset.cursor = pickCursor(pointer.isDragging(), isStation, isOverview)
  }

  /** 站間遠景會預告下一站；開場不預告第一站，否則大標會一直是淡的。 */
  function pickUpcomingStation(isOverview) {
    return isOverview && moment.upcomingIndex > 0 ? STATIONS[moment.upcomingIndex] : null
  }

  function highlightLandmark(landmark) {
    if (landmark === highlighted) return
    highlighted = landmark
    opening.dimTitle(Boolean(landmark))
    if (landmark) callout.show(landmark, locator.projectAnchor(landmark), locator.measureScreenSpan(landmark))
    else callout.hide()
  }

  /** 標示某棟建築時淡化其他東西；停在一站或收尾特寫時，只留主角完整清楚。 */
  function updatePresences(deltaSeconds) {
    const focal = STATIONS[moment.arrivedIndex] ?? (pose.closing > 0.5 ? FINALE_SUBJECT : null)
    const resting = highlighted ? HOVER_RESTING_PRESENCE : focal && !journey ? STATION_RESTING_PRESENCE : 1
    const approach = (presence, target) => {
      presence.value = THREE.MathUtils.damp(presence.value, target, PRESENCE_DAMPING, deltaSeconds)
    }
    for (const landmark of LANDMARKS) {
      const isSubject = landmark === highlighted || landmark === focal
      approach(island.presences.get(landmark.id), isSubject ? 1 : resting)
    }
    approach(island.surroundings, resting)
    const rimPresence = THREE.MathUtils.clamp(1 - pose.focus * 1.8, 0, 1)
    rimText.presence.value = rimPresence * (highlighted ? HOVER_RESTING_PRESENCE : 1)
    rimText.group.visible = rimPresence > 0.01
  }

  function updateHaze() {
    haze.openness = 1 - THREE.MathUtils.smoothstep(pose.focus, 0, 0.7)
    haze.columnHaze = THREE.MathUtils.smoothstep(pose.focus, 0.55, 1)
    haze.closingHaze = THREE.MathUtils.smoothstep(pose.closing, 0.5, 1)
  }

  function updatePageLayers() {
    const arrivedIndex = journey ? null : moment.arrivedIndex
    columns.show(arrivedIndex)
    if (arrivedIndex !== null) columns.scrollContent(arrivedIndex, moment.holdProgress)
    index.setCurrent(arrivedIndex ?? (journey ? null : moment.upcomingIndex))
    opening.leave(journey ? 1 : THREE.MathUtils.smoothstep(position, ...HERO_LEAVE_RANGE))
    const isFinale = !journey && position > story.totalLength - FINALE_LEAD
    finale.classList.toggle('finale--visible', isFinale)
    finale.inert = !isFinale
  }
}

function pickCursor(isDragging, isStation, isOverview) {
  if (isDragging && isOverview) return 'grabbing'
  if (isStation) return 'pointer'
  return isOverview ? 'grab' : 'default'
}
