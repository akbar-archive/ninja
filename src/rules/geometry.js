// Ground-plane helpers. Angles follow the model convention:
// 0 looks down +z and increases toward +x, i.e. angle = atan2(dx, dz).

export function angleTowards(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** True when `target` lies within the pie slice of `reach` and ±`halfAngle` in front of `origin`. */
export function isInSlashArc({ origin, facingAngle, target, reach, halfAngle }) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const distance = Math.hypot(dx, dz);
  if (distance > reach) return false;
  if (distance === 0) return true;

  const offset = Math.atan2(dx, dz) - facingAngle;
  const wrappedOffset = Math.atan2(Math.sin(offset), Math.cos(offset));
  return Math.abs(wrappedOffset) <= halfAngle;
}

/** The candidate whose `position` is closest to `origin` within `reach`, or null. */
export function nearestWithin(origin, candidates, reach) {
  let nearest = null;
  let nearestDistance = reach;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.position.x - origin.x, candidate.position.z - origin.z);
    if (distance <= nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** Rotates `current` toward `target` by at most `maxStep` radians, the short way round. */
export function turnTowards(current, target, maxStep) {
  const offset = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  if (Math.abs(offset) <= maxStep) return current + offset;
  return current + Math.sign(offset) * maxStep;
}
