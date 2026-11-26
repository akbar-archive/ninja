import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Footsteps } from '../src/rules/Footsteps.js';

const SPEC = { stepLength: 1.5, maxMove: 1 };

/** Walks `steps` updates of `each` along x, counting the feet that come down. */
function walk(footsteps, { steps, each, onFoot = true, from = 0 }) {
  let down = 0;
  for (let i = 1; i <= steps; i++) if (footsteps.update({ x: from + i * each, z: 0 }, onFoot)) down++;
  return down;
}

test('a foot comes down every step length walked, whatever the frame size', () => {
  const fine = new Footsteps(SPEC);
  fine.reset({ x: 0, z: 0 });
  assert.equal(walk(fine, { steps: 600, each: 0.01 }), 4);
  const coarse = new Footsteps(SPEC);
  coarse.reset({ x: 0, z: 0 });
  assert.equal(walk(coarse, { steps: 20, each: 0.3 }), 4);
});

test('no steps while off his feet (dashing) or standing still', () => {
  const footsteps = new Footsteps(SPEC);
  footsteps.reset({ x: 0, z: 0 });
  assert.equal(walk(footsteps, { steps: 100, each: 0.1, onFoot: false }), 0);
  assert.equal(walk(footsteps, { steps: 100, each: 0, from: 10 }), 0);
});

test('a blink (a jump farther than maxMove in one update) makes no step', () => {
  const footsteps = new Footsteps(SPEC);
  footsteps.reset({ x: 0, z: 0 });
  assert.equal(footsteps.update({ x: 9, z: 0 }, true), false);
  assert.equal(walk(footsteps, { steps: 10, each: 0.1, from: 9 }), 0, 'and the stride starts afresh after it');
});
