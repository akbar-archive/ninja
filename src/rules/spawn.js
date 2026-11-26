const RANDOM_TRIES = 8;
// Tries at a random open spot round the ninja before falling back to the edge.
const NEARBY_TRIES = 32;
// Points within reach may be a small share of a big village's edge; spawning is rare, so try many.
const IN_REACH_TRIES = 64;

/**
 * Where an enemy appears: a random open spot (`isOpen`: not in a wall, not across the water) in a ring round the
 * ninja (`avoid`), between `minDistance` and `maxDistance` away and inside the courtyard inset by `margin`, so
 * enemies come from every side but close enough that he fights instead of hunting for them.
 * With no open spot in the ring: a point on the inset perimeter at least `minDistance` away (within `maxDistance`
 * if it can), then the inset corner farthest from `avoid`.
 */
export function pickSpawnPoint({ random, bounds, avoid, minDistance, maxDistance = Infinity, margin, isOpen }) {
  const inset = {
    minX: bounds.minX + margin, maxX: bounds.maxX - margin,
    minZ: bounds.minZ + margin, maxZ: bounds.maxZ - margin,
  };
  if (Number.isFinite(maxDistance)) {
    for (let attempt = 0; attempt < NEARBY_TRIES; attempt++) {
      const point = randomRingPoint(random, avoid, minDistance, maxDistance);
      if (isInside(point, inset) && isOpen(point)) return point;
    }
  }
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

function randomRingPoint(random, center, minDistance, maxDistance) {
  const angle = random() * Math.PI * 2;
  const distance = minDistance + random() * (maxDistance - minDistance);
  return { x: center.x + Math.sin(angle) * distance, z: center.z + Math.cos(angle) * distance };
}

const isInside = ({ x, z }, { minX, maxX, minZ, maxZ }) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;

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
