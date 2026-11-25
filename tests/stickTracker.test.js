import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StickTracker } from '../src/input/StickTracker.js';

test('vector follows the drag, capped at length 1, y up', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0.1 });
  s.press(1, 100, 100);
  s.move(1, 200, 100);
  assert.deepEqual(s.vector, { x: 1, y: 0 });
  s.move(1, 100, 75);
  assert.deepEqual(s.vector, { x: 0, y: 0.5 });
});

test('deadzone yields zero', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0.2 });
  s.press(1, 0, 0);
  s.move(1, 5, 0);
  assert.deepEqual(s.vector, { x: 0, y: 0 });
});

test('a second finger cannot hijack or release the stick', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0 });
  s.press(1, 0, 0);
  s.move(1, 50, 0);
  assert.equal(s.press(2, 300, 300), false);
  s.move(2, 0, 400);
  s.release(2);
  assert.deepEqual(s.vector, { x: 1, y: 0 });
  s.release(1);
  assert.deepEqual(s.vector, { x: 0, y: 0 });
  assert.equal(s.origin, null);
});
