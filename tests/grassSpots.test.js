import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grassSpots, isGrassGround } from '../src/world/grassSpots.js';
import { OBSTACLES, PATHS, PLAZA, STREAM } from '../src/world/layout.js';
import { createRandom } from '../src/rules/random.js';

const inside = (box, { x, z }) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
const spots = grassSpots(4000, createRandom(7));

test('fills the requested number of tufts', () => {
  assert.equal(spots.length, 4000);
});

test('no tuft grows inside a building, tree, path, the plaza or the stream', () => {
  for (const spot of spots) {
    assert.ok(!OBSTACLES.some((box) => inside(box, spot)), `in an obstacle: ${JSON.stringify(spot)}`);
    assert.ok(!PATHS.some((box) => inside(box, spot)), `on a path: ${JSON.stringify(spot)}`);
    assert.ok(Math.hypot(spot.x - PLAZA.x, spot.z - PLAZA.z) > PLAZA.radius, `on the plaza: ${JSON.stringify(spot)}`);
    assert.ok(Math.abs(spot.z - STREAM.z) > STREAM.halfWidth, `in the stream: ${JSON.stringify(spot)}`);
  }
});

test('the open field south of the stream is grass, the main path through it is not', () => {
  assert.ok(isGrassGround(10, STREAM.z + 6));
  assert.ok(!isGrassGround(0, STREAM.z + 6));
});

test('grass grows on both sides of the stream', () => {
  assert.ok(spots.some((spot) => spot.z < STREAM.z));
  assert.ok(spots.some((spot) => spot.z > STREAM.z));
});
