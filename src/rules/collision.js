const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * Keeps a circle of `radius` centred at `point` inside `bounds` and outside every box.
 * Mutates `point` (any object with x/z, e.g. a THREE.Vector3) so the game loop allocates nothing.
 */
export function constrainCircle(point, radius, bounds, boxes) {
  point.x = clamp(point.x, bounds.minX + radius, bounds.maxX - radius);
  point.z = clamp(point.z, bounds.minZ + radius, bounds.maxZ - radius);
  for (const box of boxes) pushOutOfBox(point, radius, box);
}

/** True outside `bounds` or inside any box: where a flying arrow breaks. */
export function isBlocked({ x, z }, bounds, boxes) {
  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return true;
  return boxes.some((box) => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ);
}

function pushOutOfBox(point, radius, box) {
  const nearestX = clamp(point.x, box.minX, box.maxX);
  const nearestZ = clamp(point.z, box.minZ, box.maxZ);
  const dx = point.x - nearestX;
  const dz = point.z - nearestZ;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return;

  if (distance > 0) {
    point.x = nearestX + (dx / distance) * radius;
    point.z = nearestZ + (dz / distance) * radius;
    return;
  }
  exitThroughNearestFace(point, radius, box);
}

function exitThroughNearestFace(point, radius, box) {
  const toMinX = point.x - box.minX;
  const toMaxX = box.maxX - point.x;
  const toMinZ = point.z - box.minZ;
  const toMaxZ = box.maxZ - point.z;
  const smallest = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);

  if (smallest === toMinX) point.x = box.minX - radius;
  else if (smallest === toMaxX) point.x = box.maxX + radius;
  else if (smallest === toMinZ) point.z = box.minZ - radius;
  else point.z = box.maxZ + radius;
}

/**
 * Moves `b` by `shareForB` of the overlap (and `a` by the rest) so the two centres end at least `minDistance` apart.
 * Mutates both points; circles that do not overlap, or sit exactly on top of each other, are left alone.
 */
export function pushApart(a, b, minDistance, shareForB) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= minDistance || distance === 0) return;
  const overlap = minDistance - distance;
  const nx = dx / distance;
  const nz = dz / distance;
  b.x += nx * overlap * shareForB;
  b.z += nz * overlap * shareForB;
  a.x -= nx * overlap * (1 - shareForB);
  a.z -= nz * overlap * (1 - shareForB);
}
