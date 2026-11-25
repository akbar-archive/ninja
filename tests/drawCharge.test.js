import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DrawCharge } from '../src/rules/DrawCharge.js';

const hold = (charge, seconds, held = true, canStart = true) => {
  let fired = false;
  for (let t = 0; t < seconds - 1e-9; t += 0.05) fired = charge.update(0.05, held, canStart) || fired;
  return fired;
};

test('holding starts the stance and arms it after the charge time', () => {
  const charge = new DrawCharge(0.4);
  hold(charge, 0.2);
  assert.equal(charge.isCharging, true);
  assert.equal(charge.isArmed, false);
  assert.ok(charge.progress > 0.4 && charge.progress < 0.6);
  hold(charge, 0.25);
  assert.equal(charge.isArmed, true);
  assert.equal(charge.progress, 1);
});

test('letting go once armed fires exactly once', () => {
  const charge = new DrawCharge(0.4);
  hold(charge, 0.5);
  assert.equal(charge.update(0.05, false, true), true);
  assert.equal(charge.isCharging, false);
  assert.equal(charge.update(0.05, false, true), false);
});

test('letting go too early cancels without firing', () => {
  const charge = new DrawCharge(0.4);
  hold(charge, 0.2);
  assert.equal(charge.update(0.05, false, true), false);
  assert.equal(charge.isCharging, false);
});

test('does not start while something else blocks it, and starts once it is clear', () => {
  const charge = new DrawCharge(0.4);
  hold(charge, 0.3, true, false);
  assert.equal(charge.isCharging, false);
  hold(charge, 0.05, true, true);
  assert.equal(charge.isCharging, true);
});

test('cancel drops the stance', () => {
  const charge = new DrawCharge(0.4);
  hold(charge, 0.5);
  charge.cancel();
  assert.equal(charge.isCharging, false);
  assert.equal(charge.update(0.05, false, true), false);
});
