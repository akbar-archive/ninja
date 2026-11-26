import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constrainCircle, isBlocked, pushApart } from '../src/rules/collision.js';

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

test('pushApart moves only the second circle when it takes the whole share', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 1, z: 0 };
  pushApart(a, b, 1.5, 1);
  assert.deepEqual(a, { x: 0, z: 0 });
  assert.ok(Math.abs(b.x - 1.5) < 1e-9);
});

test('pushApart with no share for the second circle moves only the first', () => {
  // The ninja walking or dashing into a troll must stop against it, not shove it away.
  const ninja = { x: 0, z: 0 };
  const troll = { x: 1, z: 0 };
  pushApart(ninja, troll, 1.3, 0);
  assert.deepEqual(troll, { x: 1, z: 0 });
  assert.ok(Math.abs(ninja.x - -0.3) < 1e-9);
});

test('pushApart leaves circles that do not overlap', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 2, z: 0 };
  pushApart(a, b, 1.5, 0.5);
  assert.deepEqual([a, b], [{ x: 0, z: 0 }, { x: 2, z: 0 }]);
});

test('isBlocked: outside the bounds or inside a box', () => {
  assert.equal(isBlocked({ x: 0, z: 0 }, bounds, [box]), true);
  assert.equal(isBlocked({ x: 5, z: 5 }, bounds, [box]), false);
  assert.equal(isBlocked({ x: 11, z: 0 }, bounds, [box]), true);
});
