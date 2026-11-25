import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeArrowPlacement } from '../src/ui/edgeArrowPlacement.js';

test('on-screen points hide the arrow', () =>
  assert.equal(edgeArrowPlacement({ x: 0.2, y: -0.3 }, false, 0.06).visible, false));

test('off to the right pins to the right edge, pointing right', () => {
  const p = edgeArrowPlacement({ x: 3, y: 0 }, false, 0.06);
  assert.equal(p.visible, true);
  assert.ok(Math.abs(p.x - 0.94) < 1e-9);
  assert.equal(p.y, 0);
  assert.ok(Math.abs(p.angle) < 1e-9);
});

test('diagonal points keep their direction and stay inside the margin', () => {
  const p = edgeArrowPlacement({ x: 4, y: 2 }, false, 0.1);
  assert.ok(Math.abs(p.x - 0.9) < 1e-9);
  assert.ok(Math.abs(p.y - 0.45) < 1e-9);
});

test('points behind the camera flip direction', () => {
  const p = edgeArrowPlacement({ x: 0.5, y: 0 }, true, 0.06);
  assert.equal(p.visible, true);
  assert.ok(p.x < 0);
});
