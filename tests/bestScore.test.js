import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BestScore } from '../src/game/BestScore.js';

const memoryStorage = (initial = {}) => {
  const items = { ...initial };
  return { getItem: (key) => items[key] ?? null, setItem: (key, value) => { items[key] = value; }, items };
};

test('starts empty and records the first run', () => {
  const best = new BestScore(memoryStorage());
  assert.equal(best.best, null);
  assert.equal(best.submit({ wave: 3, defeated: 9 }), true);
  assert.deepEqual(best.best, { wave: 3, defeated: 9 });
});

test('a further wave beats more kills; ties on wave compare kills', () => {
  const best = new BestScore(memoryStorage());
  best.submit({ wave: 3, defeated: 9 });
  assert.equal(best.submit({ wave: 2, defeated: 50 }), false);
  assert.equal(best.submit({ wave: 3, defeated: 10 }), true);
  assert.equal(best.submit({ wave: 4, defeated: 1 }), true);
  assert.deepEqual(best.best, { wave: 4, defeated: 1 });
});

test('survives a reload through storage', () => {
  const storage = memoryStorage();
  new BestScore(storage).submit({ wave: 5, defeated: 20 });
  assert.deepEqual(new BestScore(storage).best, { wave: 5, defeated: 20 });
});

test('ignores corrupt stored data', () => {
  assert.equal(new BestScore(memoryStorage({ 'ascii-samurai.best': '{nope' })).best, null);
  assert.equal(new BestScore(memoryStorage({ 'ascii-samurai.best': '{"wave":"x"}' })).best, null);
});
