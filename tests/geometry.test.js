import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleTowards, isInSlashArc, nearestWithin } from '../src/rules/geometry.js';

const arc = (target, facingAngle = 0) =>
  isInSlashArc({ origin: { x: 0, z: 0 }, facingAngle, target, reach: 2, halfAngle: Math.PI / 4 });

test('hits ahead within reach', () => assert.equal(arc({ x: 0, z: 1.5 }), true));
test('misses beyond reach', () => assert.equal(arc({ x: 0, z: 2.5 }), false));
test('misses behind', () => assert.equal(arc({ x: 0, z: -1 }), false));
test('misses outside the arc', () => assert.equal(arc({ x: 1.5, z: 0.2 }), false));
test('respects facing', () => assert.equal(arc({ x: 1.5, z: 0 }, Math.PI / 2), true));
test('wraps across the PI seam', () => assert.equal(arc({ x: -0.1, z: -1.5 }, Math.PI - 0.1), true));
test('target on the origin counts as hit', () => assert.equal(arc({ x: 0, z: 0 }), true));
test('angleTowards +x is PI/2', () => assert.equal(angleTowards({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2));

test('nearestWithin picks the closest in reach', () => {
  const a = { position: { x: 3, z: 0 } };
  const b = { position: { x: 1, z: 1 } };
  const far = { position: { x: 9, z: 0 } };
  assert.equal(nearestWithin({ x: 0, z: 0 }, [a, b, far], 4), b);
});

test('nearestWithin returns null when nothing is in reach', () =>
  assert.equal(nearestWithin({ x: 0, z: 0 }, [{ position: { x: 9, z: 0 } }], 4), null));
