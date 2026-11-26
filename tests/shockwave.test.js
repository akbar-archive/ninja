import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shockwave } from '../src/rules/Shockwave.js';

const WAVE = { speed: 10, radius: 6, band: 0.5 };

test('the ring strikes a point once, as its front passes it', () => {
  const wave = new Shockwave();
  wave.start({ x: 0, z: 0 }, WAVE);
  const point = { x: 3, z: 0 };
  wave.update(0.2);
  assert.equal(wave.strikes(point), false, 'the front is at 2, not yet at 3');
  wave.update(0.1);
  assert.equal(wave.strikes(point), true);
  assert.equal(wave.strikes(point), false, 'only once');
});

test('the ring dies out past its radius and strikes nothing beyond', () => {
  const wave = new Shockwave();
  wave.start({ x: 0, z: 0 }, WAVE);
  for (let i = 0; i < 10; i++) wave.update(0.1);
  assert.equal(wave.isRunning, false);
  assert.equal(wave.strikes({ x: 8, z: 0 }), false);
});
