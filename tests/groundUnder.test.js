import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundUnder } from '../src/world/groundUnder.js';
import { BRIDGES, PLAZA, STREAM } from '../src/world/layout.js';
import { isGrassGround } from '../src/world/grassSpots.js';

test('the bridges are wood', () => {
  for (const bridge of BRIDGES) assert.equal(groundUnder(bridge.x, STREAM.z), 'wood');
});

test('the plaza flagstones and the gravel paths are stone', () => {
  assert.equal(groundUnder(PLAZA.x + 3, PLAZA.z), 'stone');
  assert.equal(groundUnder(0, 8), 'stone', 'the path from the plaza to the torii');
});

test('the south field is grass, and so is every spot grass grows', () => {
  assert.equal(groundUnder(-20, 24), 'grass');
  for (let x = -40; x <= 40; x += 7) {
    for (let z = -30; z <= 26; z += 5) {
      if (isGrassGround(x, z)) assert.equal(groundUnder(x, z), 'grass', `${x}, ${z}`);
    }
  }
});

test('bare ground elsewhere is earth', () => {
  const bare = [];
  for (let x = -40; x <= 40; x += 3) {
    for (let z = -30; z <= 10; z += 3) {
      if (!isGrassGround(x, z) && groundUnder(x, z) === 'earth') bare.push({ x, z });
    }
  }
  assert.ok(bare.length > 0, 'some earth between the meadows');
});
