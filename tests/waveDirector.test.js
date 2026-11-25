import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../src/rules/random.js';
import { WaveDirector } from '../src/rules/WaveDirector.js';

function harness() {
  const log = [];
  const director = new WaveDirector({
    random: createRandom(1),
    staggerSeconds: 1,
    breakSeconds: 2,
    maxAlive: 2,
    events: {
      onWaveStart: (wave) => log.push(`start ${wave}`),
      onWaveCleared: (wave) => log.push(`clear ${wave}`),
      onSpawn: (kind) => log.push(kind),
    },
  });
  return { director, log };
}

const soldiersIn = (log) => log.filter((entry) => entry === 'soldier').length;

test('first wave starts after the break', () => {
  const { director, log } = harness();
  director.update(1.9, 0);
  assert.deepEqual(log, []);
  director.update(0.2, 0);
  assert.equal(log[0], 'start 1');
  assert.equal(director.wave, 1);
});

test('spawns are staggered and capped by maxAlive', () => {
  const { director, log } = harness();
  director.update(2.1, 0); // start 1, first spawn
  director.update(1, 1); // second spawn
  director.update(1, 2); // at cap: no spawn
  assert.equal(soldiersIn(log), 2);
  director.update(1, 1); // below cap again: third spawn
  assert.equal(soldiersIn(log), 3);
});

test('wave clears only when all spawned and none alive, then the next wave starts after the break', () => {
  const { director, log } = harness();
  director.update(2.1, 0);
  director.update(1, 1);
  director.update(1, 1); // all 3 spawned
  director.update(0.1, 1);
  assert.ok(!log.includes('clear 1'));
  director.update(0.1, 0);
  assert.ok(log.includes('clear 1'));
  director.update(2.1, 0);
  assert.ok(log.includes('start 2'));
});
