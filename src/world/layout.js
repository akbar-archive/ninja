// The village as pure data, shared by the scene builder (what you see), collision (where you can walk)
// and navigation (how enemies get around), so they can never drift apart.
// North is -z (away from the camera). Rough plan:
//
//   bamboo    [====== TEMPLE ======]    bamboo
//             lantern  path  lantern
//   house  house     ( PLAZA )     house  house
//   cherry          (  well  )           cherry
//   house                                 house
//   ~~~~~ stream ~~~~ =bridge= ~~~~~ =bridge= ~~
//                      torii

export const BOUNDS = Object.freeze({ minX: -32, maxX: 32, minZ: -30, maxZ: 26 });

const box = (centerX, centerZ, halfX, halfZ) =>
  Object.freeze({ minX: centerX - halfX, maxX: centerX + halfX, minZ: centerZ - halfZ, maxZ: centerZ + halfZ });

export const HALL = Object.freeze({
  centerZ: -22, width: 22, depth: 7, wallHeight: 5, roofHeight: 3.2, windowXs: Object.freeze([-8, -4, 4, 8]),
  porchDepth: 1.2, pillarXs: Object.freeze([-10, -6, -2, 2, 6, 10]),
});

export const PLAZA = Object.freeze({ x: 0, z: -4, radius: 7.5 });
export const WELL = Object.freeze({ x: 0, z: -4, radius: 1.1 });

// Houses face the plaza: `facing` is the yaw of their front (0 = toward +z, the camera).
export const HOUSES = Object.freeze([
  { x: -16, z: -12, width: 7, depth: 5, facing: Math.PI / 2 },
  { x: -16, z: -1, width: 7, depth: 5, facing: Math.PI / 2 },
  { x: -10, z: 8, width: 5, depth: 4, facing: 0 },
  { x: 16, z: -12, width: 7, depth: 5, facing: -Math.PI / 2 },
  { x: 16, z: -1, width: 7, depth: 5, facing: -Math.PI / 2 },
  { x: 10, z: 8, width: 5, depth: 4, facing: 0 },
  // An outer ring of houses toward the fence, with alleys between them.
  { x: -26, z: -6, width: 6, depth: 4, facing: Math.PI / 2 },
  { x: 26, z: -6, width: 6, depth: 4, facing: -Math.PI / 2 },
].map(Object.freeze));
export const HOUSE_STYLE = Object.freeze({ wallHeight: 3, roofHeight: 1.8, roofOverhang: 0.6 });

// A stream across the south of the village; only the bridges cross it.
export const STREAM = Object.freeze({ z: 14, halfWidth: 1.6 });
export const BRIDGES = Object.freeze([Object.freeze({ x: 0, halfWidth: 2.2 }), Object.freeze({ x: 21, halfWidth: 1.8 })]);

export const TORII = Object.freeze({ x: 0, z: 21, halfSpan: 2.6, height: 4.2 });

export const TREES = Object.freeze([
  { x: -9, z: -6, kind: 'cherry' }, { x: 9, z: -2, kind: 'cherry' },
  { x: -27, z: 10, kind: 'pine' }, { x: 27, z: 9, kind: 'pine' },
  { x: -14, z: 20, kind: 'cherry' }, { x: 15, z: 21, kind: 'pine' },
  { x: -15, z: -18, kind: 'pine' }, { x: 15, z: -18, kind: 'pine' },
].map(Object.freeze));

// Bamboo fills the two north corners: [centerX, centerZ, halfX, halfZ].
export const BAMBOO_GROVES = Object.freeze([
  Object.freeze([-27, -24, 4, 4]), Object.freeze([27, -24, 4, 4]),
]);

export const STONE_LANTERNS = Object.freeze([
  { x: -3, z: -15 }, { x: 3, z: -15 }, { x: -3, z: 10.5 }, { x: 3, z: 10.5 },
  // Four around the plaza, so the heart of the village glows.
  { x: -6, z: -9.5 }, { x: 6, z: -9.5 }, { x: -6, z: 1.5 }, { x: 6, z: 1.5 },
].map(Object.freeze));

/** Where the samurai stands when a run starts: the south edge of the plaza. */
export const START = Object.freeze({ x: 0, z: 4 });

function houseBox({ x, z, width, depth, facing }) {
  const sideways = Math.abs(Math.sin(facing)) > 0.5;
  return box(x, z, (sideways ? depth : width) / 2, (sideways ? width : depth) / 2);
}

/** The stream as boxes, cut open wherever a bridge crosses. */
function streamBoxes() {
  const crossings = [...BRIDGES].sort((a, b) => a.x - b.x);
  const boxes = [];
  let fromX = BOUNDS.minX - 1;
  for (const { x, halfWidth } of [...crossings, { x: BOUNDS.maxX + 1 + 1e-6, halfWidth: 0 }]) {
    const toX = x - halfWidth;
    if (toX > fromX) boxes.push(box((fromX + toX) / 2, STREAM.z, (toX - fromX) / 2, STREAM.halfWidth));
    fromX = x + halfWidth;
  }
  return boxes;
}

export const OBSTACLES = Object.freeze([
  // The hall and its porch block walking as one box.
  box(0, HALL.centerZ + HALL.porchDepth / 2, HALL.width / 2, HALL.depth / 2 + HALL.porchDepth / 2),
  box(WELL.x, WELL.z, WELL.radius, WELL.radius),
  ...HOUSES.map(houseBox),
  ...streamBoxes(),
  ...BAMBOO_GROVES.map(([x, z, halfX, halfZ]) => box(x, z, halfX, halfZ)),
  ...[-1, 1].map((side) => box(TORII.x + side * TORII.halfSpan, TORII.z, 0.3, 0.3)),
  ...TREES.map(({ x, z }) => box(x, z, 0.4, 0.4)),
  ...STONE_LANTERNS.map(({ x, z }) => box(x, z, 0.3, 0.3)),
]);
