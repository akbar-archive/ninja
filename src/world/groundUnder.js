import { isGrassGround } from './grassSpots.js';
import { BRIDGES, PATHS, PLAZA, STREAM } from './layout.js';

// The planks reach a little past the water onto each bank.
const BRIDGE_LANDING = 0.4;

const inside = (box, x, z) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;

/**
 * What the ground is made of at a point, for footsteps: the bridges are wood, the plaza's flagstones and the gravel
 * paths stone, wherever grass grows grass, and the bare village ground between earth.
 * @returns {'wood'|'stone'|'grass'|'earth'}
 */
export function groundUnder(x, z) {
  const onBridge = Math.abs(z - STREAM.z) <= STREAM.halfWidth + BRIDGE_LANDING
    && BRIDGES.some((bridge) => Math.abs(x - bridge.x) <= bridge.halfWidth);
  if (onBridge) return 'wood';
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) <= PLAZA.radius) return 'stone';
  if (PATHS.some((path) => inside(path, x, z))) return 'stone';
  return isGrassGround(x, z) ? 'grass' : 'earth';
}
