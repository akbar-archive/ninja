import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roofHeightAt } from '../src/rules/roofShape.js';

const hall = { halfWidth: 10, halfDepth: 5, height: 4, sag: 2, upturn: 0.8, hip: 1 };
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the ridge runs along x at full height', () => {
  assert.ok(near(roofHeightAt(0, 0, hall), 4));
  assert.ok(near(roofHeightAt(4, 0, hall), 4));
});

test('the middle of a long eave sits at the eave line', () => {
  assert.ok(near(roofHeightAt(0, 5, hall), 0));
});

test('the slope is concave: shallow by the eaves, steep toward the ridge', () => {
  const halfway = roofHeightAt(0, 2.5, hall);
  assert.ok(halfway < 2, `halfway up the slope is ${halfway}`);
});

test('the eaves sweep up toward the corners', () => {
  const corner = roofHeightAt(10, 5, hall);
  const midEave = roofHeightAt(0, 5, hall);
  const nearCorner = roofHeightAt(8, 5, hall);
  assert.ok(near(corner, 0.8));
  assert.ok(nearCorner > midEave && nearCorner < corner);
});

test('a square footprint makes a pyramid (pagoda tiers): the peak only at the centre', () => {
  const tier = { halfWidth: 3, halfDepth: 3, height: 1.5, sag: 1.6, upturn: 0.5, hip: 1 };
  assert.ok(near(roofHeightAt(0, 0, tier), 1.5));
  assert.ok(roofHeightAt(1, 0, tier) < 1.5);
});

test('a steeper hip lengthens the ridge (the hip-and-gable look)', () => {
  const gabled = { ...hall, hip: 2 };
  assert.ok(roofHeightAt(7, 0, gabled) > roofHeightAt(7, 0, hall));
});
