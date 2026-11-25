import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MotionSensor } from '../src/rules/MotionSensor.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('reports nothing on the first reading', () => {
  const sensor = new MotionSensor();
  const motion = sensor.update(1 / 60, { x: 5, z: 5 }, 1);
  assert.deepEqual({ ...motion }, { forward: 0, sideways: 0, turnRate: 0 });
});

test('splits velocity into forward and sideways in the figure frame', () => {
  const sensor = new MotionSensor();
  sensor.update(1, { x: 0, z: 0 }, 0);
  const motion = sensor.update(1, { x: 1, z: 2 }, 0);
  near(motion.forward, 2);
  near(motion.sideways, 1);
});

test('measures turn rate the short way round', () => {
  const sensor = new MotionSensor();
  sensor.update(1, { x: 0, z: 0 }, Math.PI - 0.1);
  near(sensor.update(1, { x: 0, z: 0 }, -Math.PI + 0.1).turnRate, 0.2);
});

test('clamps teleports so they do not read as bursts of speed', () => {
  const sensor = new MotionSensor();
  sensor.update(1 / 60, { x: 0, z: 0 }, 0);
  assert.equal(sensor.update(1 / 60, { x: 0, z: 100 }, 0).forward, 10);
});
