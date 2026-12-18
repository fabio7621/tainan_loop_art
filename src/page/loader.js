import { drawBeamRing } from './beam-ring.js'

/** 載入進度：一道一道把 96 支放射梁架上去。 */
export function createLoader(element) {
  const ring = element.querySelector('[data-loader-ring]')
  const message = element.querySelector('[data-loader-message]')
  const retryButton = element.querySelector('[data-loader-retry]')
  const beams = drawBeamRing(ring)
  retryButton.addEventListener('click', () => window.location.reload())

  function showProgress(ratio) {
    beams.forEach((beam, index) => beam.classList.toggle('is-placed', index < ratio * beams.length))
  }

  function showFailure() {
    message.textContent = '小島沒有載入成功，請重新整理再試一次。'
    retryButton.hidden = false
  }

  return { element, ring, message, showProgress, showFailure }
}
