// After the iai cut the ninja holds his finishing pose (zanshin): the blade sweeps through in the first moment,
// he stays low with it held out while the line of enemies stands frozen, then rises as they fall.
const SWEEP_SHARE = 0.2;
const RISE_FROM = 0.7;

const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * @param {number} progress 0..1 through the finish
 * @returns {{sweep: number, low: number}} sweep: 0..1 of the blade's swing; low: 1 in the full low pose, 0 standing
 */
export function drawCutFinishPose(progress) {
  const p = Math.min(1, Math.max(0, progress));
  const sweep = easeOutCubic(Math.min(1, p / SWEEP_SHARE));
  const low = p < RISE_FROM ? 1 : 1 - smooth((p - RISE_FROM) / (1 - RISE_FROM));
  return { sweep, low };
}
