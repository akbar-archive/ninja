import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hints } from '../src/game/Hints.js';

const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
};

test('each hint shows on its wave, once', () => {
  const hints = new Hints(memoryStorage());
  assert.equal(hints.forWave(1), null);
  assert.equal(hints.forWave(2), 'drawCut');
  assert.equal(hints.forWave(2), null);
  assert.equal(hints.forWave(3), 'whirl');
});

test('a hint already seen in an earlier visit stays hidden', () => {
  const storage = memoryStorage();
  new Hints(storage).forWave(2);
  const later = new Hints(storage);
  assert.equal(later.forWave(2), null);
  assert.equal(later.forWave(3), 'whirl');
});

test('broken or missing storage still shows hints', () => {
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
  assert.equal(new Hints(broken).forWave(2), 'drawCut');
});
