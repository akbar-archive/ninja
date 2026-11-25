import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrailSpacing } from '../src/rules/TrailSpacing.js';

const placed = (spacing, moves) => {
  const backs = [];
  for (const moved of moves) spacing.advance(moved, (back) => backs.push(Number(back.toFixed(6))));
  return backs;
};

test('leaves one copy each time the path grows by the spacing', () => {
  assert.deepEqual(placed(new TrailSpacing(0.3), [0.1, 0.1, 0.1, 0.1]), [0]);
});

test('a long step (a slow frame) gets every copy it covered, spaced along it, oldest first', () => {
  // Each value is how far behind the current point that copy stands: no gaps at a low frame rate.
  assert.deepEqual(placed(new TrailSpacing(0.3), [0.7]), [0.4, 0.1]);
});

test('carries the remainder across steps', () => {
  assert.deepEqual(placed(new TrailSpacing(0.3), [0.2, 0.2, 0.2]), [0.1, 0]);
});

test('reset starts a new trail from nothing', () => {
  const spacing = new TrailSpacing(0.3);
  spacing.advance(0.25, () => {});
  spacing.reset();
  assert.deepEqual(placed(spacing, [0.1]), []);
});

test('rejects a spacing that is not positive', () => {
  assert.throws(() => new TrailSpacing(0), RangeError);
});
