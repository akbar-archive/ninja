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

test('a dash counts as recent for a short grace after it ends', () => {
  const dash = new Dash(TUNING);
  assert.equal(dash.isRecent(0.15), false);
  dash.tryStart();
  run(dash, 0.25);
  assert.equal(dash.isActive, false);
  assert.equal(dash.isRecent(0.15), true);
  run(dash, 0.15);
  assert.equal(dash.isRecent(0.15), false);
});
