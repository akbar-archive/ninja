import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GhostTrail } from '../src/rules/GhostTrail.js';

const STEP = 0.01;
const SPEED = 10;
const create = () => new GhostTrail({ spacing: 1, burstAfterSeconds: 0.3 });

/** Dashes along +z for `seconds`, then stands still for `after`; returns every burst with its time. */
function dash(trail, seconds, after = 1) {
  const position = { x: 0, z: 0 };
  const bursts = [];
  for (let t = 0; t < seconds + after; t += STEP) {
    const dashing = t < seconds;
    if (dashing) position.z += SPEED * STEP;
    for (const burst of trail.update(STEP, position, dashing)) bursts.push({ x: burst.x, z: burst.z, t });
  }
  return bursts;
}

test('a dash of three spacings leaves three ghosts that each burst', () => {
  assert.equal(dash(create(), 0.305).length, 3);
});

test('ghosts sit along the path, one spacing apart', () => {
  const zs = dash(create(), 0.305).map((burst) => Math.round(burst.z));
  assert.deepEqual(zs, [1, 2, 3]);
});

test('each ghost bursts a moment after it was left', () => {
  const [first] = dash(create(), 0.305);
  // Left at 1 unit (0.1 s into the dash), burst 0.3 s later.
  assert.ok(Math.abs(first.t - 0.4) < 0.03, `burst at ${first.t}`);
});

test('standing or walking leaves no ghosts', () => {
  const trail = create();
  const position = { x: 0, z: 0 };
  let bursts = 0;
  for (let t = 0; t < 2; t += STEP) {
    position.z += 5 * STEP;
    bursts += trail.update(STEP, position, false).length;
  }
  assert.equal(bursts, 0);
});

test('reset forgets ghosts waiting to burst', () => {
  const trail = create();
  dash(trail, 0.15, 0);
  trail.reset();
  let bursts = 0;
  for (let t = 0; t < 1; t += STEP) bursts += trail.update(STEP, { x: 0, z: 0 }, false).length;
  assert.equal(bursts, 0);
});
