import { drawBeamRing } from './beam-ring.js'

/** 載入畫面至少停留幾秒；載得再快，梁也是慢慢架滿。 */
const MINIMUM_SECONDS = 1.8
/** 模型下載完還要準備場景，最後這一段留到真的可以開場時才架滿。 */
const DOWNLOAD_SHARE = 0.9
/** 準備場景時畫面會卡一下，之後從卡住的地方接著架，不會一口氣跳過去。 */
const LONGEST_FRAME_SECONDS = 0.05

/** 載入進度：一道一道把 96 支放射梁架上去。 */
export function createLoader(element) {
  const ring = element.querySelector('[data-loader-ring]')
  const message = element.querySelector('[data-loader-message]')
  const credit = element.querySelector('[data-loader-credit]')
  const retryButton = element.querySelector('[data-loader-retry]')
  const beams = drawBeamRing(ring)
  let loadedRatio = 0
  let shownRatio = 0
  let previousTimestamp = null
  let hasFailed = false
  let announceFull = null
  const ringFull = new Promise((resolve) => (announceFull = resolve))
  retryButton.addEventListener('click', () => window.location.reload())
  requestAnimationFrame(placeBeams)

  function placeBeams(timestamp) {
    if (hasFailed) return
    const elapsedSeconds = (timestamp - (previousTimestamp ?? timestamp)) / 1000
    previousTimestamp = timestamp
    shownRatio = Math.min(shownRatio + Math.min(elapsedSeconds, LONGEST_FRAME_SECONDS) / MINIMUM_SECONDS, loadedRatio)
    beams.forEach((beam, index) => beam.classList.toggle('is-placed', index < shownRatio * beams.length))
    if (shownRatio < 1) requestAnimationFrame(placeBeams)
    else announceFull()
  }

  function showProgress(ratio) {
    loadedRatio = Math.max(loadedRatio, Math.min(ratio, 1) * DOWNLOAD_SHARE)
  }

  /** 場景準備好之後呼叫，等梁全部架滿才算載入結束。 */
  function finish() {
    loadedRatio = 1
    return ringFull
  }

  function showFailure() {
    hasFailed = true
    message.textContent = '小島沒有載入成功，請重新整理再試一次。'
    retryButton.hidden = false
  }

  return { element, ring, message, credit, showProgress, finish, showFailure }
}
