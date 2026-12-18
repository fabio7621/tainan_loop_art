import { drawBeamRing } from './beam-ring.js'

/** 以下長度都是圖形座標，整個木環的外徑是 108。角度是度，速度是每秒。 */

/** 梁的數量，要是 LAYERS 層數的倍數，每一層才會平均。 */
const BEAM_COUNT = 40

/** 自轉：停著時慢慢轉，移動時加快。 */
const RESTING_SPIN = 22
const MOVING_SPIN = 110
const SPIN_DAMPING = 3.5
/** 一圈裡最淡的梁有多淡，有深淺才看得出在轉。 */
const FAINTEST_BEAM = 0.42

/** 相鄰的梁輪流分到不同層，0 留在原處，1 展得最遠；移動時一個環就鬆開成好幾層。 */
const LAYERS = [0, 0.62, 0.28, 1]
const OPEN_REACH = 38
/** 背對前進方向那一側額外拖長的距離。 */
const TAIL_REACH = 16
/** 外層轉得比內層慢，拖出漩渦的弧度；梁本身也跟著斜一點，像光圈的葉片。 */
const OPEN_SWIRL = 20
const OPEN_TILT = 24
/** 展開的外緣有高低起伏，數字是起伏所佔的比例。 */
const RIPPLE_SHARE = 0.35

/** 滑鼠停下後，動勢消退的快慢；數字越小，收得越慢。 */
const MOMENTUM_DAMPING = 5.5
/** 動勢累積到這麼多時展開一半；數字越大，要移動得越快才會明顯展開。 */
const HALF_OPEN_MOMENTUM = 95
const GREATEST_MOMENTUM = 420
/** 內層開合得快、外層慢，合起來時會一層一層收。 */
const OUTER_OPENING_SPEED = 6
const INNER_OPENING_SPEED = 13
const RESTING_OPENNESS = 0.002

const FULL_TURN = Math.PI * 2
const CLICKABLE = 'a, button, [data-cursor="pointer"]'

/**
 * 取代系統游標的木環：平常慢慢自轉，移動時加速並往外展開，停下來再合回成圓。
 * 中央的圓點是實際點擊的位置，移到可以點的東西上會變大。
 */
export function createCursorRing(svg, { isAnimated }) {
  const beams = drawBeamRing(svg, BEAM_COUNT).map(describeBeam)
  const unitsPerPixel = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width
  const target = { x: 0, y: 0 }
  const drawn = { x: 0, y: 0 }
  const momentum = { x: 0, y: 0 }
  let hoveredElement = null
  let isInside = false
  let isVisible = false
  let isClosed = true
  let spin = 0
  let spinSpeed = RESTING_SPIN
  let elapsedSeconds = 0

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return
    target.x = event.clientX
    target.y = event.clientY
    isInside = true
  })
  window.addEventListener('pointerover', (event) => (hoveredElement = event.target))
  document.documentElement.addEventListener('pointerleave', () => (isInside = false))

  /** 系統游標只在木環真的出現時才藏起來，載入中或載入失敗時都還看得到。 */
  function setVisible(nextVisible) {
    isVisible = nextVisible
    svg.classList.toggle('cursor-ring--visible', isVisible)
    document.documentElement.classList.toggle('is-cursor-replaced', isVisible)
    // 重新進入畫面時直接出現在滑鼠的位置，不從上次離開的地方飛過來
    if (isVisible) Object.assign(drawn, target)
  }

  function advance(deltaSeconds) {
    if (isInside !== isVisible) setVisible(isInside)
    svg.classList.toggle('cursor-ring--clickable', Boolean(hoveredElement?.closest(CLICKABLE)))
    const travelX = (target.x - drawn.x) * unitsPerPixel
    const travelY = (target.y - drawn.y) * unitsPerPixel
    Object.assign(drawn, target)
    if (isAnimated) {
      elapsedSeconds += deltaSeconds
      gatherMomentum(travelX, travelY, deltaSeconds)
      const strength = measureStrength()
      const spinTarget = RESTING_SPIN + (MOVING_SPIN - RESTING_SPIN) * strength
      spinSpeed = approach(spinSpeed, spinTarget, SPIN_DAMPING, deltaSeconds)
      spin = (spin + spinSpeed * deltaSeconds) % 360
      openBeams(strength, deltaSeconds)
    }
    placeRing()
  }

  function gatherMomentum(travelX, travelY, deltaSeconds) {
    const x = approach(momentum.x + travelX, 0, MOMENTUM_DAMPING, deltaSeconds)
    const y = approach(momentum.y + travelY, 0, MOMENTUM_DAMPING, deltaSeconds)
    const limit = Math.min(1, GREATEST_MOMENTUM / (Math.hypot(x, y) || 1))
    momentum.x = x * limit
    momentum.y = y * limit
  }

  /** 0 是靜止，越接近 1 移動得越快。 */
  function measureStrength() {
    const amount = Math.hypot(momentum.x, momentum.y)
    return amount / (amount + HALF_OPEN_MOMENTUM)
  }

  function openBeams(strength, deltaSeconds) {
    const wasClosed = isClosed
    isClosed = strength < RESTING_OPENNESS
    for (const beam of beams) {
      beam.openness = approach(beam.openness, strength, beam.openingSpeed, deltaSeconds)
      if (beam.openness > RESTING_OPENNESS) isClosed = false
    }
    if (isClosed && wasClosed) return
    const tailAngle = Math.atan2(-momentum.y, -momentum.x) - (spin / 360) * FULL_TURN
    for (const beam of beams) {
      if (isClosed) beam.openness = 0
      drawBeam(beam, tailAngle, elapsedSeconds)
    }
  }

  function placeRing() {
    svg.style.transform = `translate(${drawn.x}px, ${drawn.y}px) rotate(${spin}deg)`
  }

  return { advance }
}

function describeBeam(element, index, { length }) {
  const turn = index / length
  const angle = turn * FULL_TURN - Math.PI / 2
  const layer = LAYERS[index % LAYERS.length]
  element.style.strokeOpacity = FAINTEST_BEAM + (1 - FAINTEST_BEAM) * turn
  return {
    element,
    angle,
    layer,
    middleX: (Number(element.getAttribute('x1')) + Number(element.getAttribute('x2'))) / 2,
    middleY: (Number(element.getAttribute('y1')) + Number(element.getAttribute('y2'))) / 2,
    openingSpeed: INNER_OPENING_SPEED + (OUTER_OPENING_SPEED - INNER_OPENING_SPEED) * layer,
    openness: 0,
  }
}

function approach(value, target, damping, deltaSeconds) {
  return target + (value - target) * Math.exp(-damping * deltaSeconds)
}

function drawBeam({ element, angle, layer, middleX, middleY, openness }, tailAngle, elapsedSeconds) {
  const ripple = 0.5 + 0.3 * Math.sin(angle * 3 + elapsedSeconds * 1.4) + 0.2 * Math.sin(angle * 5 - elapsedSeconds)
  const tail = Math.max(0, Math.cos(angle - tailAngle)) ** 2
  const reach = (OPEN_REACH * (1 - RIPPLE_SHARE + RIPPLE_SHARE * ripple) + TAIL_REACH * tail) * layer * openness
  const swirl = -OPEN_SWIRL * layer * openness
  const tilt = -OPEN_TILT * openness
  element.setAttribute(
    'transform',
    `rotate(${swirl}) translate(${Math.cos(angle) * reach} ${Math.sin(angle) * reach}) rotate(${tilt} ${middleX} ${middleY})`,
  )
}
