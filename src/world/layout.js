// The village as pure data, shared by the scene builder (what you see), collision (where you can walk)
// and navigation (how enemies get around), so they can never drift apart.
// North is -z (away from the camera). Rough plan:
//
//            sakura                       sakura
//   PAGODA  bamboo   [====== TEMPLE ======]   bamboo   house
//   sakura           lantern  path  lantern            house   (east street)
//   thatch    house  house    ( PLAZA )    house  house  house
//   thatch    sakura         (  well  )          sakura
//   ~~ =bridge= ~~~~~ stream ~~~~ =bridge= ~~~~~ =bridge= ~~~~~
//                               torii

export const BOUNDS = Object.freeze({ minX: -48, maxX: 48, minZ: -38, maxZ: 28 });

const box = (centerX, centerZ, halfX, halfZ) =>
  Object.freeze({ minX: centerX - halfX, maxX: centerX + halfX, minZ: centerZ - halfZ, maxZ: centerZ + halfZ });

export const HALL = Object.freeze({
  centerZ: -22, width: 22, depth: 7, wallHeight: 5, windowXs: Object.freeze([-8, -4, 4, 8]),
  porchDepth: 1.2, pillarXs: Object.freeze([-10, -6, -2, 2, 6, 10]),
});

// A five-storey pagoda in the west precinct: each storey narrower than the one below, under its own wide roof.
export const PAGODA = Object.freeze({
  x: -39, z: -24, platform: 7.2, base: 4.6, tiers: 5, shrink: 0.84, tierHeight: 2.7, overhang: 1.6, spire: 4.5,
});

export const PLAZA = Object.freeze({ x: 0, z: -4, radius: 7.5 });
export const WELL = Object.freeze({ x: 0, z: -4, radius: 1.1 });

// Houses face the plaza or their street: `facing` is the yaw of their front (0 = toward +z, the camera).
// Townhouses near the plaza have dark tile roofs; farmhouses toward the edges have steep thatch.
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
export const HOUSES = Object.freeze([
  { x: -16, z: -12, width: 7, depth: 5, facing: EAST, roof: 'tile' },
  { x: -16, z: -1, width: 7, depth: 5, facing: EAST, roof: 'tile' },
  { x: -10, z: 8, width: 5, depth: 4, facing: 0, roof: 'tile' },
  { x: 16, z: -12, width: 7, depth: 5, facing: WEST, roof: 'tile' },
  { x: 16, z: -1, width: 7, depth: 5, facing: WEST, roof: 'tile' },
  { x: 10, z: 8, width: 5, depth: 4, facing: 0, roof: 'tile' },
  // An outer ring of houses toward the fence, with alleys between them.
  { x: -26, z: -6, width: 6, depth: 4, facing: EAST, roof: 'thatch' },
  { x: 26, z: -6, width: 6, depth: 4, facing: WEST, roof: 'thatch' },
  // The west farmhouses, below the pagoda.
  { x: -40, z: -3, width: 6, depth: 4.5, facing: EAST, roof: 'thatch' },
  { x: -40, z: 6, width: 6, depth: 4.5, facing: EAST, roof: 'thatch' },
  // The east street of townhouses.
  { x: 40, z: -28, width: 7, depth: 5, facing: WEST, roof: 'tile' },
  { x: 40, z: -18, width: 7, depth: 5, facing: WEST, roof: 'tile' },
  { x: 40, z: -6, width: 7, depth: 5, facing: WEST, roof: 'tile' },
].map(Object.freeze));
// Walls stand on a stone footing `base` high; `wallHeight` is the top of the walls.
export const HOUSE_STYLE = Object.freeze({ wallHeight: 3, base: 0.35 });

// A stream across the south of the village; only the bridges cross it.
export const STREAM = Object.freeze({ z: 14, halfWidth: 1.6 });
export const BRIDGES = Object.freeze([
  Object.freeze({ x: 0, halfWidth: 2.2 }), Object.freeze({ x: 21, halfWidth: 1.8 }), Object.freeze({ x: -36, halfWidth: 1.8 }),
]);

export const TORII = Object.freeze({ x: 0, z: 21, halfSpan: 2.6, height: 4.2 });

