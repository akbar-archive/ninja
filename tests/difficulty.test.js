import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waveDifficulty } from '../src/rules/difficulty.js';

test('every level spans two waves with identical difficulty', () => {
  for (const first of [1, 3, 5, 11]) {
    assert.deepEqual(waveDifficulty(first), waveDifficulty(first + 1));
    assert.equal(waveDifficulty(first).level, (first + 1) / 2);
  }
});

test('level 1 is three goblins at base pace', () => {
  assert.deepEqual(waveDifficulty(1), {
    level: 1, goblins: 3, trolls: 0, archers: 0, speedScale: 1, attackTimeScale: 1, staggerSeconds: 0.9,
  });
});

test('each level is strictly harder than the one before', () => {
  for (let wave = 1; wave <= 19; wave += 2) {
    const now = waveDifficulty(wave);
    const next = waveDifficulty(wave + 2);
    assert.ok(next.goblins + next.trolls > now.goblins + now.trolls, `more enemies after wave ${wave}`);
    assert.ok(next.speedScale >= now.speedScale);
    assert.ok(next.attackTimeScale <= now.attackTimeScale);
    assert.ok(next.staggerSeconds <= now.staggerSeconds);
  }
});

test('pace stops tightening at its limits so late waves stay fair', () => {
  const late = waveDifficulty(99);
  assert.equal(late.speedScale, 1.5);
  assert.equal(late.attackTimeScale, 0.6);
  assert.equal(late.staggerSeconds, 0.35);
});

test('rejects invalid waves', () => {
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => waveDifficulty(bad), RangeError);
});

test('archers join from level 2, one more each level, at most 4', () => {
  const archersAtLevel = (level) => waveDifficulty(level * 2).archers;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(archersAtLevel), [0, 1, 2, 3, 4, 4, 4]);
});
