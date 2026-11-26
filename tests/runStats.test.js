import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RunStats, formatRunTime, summaryLines } from '../src/rules/RunStats.js';

test('keeps the best combo and the biggest draw-cut', () => {
  const stats = new RunStats();
  stats.recordCombo(4);
  stats.recordCombo(12);
  stats.recordCombo(3);
  stats.recordDrawCut(2);
  stats.recordDrawCut(5);
  stats.recordDrawCut(1);
  assert.equal(stats.best.combo, 12);
  assert.equal(stats.best.drawCut, 5);
});

test('counts the time of the run', () => {
  const stats = new RunStats();
  stats.update(1.5);
  stats.update(2);
  assert.equal(stats.best.seconds, 3.5);
});

test('time reads as minutes and seconds', () => {
  assert.equal(formatRunTime(225), '3:45');
  assert.equal(formatRunTime(7.9), '0:07');
  assert.equal(formatRunTime(600), '10:00');
});

test('a plain run shows only the combo and the time', () => {
  assert.deepEqual(summaryLines({ combo: 0, drawCut: 0, seconds: 7 }, []), ['Best combo 0 · 0:07']);
});

test('a draw-cut and powers add their parts', () => {
  const lines = summaryLines({ combo: 12, drawCut: 4, seconds: 225 }, [{ name: 'Long Reach', level: 2 }, { name: 'Iron Will', level: 1 }]);
  assert.deepEqual(lines, ['Best combo 12 · Biggest draw-cut 4 · 3:45', 'Long Reach II · Iron Will I']);
});
