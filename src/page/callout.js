import { gsap } from 'gsap'

const LINE_RISE = 58
const LINE_MINIMUM_RUN = 34
const LINE_TAIL = 30
const SUBJECT_CLEARANCE = 22
const EDGE_MARGIN = 16
const STACKED_MAXIMUM_WIDTH = 760
const STACKED_RISE = 84
const SHADOW_ROOM = '-48px'

/** hover 時從建築拉出一條引線，末端接一張小標籤。 */
export function createCallout(container) {
  const line = container.querySelector('[data-callout-line]')
  const dot = container.querySelector('[data-callout-dot]')
  const label = container.querySelector('[data-callout-label]')
  const name = container.querySelector('[data-callout-name]')
  const kind = container.querySelector('[data-callout-kind]')
  const brief = container.querySelector('[data-callout-brief]')

  let labelWidth = 0
  let labelHeight = 0
  let isOnRight = true
  let labelOffset = 0

  /** subjectSpan 是建築在畫面上的左右範圍，標籤會停在範圍外，不擋住主角。 */
  function show(landmark, anchor, subjectSpan) {
    name.textContent = landmark.name
    kind.textContent = landmark.kind
    brief.textContent = landmark.brief
    container.style.setProperty('--accent', landmark.accent)
    labelWidth = label.offsetWidth
    labelHeight = label.offsetHeight
    isOnRight = window.innerWidth - subjectSpan.right >= subjectSpan.left
    const subjectReach = isOnRight ? subjectSpan.right - anchor.x : anchor.x - subjectSpan.left
    labelOffset = Math.max(subjectReach + SUBJECT_CLEARANCE, LINE_MINIMUM_RUN + LINE_TAIL)
    moveTo(anchor)
    animateIn()
  }

  function hide() {
    gsap.killTweensOf([line, dot, label])
    gsap.to([line, dot, label], { autoAlpha: 0, duration: 0.18, ease: 'power1.out' })
  }

  function animateIn() {
    gsap.killTweensOf([line, dot, label])
    const hiddenSide = isOnRight ? `inset(${SHADOW_ROOM} 100% ${SHADOW_ROOM} 0%)` : `inset(${SHADOW_ROOM} 0% ${SHADOW_ROOM} 100%)`
    const fullyShown = `inset(${SHADOW_ROOM} -20% ${SHADOW_ROOM} -20%)`
    gsap
      .timeline()
      .set([line, dot, label], { autoAlpha: 1 })
      .fromTo(dot, { attr: { r: 0 } }, { attr: { r: 4 }, duration: 0.2, ease: 'back.out(2)' }, 0)
      .fromTo(line, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 0.05)
      .fromTo(label, { clipPath: hiddenSide }, { clipPath: fullyShown, duration: 0.3, ease: 'power2.out' }, 0.26)
  }

  /** 島還在轉，所以引線每格都要跟著建築移動。 */
  function moveTo(anchor) {
    const isStacked = window.innerWidth <= STACKED_MAXIMUM_WIDTH
    const { labelX, labelY, path } = isStacked ? layOutAbove(anchor) : layOutBeside(anchor)
    dot.setAttribute('cx', anchor.x)
    dot.setAttribute('cy', anchor.y)
    line.setAttribute('d', path)
    label.style.transform = `translate(${labelX}px, ${labelY}px)`
  }

  function layOutBeside(anchor) {
    const side = isOnRight ? 1 : -1
    const preferredX = isOnRight ? anchor.x + labelOffset : anchor.x - labelOffset - labelWidth
    const labelX = clampToScreen(preferredX)
    const labelY = Math.max(anchor.y - LINE_RISE - labelHeight / 2, EDGE_MARGIN)
    const endX = isOnRight ? labelX : labelX + labelWidth
    const elbowY = labelY + labelHeight / 2
    return { labelX, labelY, path: `M${anchor.x} ${anchor.y}L${endX - side * LINE_TAIL} ${elbowY}L${endX} ${elbowY}` }
  }

  /** 窄螢幕左右放不下，標籤改放正上方，引線直直往上。 */
  function layOutAbove(anchor) {
    const labelX = clampToScreen(anchor.x - labelWidth / 2)
    const labelBottom = Math.max(anchor.y - STACKED_RISE, EDGE_MARGIN + labelHeight)
    return { labelX, labelY: labelBottom - labelHeight, path: `M${anchor.x} ${anchor.y}L${anchor.x} ${labelBottom}` }
  }

  function clampToScreen(labelX) {
    return Math.min(Math.max(labelX, EDGE_MARGIN), window.innerWidth - labelWidth - EDGE_MARGIN)
  }

  return { show, hide, moveTo }
}
