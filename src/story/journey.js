import { blendPoses, getShortestTurn } from '../scene/camera-rig.js'

const DIRECT_SECONDS = 2
const DETOUR_SECONDS = 3.2

/**
 * 點選某一站時的直達運鏡。從遠景出發就直接推近；
 * 從另一站出發會先拉回遠景，再到下一站。
 */
export function createJourney(startPose, rig) {
  const needsDetour = startPose.focus > 0.5
  const duration = needsDetour ? DETOUR_SECONDS : DIRECT_SECONDS
  let elapsed = 0

  function advance(deltaSeconds) {
    elapsed += deltaSeconds
  }

  function blendToward(destinationPose) {
    const progress = Math.min(elapsed / duration, 1)
    const spin = startPose.spin + getShortestTurn(startPose.spin, destinationPose.spin)
    const destination = { ...destinationPose, spin }
    if (!needsDetour) return blendPoses(startPose, destination, easeInOut(progress))
    const overview = rig.createOverviewPose((startPose.spin + spin) / 2)
    return progress < 0.5
      ? blendPoses(startPose, overview, easeInOut(progress * 2))
      : blendPoses(overview, destination, easeInOut(progress * 2 - 1))
  }

  return { advance, blendToward, isFinished: () => elapsed >= duration }
}

function easeInOut(progress) {
  return progress < 0.5 ? 2 * progress ** 2 : 1 - (-2 * progress + 2) ** 2 / 2
}
