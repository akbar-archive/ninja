import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceToFit } from '../src/render/cameraMath.js';

const fov = (35 * Math.PI) / 180;

test('wider screens need no extra distance', () => {
  assert.ok(Math.abs(distanceToFit(8, fov, 16 / 9) - 8 / Math.tan(fov / 2)) < 1e-9);
});

test('portrait screens pull the camera back by the aspect', () => {
  assert.ok(Math.abs(distanceToFit(8, fov, 0.5) - 8 / (Math.tan(fov / 2) * 0.5)) < 1e-9);
});
