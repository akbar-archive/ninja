import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleTowards, distanceToSegment, isInSlashArc, turnTowards } from '../src/rules/geometry.js';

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

test('turnTowards steps toward the target by at most maxStep', () => {
  assert.equal(turnTowards(0, 1, 0.25), 0.25);
  assert.equal(turnTowards(0, 0.1, 0.25), 0.1);
});
test('turnTowards takes the short way across the PI seam', () => {
  const next = turnTowards(Math.PI - 0.1, -Math.PI + 0.1, 0.05);
  assert.ok(Math.abs(next - (Math.PI - 0.05)) < 1e-9);
});

test('distanceToSegment measures to the nearest point of the segment', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 10, z: 0 };
  assert.equal(distanceToSegment({ x: 5, z: 2 }, a, b), 2);
  assert.equal(distanceToSegment({ x: -3, z: 4 }, a, b), 5);
  assert.equal(distanceToSegment({ x: 13, z: 0 }, a, b), 3);
  assert.equal(distanceToSegment({ x: 1, z: 1 }, a, a), Math.SQRT2);
});
