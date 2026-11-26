import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality } from '../src/rules/AutoQuality.js';

const SLOW = 1 / 30;
const FAST = 1 / 60;
const create = () => new AutoQuality({ levelCount: 3, slowFrameSeconds: 1 / 45, windowSeconds: 1, settleSeconds: 0.5 });
/** Feeds frames of one length for a while; returns how many times the level dropped. */
const run = (quality, frameSeconds, seconds) => {
  let drops = 0;
  for (let t = 0; t < seconds; t += frameSeconds) if (quality.observe(frameSeconds)) drops++;
  return drops;
};

test('starts at full quality', () => assert.equal(create().level, 0));

test('a smooth frame rate keeps full quality', () => {
  const quality = create();
  assert.equal(run(quality, FAST, 10), 0);
  assert.equal(quality.level, 0);
});

test('a frame rate that stays low drops one level per window', () => {
  const quality = create();
  assert.equal(run(quality, SLOW, 1.01), 1);
  assert.equal(quality.level, 1);
});

test('one hitch inside a smooth window does not drop quality', () => {
  const quality = create();
  quality.observe(0.25);
  assert.equal(run(quality, FAST, 1.2), 0);
});

test('waits for the new level to settle before judging it', () => {
  const quality = create();
  run(quality, SLOW, 1.01);
  // A shader recompile stall right after the change is not held against the new level.
  quality.observe(0.25);
  quality.observe(0.25);
  assert.equal(run(quality, FAST, 1.5), 0);
  assert.equal(quality.level, 1);
});

test('never drops below the lowest level', () => {
  const quality = create();
  run(quality, SLOW, 20);
  assert.equal(quality.level, 2);
});
