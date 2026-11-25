import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDS, BRIDGES, HOUSES, PAGODA, STREAM, WELL } from '../src/world/layout.js';
import { miniMapCellOf, miniMapTerrain } from '../src/world/miniMapTerrain.js';

const terrain = miniMapTerrain();
const at = (x, z) => {
  const { col, row } = miniMapCellOf(x, z);
  return terrain[row][col];
};

test('every row is the same width', () => {
  assert.ok(terrain.length > 10);
  assert.ok(terrain.every((row) => row.length === terrain[0].length));
});

test('houses are solid, the stream is water and the bridges cross it', () => {
  assert.equal(at(HOUSES[0].x, HOUSES[0].z), '#');
  assert.equal(at(-12, STREAM.z), '~');
  for (const bridge of BRIDGES) assert.equal(at(bridge.x, STREAM.z), '=');
  assert.equal(at(WELL.x, WELL.z), 'o');
  assert.equal(at(PAGODA.x, PAGODA.z), '#');
});

test('the village is framed on the fenced sides and open to the south', () => {
  assert.equal(terrain[0][0], '+');
  assert.equal(terrain[0][5], '-');
  assert.equal(terrain[5][0], '|');
  assert.ok(!terrain.at(-1).includes('-'));
});

test('positions outside the village have no cell', () => {
  assert.equal(miniMapCellOf(500, 0), null);
  assert.deepEqual(miniMapCellOf(BOUNDS.minX + 0.1, BOUNDS.minZ + 0.1), { col: 0, row: 0 });
});
