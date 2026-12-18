import { blendPoses, getShortestTurn } from '../scene/camera-rig.js'

/** 每段占用的捲動長度，單位是一個畫面高。 */
const HERO_HOLD = 0.3
const PUSH_IN = 1.05
const STATION_HOLD = 1.1
const PULL_BACK = 0.8
const OVERVIEW_HOLD = 0.35
const FINALE_HOLD = 0.5
/** 站與站之間的遠景多轉一點，換站時才看得出島在轉。 */
const OVERVIEW_EXTRA_TURN = 0.55
const ARRIVAL_FOCUS = 0.9
/** 收尾時島往右讓，左下角放結語。 */
const FINALE_SIDE_SHIFT = -0.13

/**
 * 把捲動位置換成鏡頭：遠景 → 第一站 → 遠景 → 第二站 → …… → 遠景。
 * 同一個位置永遠對應同一個畫面，所以往回捲也會原路倒退。
 * isStepped 給「減少動態」的使用者：鏡頭直接切換，不推拉。
 */
export function createStory(stations, rig, { isStepped = false } = {}) {
  const stops = createStops(stations, rig)
  const segments = createSegments(stops)
  const totalLength = segments.at(-1).end
  const pickTravel = isStepped ? Math.round : easeInOut

  function findMoment(position) {
    const clamped = Math.min(Math.max(position, 0), totalLength)
    const segment = segments.find(({ end }) => clamped <= end) ?? segments.at(-1)
    const progress = (clamped - segment.start) / (segment.end - segment.start)
    const travel = segment.from === segment.to ? 0 : pickTravel(progress)
    return { segment, progress, travel, ...describeMoment(segment, progress, travel) }
  }

  function createPose({ segment, travel }, idleSpin) {
    const pose = blendPoses(segment.from.createPose(), segment.to.createPose(), travel)
    return { ...pose, spin: pose.spin + idleSpin * (1 - pose.focus) }
  }

  function getStationPosition(stationIndex) {
    const segment = segments.find(({ from, to }) => from === to && from.stationIndex === stationIndex)
    return segment.start + 0.02
  }

  return { totalLength, findMoment, createPose, getStationPosition }
}

/** 停留點依序是：開場遠景、第一站、遠景、第二站……最後以遠景收尾。 */
function createStops(stations, rig) {
  const stationSpins = unwrapSpins(stations.map((station) => rig.createStationPose(station).spin))
  const stationStops = stations.map((station, stationIndex) => ({
    stationIndex,
    createPose: () => ({ ...rig.createStationPose(station), spin: stationSpins[stationIndex] }),
  }))
  const opening = createOverviewStop(rig, 0, 0)
  const between = stationStops.slice(1).map(({ stationIndex }) => {
    const middleSpin = (stationSpins[stationIndex - 1] + stationSpins[stationIndex]) / 2
    return createOverviewStop(rig, middleSpin + OVERVIEW_EXTRA_TURN, stationIndex)
  })
  const finale = createOverviewStop(rig, stationSpins.at(-1) + OVERVIEW_EXTRA_TURN, null, FINALE_SIDE_SHIFT)
  return [opening, ...stationStops.flatMap((stop, index) => [stop, between[index] ?? finale])]
}

function createOverviewStop(rig, spin, upcomingIndex, sideShift = 0) {
  return { stationIndex: null, upcomingIndex, createPose: () => rig.createOverviewPose(spin, sideShift) }
}

function unwrapSpins(spins) {
  return spins.reduce((unwrapped, spin) => {
    const previous = unwrapped.at(-1) ?? 0
    return [...unwrapped, previous + getShortestTurn(previous, spin)]
  }, [])
}

function createSegments(stops) {
  let cursor = 0
  const segments = []
  const append = (from, to, length) => {
    segments.push({ from, to, start: cursor, end: cursor + length })
    cursor += length
  }
  stops.forEach((stop, index) => {
    append(stop, stop, pickHoldLength(stop, index, stops.length))
    const next = stops[index + 1]
    if (next) append(stop, next, next.stationIndex === null ? PULL_BACK : PUSH_IN)
  })
  return segments
}

function pickHoldLength(stop, index, stopCount) {
  if (index === 0) return HERO_HOLD
  if (index === stopCount - 1) return FINALE_HOLD
  return stop.stationIndex === null ? OVERVIEW_HOLD : STATION_HOLD
}

/** arrivedIndex 是正停著的那一站；upcomingIndex 是遠景時預告的下一站。 */
function describeMoment({ from, to }, progress, travel) {
  const isHolding = from === to
  if (isHolding) {
    return { arrivedIndex: from.stationIndex, holdProgress: progress, upcomingIndex: from.upcomingIndex ?? null }
  }
  if (travel > ARRIVAL_FOCUS) return { arrivedIndex: to.stationIndex, holdProgress: 0, upcomingIndex: null }
  if (travel < 1 - ARRIVAL_FOCUS) return { arrivedIndex: from.stationIndex, holdProgress: 1, upcomingIndex: null }
  return { arrivedIndex: null, holdProgress: 0, upcomingIndex: null }
}

function easeInOut(progress) {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
}
