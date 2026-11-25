const RANDOM_TRIES = 8;

/**
 * A point on the courtyard perimeter (inset by `margin`) at least `minDistance` from `avoid`.
 * Falls back to the inset corner farthest from `avoid`, which always satisfies the distance
 * for any courtyard whose half-diagonal exceeds `minDistance`.
 */
export function pickSpawnPoint({ random, bounds, avoid, minDistance, margin }) {
  const inset = {
    minX: bounds.minX + margin, maxX: bounds.maxX - margin,
    minZ: bounds.minZ + margin, maxZ: bounds.maxZ - margin,
  };
  for (let attempt = 0; attempt < RANDOM_TRIES; attempt++) {
    const point = randomPerimeterPoint(random, inset);
    if (distanceBetween(point, avoid) >= minDistance) return point;
  }
  return farthestCorner(inset, avoid);
}

function randomPerimeterPoint(random, { minX, maxX, minZ, maxZ }) {
  const width = maxX - minX;
  const depth = maxZ - minZ;
  let along = random() * 2 * (width + depth);

  if (along < width) return { x: minX + along, z: minZ };
  along -= width;
  if (along < depth) return { x: maxX, z: minZ + along };
  along -= depth;
  if (along < width) return { x: maxX - along, z: maxZ };
  along -= width;
  return { x: minX, z: maxZ - along };
}

function farthestCorner({ minX, maxX, minZ, maxZ }, avoid) {
  return {
    x: Math.abs(avoid.x - minX) > Math.abs(avoid.x - maxX) ? minX : maxX,
    z: Math.abs(avoid.z - minZ) > Math.abs(avoid.z - maxZ) ? minZ : maxZ,
  };
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
