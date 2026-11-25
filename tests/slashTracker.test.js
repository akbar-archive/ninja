import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlashTracker } from '../src/rules/SlashTracker.js';

test('hits each target once per swing', () => {
  const tracker = new SlashTracker();
  const dog = {};
  const soldier = {};
  tracker.begin();
  assert.equal(tracker.tryHit(dog), true);
  assert.equal(tracker.tryHit(dog), false);
  assert.equal(tracker.tryHit(soldier), true);
  tracker.begin();
  assert.equal(tracker.tryHit(dog), true);
});

test('no hits before the first swing begins', () => assert.equal(new SlashTracker().tryHit({}), false));
