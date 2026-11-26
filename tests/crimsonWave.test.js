import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrimsonWave } from '../src/rules/CrimsonWave.js';

const STEP = 0.01;

/** Runs the wave to its end; returns copies of every segment it covered. */
function runOut(wave) {
  const segments = [];
  for (let t = 0; t < 2; t += STEP) {
    const segment = wave.update(STEP);
    if (segment) segments.push({ from: { ...segment.from }, to: { ...segment.to } });
  }
  return segments;
}

test('nothing until it starts', () => {
  const wave = new CrimsonWave({ speed: 20 });
  assert.equal(wave.update(STEP), null);
  assert.equal(wave.isRunning, false);
});

test('covers exactly its length from where it starts, the way it was sent', () => {
  const wave = new CrimsonWave({ speed: 20 });
  wave.start({ x: 2, z: 1 }, { x: 1, z: 0 }, 5);
  const segments = runOut(wave);
  assert.deepEqual(segments[0].from, { x: 2, z: 1 });
  const end = segments.at(-1).to;
  assert.ok(Math.abs(end.x - 7) < 1e-9 && Math.abs(end.z - 1) < 1e-9, JSON.stringify(end));
  for (let i = 1; i < segments.length; i++) assert.deepEqual(segments[i].from, segments[i - 1].to);
  assert.equal(wave.isRunning, false);
});

test('travels at its speed', () => {
  const wave = new CrimsonWave({ speed: 20 });
  wave.start({ x: 0, z: 0 }, { x: 0, z: 1 }, 10);
  const segment = wave.update(0.1);
  assert.ok(Math.abs(segment.to.z - 2) < 1e-9);
});

test('reset stops it', () => {
  const wave = new CrimsonWave({ speed: 20 });
  wave.start({ x: 0, z: 0 }, { x: 0, z: 1 }, 10);
  wave.reset();
  assert.equal(wave.update(STEP), null);
});
