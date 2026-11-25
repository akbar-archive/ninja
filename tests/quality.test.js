import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuality } from '../src/render/quality.js';

const q = (isTouch, width, height, devicePixelRatio) => chooseQuality({ isTouch, width, height, devicePixelRatio });
const devicePixelsPerCell = ({ cellSize, pixelRatio }) => cellSize * pixelRatio;

test('desktop 1080p', () => assert.deepEqual(q(false, 1920, 1080, 1), { cellSize: 4, pixelRatio: 1, shadows: true }));
test('landscape phone', () => assert.deepEqual(q(true, 844, 390, 3), { cellSize: 1.5, pixelRatio: 2, shadows: false }));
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
