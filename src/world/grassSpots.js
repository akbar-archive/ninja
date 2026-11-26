import { BOUNDS, OBSTACLES, PATHS, PLAZA, STREAM } from './layout.js';

// Where grass tufts grow: pure data from layout.js, so grass never sprouts inside a house, on a path or in the stream.

// Grass keeps this far from walls, trees and path edges, so nothing seems to grow through them.
const CLEARANCE = 0.4;
// The field south of the stream runs past the village's south edge, as far as the camera can see.
const FIELD_END_Z = BOUNDS.maxZ + 4;
// North of the stream grass grows in meadow patches; a lower threshold means bigger patches.
const MEADOW_THRESHOLD = 0.1;
const MAX_TRIES_PER_TUFT = 30;
const MIN_SCALE = 0.7;
const SCALE_RANGE = 0.6;

const near = (box, x, z) => x > box.minX - CLEARANCE && x < box.maxX + CLEARANCE
  && z > box.minZ - CLEARANCE && z < box.maxZ + CLEARANCE;

/** Smooth hills of "grassiness" over the village, so meadows come in natural-looking patches. */
function meadow(x, z) {
  return Math.sin(x * 0.23 + 1.3) * Math.sin(z * 0.19) + 0.5 * Math.sin((x + z) * 0.11 + 0.7);
}

/** True where a tuft may grow. */
export function isGrassGround(x, z) {
  if (Math.abs(z - STREAM.z) < STREAM.halfWidth + CLEARANCE) return false;
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.radius + CLEARANCE) return false;
  if (PATHS.some((path) => near(path, x, z)) || OBSTACLES.some((box) => near(box, x, z))) return false;
  return z > STREAM.z || meadow(x, z) > MEADOW_THRESHOLD;
}

/**
 * Up to `count` tufts on open ground: { x, z, yaw, scale }.
 * @param {() => number} random a [0, 1) source (seeded, so the village looks the same every visit)
 */
export function grassSpots(count, random) {
  const spots = [];
  const width = BOUNDS.maxX - BOUNDS.minX;
  const depth = FIELD_END_Z - BOUNDS.minZ;
  for (let tries = 0; spots.length < count && tries < count * MAX_TRIES_PER_TUFT; tries++) {
    const x = BOUNDS.minX + random() * width;
    const z = BOUNDS.minZ + random() * depth;
    if (!isGrassGround(x, z)) continue;
    spots.push({ x, z, yaw: random() * Math.PI * 2, scale: MIN_SCALE + random() * SCALE_RANGE });
  }
  return spots;
}
