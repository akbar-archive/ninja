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
