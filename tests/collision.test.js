import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constrainCircle } from '../src/rules/collision.js';

const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

test('clamps inside bounds by radius', () => {
  const p = { x: 12, z: -12 };
  constrainCircle(p, 0.5, bounds, []);
  assert.deepEqual(p, { x: 9.5, z: -9.5 });
});

test('pushes a circle touching a box face out to radius', () => {
  const p = { x: 1.2, z: 0 };
  constrainCircle(p, 0.5, bounds, [box]);
  assert.ok(Math.abs(p.x - 1.5) < 1e-9);
  assert.equal(p.z, 0);
});

test('ejects a centre inside a box through the nearest face', () => {
  const p = { x: 0.1, z: 0.9 };
  constrainCircle(p, 0.5, bounds, [box]);
  assert.ok(Math.abs(p.z - 1.5) < 1e-9);
});

test('leaves a free point untouched', () => {
  const p = { x: 5, z: 5 };
  constrainCircle(p, 0.5, bounds, [box]);
  assert.deepEqual(p, { x: 5, z: 5 });
});
