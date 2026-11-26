import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCutFinishPose } from '../src/rules/drawCutFinish.js';

test('starts low with the blade not yet swung', () => {
  assert.deepEqual(drawCutFinishPose(0), { sweep: 0, low: 1 });
});

test('the blade has swung through early, and he holds the low pose', () => {
  const { sweep, low } = drawCutFinishPose(0.3);
  assert.equal(sweep, 1);
  assert.equal(low, 1);
});

test('he rises smoothly by the end', () => {
  assert.ok(drawCutFinishPose(0.85).low > 0 && drawCutFinishPose(0.85).low < 1);
  assert.equal(drawCutFinishPose(1).low, 0);
  assert.equal(drawCutFinishPose(2).low, 0);
});
