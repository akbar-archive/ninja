import { BAMBOO_GROVES, BOUNDS, BRIDGES, OBSTACLES, PLAZA, STREAM, TORII, TREES, WELL } from './layout.js';

// The village as a small grid of letters for the mini map, north (-z) at the top.
// Pure data built from layout.js, so the map always matches the world.

// World units per map letter.
// 2.5 keeps the wide village about as many letters across as the old one, so the map stays small.
const MINI_MAP_CELL = 2.5;

const COLUMNS = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / MINI_MAP_CELL);
const ROWS = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / MINI_MAP_CELL);
const GLYPH = Object.freeze({
  ground: ' ', plaza: ':', building: '#', water: '~', bridge: '=', bamboo: 'i', tree: '*', well: 'o', torii: 'n',
  corner: '+', fenceTop: '-', fenceSide: '|',
});

/** The map cell holding a world position, or null outside the village. */
export function miniMapCellOf(x, z) {
  const col = Math.floor((x - BOUNDS.minX) / MINI_MAP_CELL);
  const row = Math.floor((z - BOUNDS.minZ) / MINI_MAP_CELL);
  if (col < 0 || row < 0 || col >= COLUMNS || row >= ROWS) return null;
  return { col, row };
}

/** @returns {string[]} one string per row, all COLUMNS letters wide */
export function miniMapTerrain() {
  const grid = Array.from({ length: ROWS }, () => Array(COLUMNS).fill(GLYPH.ground));
  const paint = (glyph, covers) => {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLUMNS; col++) {
        const x = BOUNDS.minX + (col + 0.5) * MINI_MAP_CELL;
        const z = BOUNDS.minZ + (row + 0.5) * MINI_MAP_CELL;
        if (covers(x, z)) grid[row][col] = glyph;
      }
    }
  };
  const mark = (glyph, { x, z }) => {
    const cell = miniMapCellOf(x, z);
    if (cell) grid[cell.row][cell.col] = glyph;
  };
  const inside = (box, x, z) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;

  paint(GLYPH.plaza, (x, z) => Math.hypot(x - PLAZA.x, z - PLAZA.z) <= PLAZA.radius);
  paint(GLYPH.water, (_, z) => Math.abs(z - STREAM.z) <= STREAM.halfWidth);
  paint(GLYPH.bridge, (x, z) => Math.abs(z - STREAM.z) <= STREAM.halfWidth
    && BRIDGES.some((bridge) => Math.abs(x - bridge.x) <= bridge.halfWidth));
  paint(GLYPH.bamboo, (x, z) => BAMBOO_GROVES.some(([cx, cz, halfX, halfZ]) =>
    Math.abs(x - cx) <= halfX && Math.abs(z - cz) <= halfZ));
  // Buildings are the big obstacles: the hall and the houses (trees, lanterns and the stream are drawn apart).
  const buildings = OBSTACLES.filter((box) => box.maxX - box.minX >= 3 && box.maxZ - box.minZ >= 3
    && !(box.minZ >= STREAM.z - STREAM.halfWidth && box.maxZ <= STREAM.z + STREAM.halfWidth)
    && !BAMBOO_GROVES.some(([cx, cz]) => inside(box, cx, cz)));
  paint(GLYPH.building, (x, z) => buildings.some((box) => inside(box, x, z)));
  for (const tree of TREES) mark(GLYPH.tree, tree);
  mark(GLYPH.well, WELL);
  mark(GLYPH.torii, TORII);

  for (let col = 0; col < COLUMNS; col++) grid[0][col] = GLYPH.fenceTop;
  // The fence stops at the stream: the field to the south is open.
  for (let row = 0; row < ROWS && BOUNDS.minZ + (row + 1) * MINI_MAP_CELL <= STREAM.z - STREAM.halfWidth; row++) {
    grid[row][0] = grid[row][COLUMNS - 1] = row === 0 ? GLYPH.corner : GLYPH.fenceSide;
  }
  return grid.map((row) => row.join(''));
}
