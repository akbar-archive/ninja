import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Combo } from '../src/rules/Combo.js';

test('kills inside the window chain up', () => {
  const combo = new Combo(1);
  assert.equal(combo.registerKill(), 1);
  combo.update(0.9);
  assert.equal(combo.registerKill(), 2);
  combo.update(0.9);
  assert.equal(combo.registerKill(), 3);
});

test('the chain breaks once the window passes without a kill', () => {
  const combo = new Combo(1);
  combo.registerKill();
  combo.registerKill();
  combo.update(1.01);
  assert.equal(combo.count, 0);
  assert.equal(combo.registerKill(), 1);
});

test('rejects a non-positive window', () => assert.throws(() => new Combo(0), /window/));
