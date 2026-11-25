import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IntervalEmitter } from '../src/rules/IntervalEmitter.js';

test('fires at once when switched on', () => {
  const emitter = new IntervalEmitter(0.03);
  assert.equal(emitter.update(0.001, true), true);
});

test('then fires once per interval while it stays on', () => {
  const emitter = new IntervalEmitter(0.03);
  emitter.update(0.01, true);
  const fired = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01].map((dt) => emitter.update(dt, true));
  assert.deepEqual(fired, [false, false, true, false, false, true]);
});

test('never fires while off, and starts over when switched on again', () => {
  const emitter = new IntervalEmitter(0.03);
  emitter.update(0.01, true);
  assert.equal(emitter.update(0.5, false), false);
  assert.equal(emitter.update(0.01, true), true);
});

test('rejects an interval that is not positive', () => {
  assert.throws(() => new IntervalEmitter(0), RangeError);
});
