// The courtyard as pure data, shared by the scene builder (what you see)
// and collision (where you can walk), so the two can never drift apart.

export const BOUNDS = Object.freeze({ minX: -18, maxX: 18, minZ: -16, maxZ: 14 });

export const HALL = Object.freeze({
  centerZ: -9, width: 20, depth: 7, wallHeight: 5, roofHeight: 3.2, windowXs: Object.freeze([-8, -4, 4, 8]),
  porchDepth: 1.2, pillarXs: Object.freeze([-10, -6, -2, 2, 6, 10]),
});

export const FENCE = Object.freeze({ z: 6, gateHalfWidth: 2.5, extent: 15, postSpacing: 2 });

export const TREES = Object.freeze([Object.freeze({ x: -14.5, z: -3 }), Object.freeze({ x: 15, z: 10 })]);

// Outside the walkable bounds: scenery seen past the fence.
export const POND = Object.freeze({ x: -5, z: 19, radius: 3.6 });

export const STONE_LANTERNS = Object.freeze([Object.freeze({ x: -4, z: 2 }), Object.freeze({ x: 4, z: 2 })]);

const box = (centerX, centerZ, halfX, halfZ) =>
  Object.freeze({ minX: centerX - halfX, maxX: centerX + halfX, minZ: centerZ - halfZ, maxZ: centerZ + halfZ });

const fenceHalfLength = (FENCE.extent - FENCE.gateHalfWidth) / 2;
const fenceCenterX = FENCE.gateHalfWidth + fenceHalfLength;

export const OBSTACLES = Object.freeze([
  // The hall and its porch block walking as one box.
  box(0, HALL.centerZ + HALL.porchDepth / 2, HALL.width / 2, HALL.depth / 2 + HALL.porchDepth / 2),
  box(-fenceCenterX, FENCE.z, fenceHalfLength, 0.15),
  box(fenceCenterX, FENCE.z, fenceHalfLength, 0.15),
  ...TREES.map(({ x, z }) => box(x, z, 0.4, 0.4)),
  ...STONE_LANTERNS.map(({ x, z }) => box(x, z, 0.3, 0.3)),
]);
