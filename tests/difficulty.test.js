import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBossWave, waveDifficulty } from '../src/rules/difficulty.js';

test('every level spans two waves with identical difficulty', () => {
  for (const first of [1, 3, 7, 11]) {
    assert.deepEqual(waveDifficulty(first), waveDifficulty(first + 1));
    assert.equal(waveDifficulty(first).level, (first + 1) / 2);
  }
});

test('level 1 is three goblins at base pace', () => {
  assert.deepEqual(waveDifficulty(1), {
    level: 1, goblins: 3, trolls: 0, archers: 0, bosses: 0, bossHits: 0, speedScale: 1, attackTimeScale: 1, staggerSeconds: 0.9,
  });
});

test('each level is strictly harder than the one before', () => {
  for (let wave = 1; wave <= 19; wave += 2) {
    if (isBossWave(wave) || isBossWave(wave + 2)) continue;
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
  // One wave of each of levels 1-6 and 9, avoiding the boss waves.
  const archers = [1, 3, 6, 7, 9, 11, 17].map((wave) => waveDifficulty(wave).archers);
  assert.deepEqual(archers, [0, 1, 2, 3, 4, 4, 4]);
});

test('every 5th wave is a boss wave, the boss alone at first, then with a growing escort', () => {
  const crowd = (wave) => { const { bosses, goblins, trolls, archers } = waveDifficulty(wave); return [bosses, goblins, trolls, archers]; };
  assert.deepEqual(crowd(5), [1, 0, 0, 0]);
  assert.deepEqual(crowd(10), [1, 4, 1, 0]);
  assert.deepEqual(crowd(15), [1, 5, 2, 0]);
  assert.deepEqual(crowd(20), [1, 6, 3, 2]);
  assert.deepEqual(crowd(25), [2, 7, 4, 3]);
  assert.deepEqual(crowd(40), [2, 10, 7, 4]);
  for (const wave of [1, 4, 6, 9, 11]) assert.equal(waveDifficulty(wave).bosses, 0);
  assert.equal(isBossWave(10), true);
  assert.equal(isBossWave(11), false);
});

test("rolled waves mix their enemies at random, within the level's strength", async () => {
  const { createRandom } = await import('../src/rules/random.js');
  const { rollWave } = await import('../src/rules/difficulty.js');
  const COST = { goblin: 1, troll: 2.5, archer: 1.5 };
  const cost = ({ goblins, trolls, archers }) => goblins * COST.goblin + trolls * COST.troll + archers * COST.archer;
  const crowds = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const wave = rollWave(13, createRandom(seed));
    const mean = waveDifficulty(13);
    assert.ok(Math.abs(cost(wave) - cost(mean)) <= cost(mean) * 0.15 + COST.troll, `seed ${seed}: ${cost(wave)} vs ${cost(mean)}`);
    assert.ok(wave.archers <= 4);
    assert.equal(wave.speedScale, mean.speedScale);
    crowds.add(`${wave.goblins}/${wave.trolls}/${wave.archers}`);
  }
  assert.ok(crowds.size >= 4, `only ${crowds.size} different mixes`);
});

test('rolled waves keep the early ones gentle and the first boss alone', async () => {
  const { createRandom } = await import('../src/rules/random.js');
  const { rollWave } = await import('../src/rules/difficulty.js');
  for (let seed = 1; seed <= 12; seed++) {
    const first = rollWave(1, createRandom(seed));
    assert.equal(first.trolls + first.archers, 0, 'wave 1 is goblins only');
    const boss = rollWave(5, createRandom(seed));
    assert.deepEqual([boss.bosses, boss.goblins, boss.trolls, boss.archers], [1, 0, 0, 0]);
  }
});

test('each boss wave brings a tougher boss, up to a limit', () => {
  assert.deepEqual([5, 10, 15, 20, 25, 50].map((wave) => waveDifficulty(wave).bossHits), [24, 32, 40, 48, 56, 56]);
});
