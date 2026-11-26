import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dash } from '../src/rules/Dash.js';

const TUNING = { seconds: 0.2, cooldownSeconds: 0.5 };
const run = (dash, seconds) => { for (let t = 0; t < seconds - 1e-9; t += 0.05) dash.update(0.05); };

test('a fresh dash can start and is active for its duration', () => {
  const dash = new Dash(TUNING);
  assert.equal(dash.tryStart(), true);
  assert.equal(dash.isActive, true);
  run(dash, 0.2);
  assert.equal(dash.isActive, false);
});

test('cannot dash again until the cooldown has passed since the start', () => {
  const dash = new Dash(TUNING);
  dash.tryStart();
  run(dash, 0.3);
  assert.equal(dash.tryStart(), false);
  run(dash, 0.25);
  assert.equal(dash.tryStart(), true);
});

test('reset makes it ready and inactive', () => {
  const dash = new Dash(TUNING);
  dash.tryStart();
  dash.reset();
  assert.equal(dash.isActive, false);
  assert.equal(dash.tryStart(), true);
});

test('rejects a cooldown shorter than the dash', () => {
  assert.throws(() => new Dash({ seconds: 0.5, cooldownSeconds: 0.2 }), /cooldown/);
});

test('with two charges a second dash follows at once, a third waits', () => {
  const dash = new Dash({ ...TUNING, charges: 2 });
  dash.tryStart();
  run(dash, 0.2);
  assert.equal(dash.tryStart(), true);
  run(dash, 0.2);
  assert.equal(dash.tryStart(), false);
});

test('charges come back one per cooldown', () => {
  const dash = new Dash({ ...TUNING, charges: 2 });
  dash.tryStart();
  run(dash, 0.2);
  dash.tryStart();
  run(dash, 0.35);
  assert.equal(dash.tryStart(), true);
  run(dash, 0.2);
  assert.equal(dash.tryStart(), false);
  run(dash, 0.4);
  assert.equal(dash.tryStart(), true);
});

test('cannot start a dash while one is active', () => {
  const dash = new Dash({ ...TUNING, charges: 2 });
  dash.tryStart();
  assert.equal(dash.tryStart(), false);
});

test('a refund lets the next dash start at once', () => {
  const dash = new Dash(TUNING);
  dash.tryStart();
  run(dash, 0.2);
  dash.refund();
  assert.equal(dash.tryStart(), true);
});

test('a refund at full charges does nothing', () => {
  const dash = new Dash(TUNING);
  dash.refund();
  dash.tryStart();
  run(dash, 0.2);
  assert.equal(dash.tryStart(), false);
});
