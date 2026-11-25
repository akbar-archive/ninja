import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedTimestep } from '../src/rules/FixedTimestep.js';

test('accumulates partial frames', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(0.015), 1);
  assert.equal(t.advance(0.006), 1);
});

test('clamps a huge gap and drops the backlog', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(10), 5);
  assert.equal(t.advance(0.001), 0);
});

test('negative or NaN frames advance nothing', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(-1), 0);
  assert.equal(t.advance(NaN), 0);
});
