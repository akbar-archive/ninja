import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_LEVEL_COUNT, chooseQuality } from '../src/render/quality.js';

const q = (isTouch, width, height, devicePixelRatio, level = 0) => chooseQuality({ isTouch, width, height, devicePixelRatio, level });
const devicePixelsPerCell = ({ cellSize, pixelRatio }) => cellSize * pixelRatio;
const LOWEST = QUALITY_LEVEL_COUNT - 1;

test('desktop 1080p', () => assert.deepEqual(q(false, 1920, 1080, 1), { cellSize: 4, pixelRatio: 1, shadows: true, grassShare: 1 }));
test('landscape phone', () => assert.deepEqual(q(true, 844, 390, 3), { cellSize: 1.5, pixelRatio: 2, shadows: false, grassShare: 1 }));
test('4K gets proportionally bigger cells, not more rows', () => assert.equal(q(false, 3840, 2160, 1).cellSize, 8));
test('portrait matches landscape', () => assert.equal(q(true, 390, 844, 3).cellSize, q(true, 844, 390, 3).cellSize));
test('browser zoom does not change the physical cell size', () => {
  const atFullZoom = q(false, 1536, 695, 1.25);
  const zoomedOut = q(false, 1536 * 2, 695 * 2, 0.625);
  assert.equal(devicePixelsPerCell(zoomedOut), devicePixelsPerCell(atFullZoom));
});
test('tiny screens keep cells big enough to read as letters', () => {
  assert.equal(devicePixelsPerCell(q(true, 320, 240, 1)), 3);
});
test('lower levels never get finer: bigger cells, no shadows, less grass', () => {
  for (let level = 1; level <= LOWEST; level++) {
    const lighter = q(false, 1920, 1080, 1, level);
    const heavier = q(false, 1920, 1080, 1, level - 1);
    assert.ok(lighter.cellSize >= heavier.cellSize);
    assert.ok(lighter.grassShare <= heavier.grassShare);
    assert.ok(!lighter.shadows || heavier.shadows);
  }
  assert.ok(q(false, 1920, 1080, 1, LOWEST).cellSize > q(false, 1920, 1080, 1).cellSize);
});
test('touch screens never get shadows', () => {
  for (let level = 0; level <= LOWEST; level++) assert.equal(q(true, 844, 390, 3, level).shadows, false);
});
