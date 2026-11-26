import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comboHeat } from '../src/ui/ComboDisplay.js';

test('the counter heats up with every kill of the chain, from calm at x2 to full at x15', () => {
  assert.equal(comboHeat(2), 0);
  assert.ok(comboHeat(5) > comboHeat(4) && comboHeat(6) > comboHeat(5));
  assert.equal(comboHeat(15), 1);
  assert.equal(comboHeat(40), 1);
});
