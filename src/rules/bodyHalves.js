/**
 * Where a cut body's two halves sit: together they cover it from the feet to the top, split at the cut, so no part
 * of the figure is left without a piece when it vanishes on the kill.
 * @param {number} height the body's full height
 * @param {number} cutShare 0..1 how high up the body the cut runs
 * @returns {{lower: {centerY: number, height: number}, upper: {centerY: number, height: number}}}
 */
export function bodyHalves(height, cutShare) {
  const cutY = height * cutShare;
  return {
    lower: { centerY: cutY / 2, height: cutY },
    upper: { centerY: (cutY + height) / 2, height: height - cutY },
  };
}
