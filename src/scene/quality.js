const MOVING_PIXEL_BUDGETS = [2_700_000, 1_900_000, 1_300_000]
const STILL_PIXEL_BUDGET = 6_000_000
const MAXIMUM_PIXEL_RATIO = 2
const SAMPLE_FRAMES = 50
const SLOW_FRAME_MILLISECONDS = 20
const SLOW_SAMPLES_BEFORE_DROP = 2

/**
 * 轉動時以流暢為先，電腦跟不上就逐級降低解析度；
 * 畫面靜止時改用最高解析度，細節才看得清楚。
 */
export function createQualityGovernor(onPixelRatioChange) {
  let stepIndex = 0
  let isStill = false
  let slowSampleCount = 0
  let frameCount = 0
  let windowStart = null

  function recordFrame(timestamp) {
    if (isStill || windowStart === null || document.hidden) {
      restartSampling(timestamp)
      return
    }
    frameCount += 1
    if (frameCount < SAMPLE_FRAMES) return
    const averageFrameTime = (timestamp - windowStart) / frameCount
    restartSampling(timestamp)
    slowSampleCount = averageFrameTime > SLOW_FRAME_MILLISECONDS ? slowSampleCount + 1 : 0
    const isLowestStep = stepIndex === MOVING_PIXEL_BUDGETS.length - 1
    if (slowSampleCount < SLOW_SAMPLES_BEFORE_DROP || isLowestStep) return
    slowSampleCount = 0
    stepIndex += 1
    onPixelRatioChange()
  }

  function restartSampling(timestamp) {
    windowStart = timestamp
    frameCount = 0
  }

  function setStill(nextIsStill) {
    if (nextIsStill === isStill) return
    isStill = nextIsStill
    onPixelRatioChange()
  }

  function getPixelRatio() {
    return fitPixelRatio(isStill ? STILL_PIXEL_BUDGET : MOVING_PIXEL_BUDGETS[stepIndex])
  }

  return { recordFrame, setStill, getPixelRatio }
}

/** 依像素總量決定解析度：小螢幕可以維持高解析，大螢幕才需要降。 */
function fitPixelRatio(pixelBudget) {
  const affordableRatio = Math.sqrt(pixelBudget / (window.innerWidth * window.innerHeight))
  return Math.min(Math.max(affordableRatio, 1), MAXIMUM_PIXEL_RATIO, window.devicePixelRatio)
}
