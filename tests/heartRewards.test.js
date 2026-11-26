import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comboEarnsHeart, drawCutEarnsHeart } from '../src/rules/heartRewards.js';

const rewards = { comboEvery: 10, drawCutKills: 3 };

test('a heart at every tenth kill of a chain, not before', () => {
  assert.equal(comboEarnsHeart(9, rewards), false);
  assert.equal(comboEarnsHeart(10, rewards), true);
  assert.equal(comboEarnsHeart(11, rewards), false);
  assert.equal(comboEarnsHeart(20, rewards), true);
  assert.equal(comboEarnsHeart(0, rewards), false);
});

test('a draw-cut earns a heart only when it fells three or more', () => {
  assert.equal(drawCutEarnsHeart(2, rewards), false);
  assert.equal(drawCutEarnsHeart(3, rewards), true);
  assert.equal(drawCutEarnsHeart(5, rewards), true);
});
