import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDS, OBSTACLES, START, STREAM } from '../src/world/layout.js';

const overlap = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

test('no two pieces of the village stand inside each other', () => {
  for (let i = 0; i < OBSTACLES.length; i++) {
    for (let j = i + 1; j < OBSTACLES.length; j++) {
      assert.ok(!overlap(OBSTACLES[i], OBSTACLES[j]), `obstacles ${i} and ${j} overlap: ${JSON.stringify([OBSTACLES[i], OBSTACLES[j]])}`);
    }
  }
});

test('everything solid stands inside the village, and the start is clear', () => {
  for (const box of OBSTACLES) {
    // The stream runs on past the fences.
    if (box.minZ === STREAM.z - STREAM.halfWidth && box.maxZ === STREAM.z + STREAM.halfWidth) continue;
    assert.ok(box.minX >= BOUNDS.minX && box.maxX <= BOUNDS.maxX && box.minZ >= BOUNDS.minZ && box.maxZ <= BOUNDS.maxZ,
      `outside the village: ${JSON.stringify(box)}`);
  }
  const start = { minX: START.x - 1, maxX: START.x + 1, minZ: START.z - 1, maxZ: START.z + 1 };
  assert.ok(!OBSTACLES.some((box) => overlap(box, start)));
});
