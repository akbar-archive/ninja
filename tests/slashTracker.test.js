import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlashTracker } from '../src/rules/SlashTracker.js';

test('hits each target once per swing', () => {
  const tracker = new SlashTracker();
  const troll = {};
  const goblin = {};
  tracker.begin();
  assert.equal(tracker.tryHit(troll), true);
  assert.equal(tracker.tryHit(troll), false);
  assert.equal(tracker.tryHit(goblin), true);
  tracker.begin();
  assert.equal(tracker.tryHit(troll), true);
});

test('no hits before the first swing begins', () => assert.equal(new SlashTracker().tryHit({}), false));
