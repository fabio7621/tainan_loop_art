const BEAM_COUNT = 96
const INNER_RADIUS = 34
const OUTER_RADIUS = 54
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

/** 由上往下看的木環平面：96 道放射梁。載入進度、大標的句號與游標共用這個圖形，游標較小，梁數另外指定。 */
export function drawBeamRing(svg, beamCount = BEAM_COUNT) {
  svg.setAttribute('viewBox', '-60 -60 120 120')
  const beams = Array.from({ length: beamCount }, (_, index) => createBeam(index, beamCount))
  svg.append(...beams)
  return beams
}

function createBeam(index, beamCount) {
  const angle = (index / beamCount) * Math.PI * 2 - Math.PI / 2
  const beam = document.createElementNS(SVG_NAMESPACE, 'line')
  beam.setAttribute('x1', Math.cos(angle) * INNER_RADIUS)
  beam.setAttribute('y1', Math.sin(angle) * INNER_RADIUS)
  beam.setAttribute('x2', Math.cos(angle) * OUTER_RADIUS)
  beam.setAttribute('y2', Math.sin(angle) * OUTER_RADIUS)
  return beam
}
