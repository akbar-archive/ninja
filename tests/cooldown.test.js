import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cooldown } from '../src/rules/Cooldown.js';

test('starts ready, then waits its full time after being used', () => {
  const cooldown = new Cooldown(2);
  assert.equal(cooldown.isReady, true);
  assert.equal(cooldown.tryUse(), true);
  assert.equal(cooldown.isReady, false);
  assert.equal(cooldown.tryUse(), false);
  cooldown.update(1.5);
  assert.equal(cooldown.isReady, false);
  cooldown.update(0.5);
  assert.equal(cooldown.isReady, true);
});

test('reset makes it ready at once', () => {
  const cooldown = new Cooldown(5);
  cooldown.tryUse();
  cooldown.reset();
  assert.equal(cooldown.isReady, true);
});

test('rejects a negative time', () => assert.throws(() => new Cooldown(-1), RangeError));
