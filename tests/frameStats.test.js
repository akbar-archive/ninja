import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameStats } from '../src/rules/FrameStats.js';

test('reports nothing until a report period has passed', () => {
  const stats = new FrameStats({ reportEverySeconds: 0.5 });
  assert.equal(stats.add(0.1, 0.01), null);
  assert.equal(stats.add(0.1, 0.01), null);
});

test('reports the average rate, frame time, worst frame and CPU time of the period', () => {
  const stats = new FrameStats({ reportEverySeconds: 0.1 });
  stats.add(0.02, 0.004);
  stats.add(0.04, 0.006);
  const report = stats.add(0.06, 0.008);
  assert.ok(Math.abs(report.fps - 25) < 1e-9);
  assert.ok(Math.abs(report.frameMs - 40) < 1e-9);
  assert.ok(Math.abs(report.worstMs - 60) < 1e-9);
  assert.ok(Math.abs(report.cpuMs - 6) < 1e-9);
});

test('each period starts fresh', () => {
  const stats = new FrameStats({ reportEverySeconds: 0.1 });
  stats.add(0.2, 0.05);
  const report = stats.add(0.1, 0.001);
  assert.ok(Math.abs(report.worstMs - 100) < 1e-9);
  assert.ok(Math.abs(report.cpuMs - 1) < 1e-9);
});
