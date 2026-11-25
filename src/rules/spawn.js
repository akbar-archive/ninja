const RANDOM_TRIES = 8;
// Points within reach may be a small share of a big village's edge; spawning is rare, so try many.
const IN_REACH_TRIES = 64;

/**
 * A point on the courtyard perimeter (inset by `margin`) at least `minDistance` from `avoid`,
 * and no farther than `maxDistance` when the edge comes that close (so a big village does not leave
 * enemies walking for half a minute). Falls back to any far-enough edge point, then to the inset corner
 * farthest from `avoid`, which always satisfies the distance for any courtyard whose half-diagonal exceeds `minDistance`.
 */
export function pickSpawnPoint({ random, bounds, avoid, minDistance, maxDistance = Infinity, margin }) {
  const inset = {
    minX: bounds.minX + margin, maxX: bounds.maxX - margin,
    minZ: bounds.minZ + margin, maxZ: bounds.maxZ - margin,
  };
  const tryPoints = (tries, isWanted) => {
    for (let attempt = 0; attempt < tries; attempt++) {
      const point = randomPerimeterPoint(random, inset);
      if (isWanted(distanceBetween(point, avoid))) return point;
    }
    return null;
  };
  return tryPoints(IN_REACH_TRIES, (distance) => distance >= minDistance && distance <= maxDistance)
    ?? tryPoints(RANDOM_TRIES, (distance) => distance >= minDistance)
    ?? farthestCorner(inset, avoid);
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
