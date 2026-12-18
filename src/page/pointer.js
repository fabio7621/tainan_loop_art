const DRAG_THRESHOLD = 6

/** 區分「點一下」與「拖曳轉島」，並記錄滑鼠在畫面上的位置（-1 到 1）。 */
export function watchPointer(canvas, { onDrag, onTap, onLeave }) {
  const position = { x: 0, y: 0 }
  let isInside = false
  let press = null

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return
    press = { startX: event.clientX, startY: event.clientY, lastX: event.clientX, isDragging: false }
    canvas.setPointerCapture(event.pointerId)
  })

  canvas.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return
    isInside = event.pointerType === 'mouse'
    updatePosition(event)
    if (!press) return
    const travel = Math.hypot(event.clientX - press.startX, event.clientY - press.startY)
    if (travel > DRAG_THRESHOLD) press.isDragging = true
    if (press.isDragging) onDrag(event.clientX - press.lastX)
    press.lastX = event.clientX
  })

  canvas.addEventListener('pointerup', (event) => {
    if (!press) return
    const wasTap = !press.isDragging
    press = null
    updatePosition(event)
    if (wasTap) onTap(position)
  })

  canvas.addEventListener('pointercancel', () => (press = null))
  canvas.addEventListener('pointerleave', () => {
    isInside = false
    onLeave()
  })

  function updatePosition(event) {
    position.x = (event.clientX / window.innerWidth) * 2 - 1
    position.y = 1 - (event.clientY / window.innerHeight) * 2
  }

  return {
    getPosition: () => position,
    isInside: () => isInside,
    isDragging: () => press?.isDragging ?? false,
  }
}
