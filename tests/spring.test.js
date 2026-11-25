import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Spring } from '../src/rules/Spring.js';

const settle = (spring, target, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) spring.update(1 / 60, target);
  return spring.value;
};

test('settles on the target', () => assert.ok(Math.abs(settle(new Spring(), 1, 5) - 1) < 1e-3));
test('lags behind a moving target', () => {
  const spring = new Spring();
  spring.update(1 / 60, 1);
  assert.ok(spring.value > 0 && spring.value < 0.2);
});
test('an underdamped spring overshoots', () => {
  const spring = new Spring({ stiffness: 120, damping: 4 });
  let peak = 0;
  for (let t = 0; t < 1; t += 1 / 60) peak = Math.max(peak, spring.update(1 / 60, 1));
  assert.ok(peak > 1.05);
});
test('reset jumps to a value at rest', () => {
  const spring = new Spring();
  settle(spring, 3, 0.1);
  spring.reset(0);
  assert.equal(spring.value, 0);
  assert.equal(spring.update(1 / 60, 0), 0);
});
test('a long frame stays stable', () => {
  const spring = new Spring({ stiffness: 400, damping: 10 });
  for (let i = 0; i < 20; i++) spring.update(0.25, 1);
  assert.ok(Math.abs(spring.value - 1) < 0.01);
});
test('rejects non-positive stiffness', () => assert.throws(() => new Spring({ stiffness: 0 })));