// Every tree is a sakura (world/sakura.js): grand ones mark the plaza, the temple and the south field;
// small ones fill the precincts and streets.
export const TREES = Object.freeze([
  { x: -9, z: -6, kind: 'grand' }, { x: 9, z: -2, kind: 'grand' },
  { x: -27, z: 10, kind: 'small' }, { x: 27, z: 9, kind: 'small' },
  { x: -14, z: 20, kind: 'grand' }, { x: 15, z: 21, kind: 'small' },
  { x: -15, z: -18, kind: 'small' }, { x: 15, z: -18, kind: 'small' },
  // Behind the temple.
  { x: -17, z: -32, kind: 'grand' }, { x: 17, z: -32, kind: 'grand' },
  // Round the pagoda precinct and the east street.
  { x: -45, z: -14, kind: 'small' }, { x: -33, z: -32, kind: 'small' }, { x: -46, z: 2, kind: 'small' },
  { x: 46, z: -12, kind: 'small' }, { x: 31.5, z: -33, kind: 'small' }, { x: 32, z: 22, kind: 'small' },
  { x: -30, z: 22, kind: 'small' }, { x: 45, z: 4, kind: 'small' },
].map(Object.freeze));

// Bamboo fills the two north corners: [centerX, centerZ, halfX, halfZ].
export const BAMBOO_GROVES = Object.freeze([
  Object.freeze([-27, -24, 4, 4]), Object.freeze([27, -24, 4, 4]),
]);

export const STONE_LANTERNS = Object.freeze([
  { x: -3, z: -15 }, { x: 3, z: -15 }, { x: -3, z: 10.5 }, { x: 3, z: 10.5 },
  // Four around the plaza, so the heart of the village glows.
  { x: -6, z: -9.5 }, { x: 6, z: -9.5 }, { x: -6, z: 1.5 }, { x: 6, z: 1.5 },
  // The approach to the pagoda, and the west bridge.
  { x: -41.5, z: -16.5 }, { x: -36.5, z: -16.5 }, { x: -38.5, z: 10.5 }, { x: -33.5, z: 10.5 },
].map(Object.freeze));

/** Where the ninja stands when a run starts: the south edge of the plaza. */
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
  box(PAGODA.x, PAGODA.z, PAGODA.platform / 2, PAGODA.platform / 2),
  ...HOUSES.map(houseBox),
  ...streamBoxes(),
  ...[-1, 1].map((side) => box(TORII.x + side * TORII.halfSpan, TORII.z, 0.3, 0.3)),
  ...TREES.map(({ x, z }) => box(x, z, 0.4, 0.4)),
  ...STONE_LANTERNS.map(({ x, z }) => box(x, z, 0.3, 0.3)),
]);

const PATH_WIDTH = 3;
const LANE_WIDTH = PATH_WIDTH * 0.8;
const path = (x, fromZ, toZ, width) => box(x, (fromZ + toZ) / 2, width / 2, (toZ - fromZ) / 2);
const BRIDGE_LANDING_Z = STREAM.z - STREAM.halfWidth;

/** Walkable earth paths, drawn on the ground and kept clear of grass. */
export const PATHS = Object.freeze([
  // The main way: temple, plaza, torii.
  path(0, HALL.centerZ + HALL.depth / 2 + HALL.porchDepth, PLAZA.z - PLAZA.radius, PATH_WIDTH),
  path(0, PLAZA.z + PLAZA.radius, TORII.z + 2, PATH_WIDTH),
  // Side lanes: to the east and west bridges, up to the pagoda, and along the east street.
  path(BRIDGES[1].x, BRIDGE_LANDING_Z - 12, BRIDGE_LANDING_Z, LANE_WIDTH),
  path(BRIDGES[2].x, BRIDGE_LANDING_Z - 10, BRIDGE_LANDING_Z, LANE_WIDTH),
  path(PAGODA.x, PAGODA.z + PAGODA.platform / 2, PAGODA.z + PAGODA.platform / 2 + 9, PATH_WIDTH),
  path(34.5, BOUNDS.minZ + 3, 2, LANE_WIDTH),
]);
