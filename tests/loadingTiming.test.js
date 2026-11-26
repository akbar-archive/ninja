import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaseProgress, loadingDismissal } from '../src/rules/loadingTiming.js';

const timing = { appearAfterMs: 350, minVisibleMs: 700 };

test('a fast load never shows the loader contents and leaves at once', () => {
  assert.deepEqual(loadingDismissal(200, timing), { waitMs: 0, shown: false });
});

test('a load that just crossed the threshold keeps the loader up long enough not to blink', () => {
  assert.deepEqual(loadingDismissal(400, timing), { waitMs: 650, shown: true });
});

test('a slow load leaves as soon as it is ready', () => {
  assert.deepEqual(loadingDismissal(3000, timing), { waitMs: 0, shown: true });
});

test('shown progress moves toward a jump smoothly instead of leaping', () => {
  const next = chaseProgress(0.2, 0.8, 1 / 60);
  assert.ok(next > 0.2 && next < 0.3, `moved to ${next}`);
});

test('shown progress reaches its target and never passes it', () => {
  let shown = 0.2;
  for (let i = 0; i < 600; i++) shown = chaseProgress(shown, 0.8, 1 / 60);
  assert.equal(shown, 0.8);
  assert.equal(chaseProgress(0.9, 0.8, 1 / 60), 0.8);
});
