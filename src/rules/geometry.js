// Ground-plane helpers. Angles follow the model convention:
// 0 looks down +z and increases toward +x, i.e. angle = atan2(dx, dz).

export function angleTowards(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Ground distance from `point` to the nearest point of the segment a-b. */
export function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const along = lengthSquared === 0 ? 0 : ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared;
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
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

/** Rotates `current` toward `target` by at most `maxStep` radians, the short way round. */
export function turnTowards(current, target, maxStep) {
  const offset = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  if (Math.abs(offset) <= maxStep) return current + offset;
  return current + Math.sign(offset) * maxStep;
}
