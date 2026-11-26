import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SubSteps } from '../src/rules/SubSteps.js';

test('a short frame is one step of its whole length', () => {
  const steps = new SubSteps({ maxStepSeconds: 0.01 });
  steps.split(0.007);
  assert.equal(steps.count, 1);
  assert.equal(steps.stepSeconds, 0.007);
});

test('a long frame splits into equal steps no longer than the limit, covering it exactly', () => {
  const steps = new SubSteps({ maxStepSeconds: 0.01 });
  steps.split(0.025);
  assert.equal(steps.count, 3);
  assert.ok(Math.abs(steps.count * steps.stepSeconds - 0.025) < 1e-12);
  assert.ok(steps.stepSeconds <= 0.01);
});

test('a frame of exactly the limit is one step', () => {
  const steps = new SubSteps({ maxStepSeconds: 0.01 });
  steps.split(0.01);
  assert.equal(steps.count, 1);
});

test('negative, zero or NaN frames simulate nothing', () => {
  const steps = new SubSteps({ maxStepSeconds: 0.01 });
  for (const bad of [-1, 0, NaN]) {
    steps.split(bad);
    assert.equal(steps.count, 0);
  }
});
