import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuality } from '../src/render/quality.js';

const q = (isTouch, width, height, devicePixelRatio) => chooseQuality({ isTouch, width, height, devicePixelRatio });

test('desktop 1080p', () => assert.deepEqual(q(false, 1920, 1080, 1), { cellSize: 11, pixelRatio: 1, shadows: true }));
test('landscape phone', () => assert.deepEqual(q(true, 844, 390, 3), { cellSize: 6, pixelRatio: 2, shadows: false }));
test('4K clamps cell size', () => assert.equal(q(false, 3840, 2160, 1).cellSize, 12));
test('portrait matches landscape', () => assert.equal(q(true, 390, 844, 3).cellSize, q(true, 844, 390, 3).cellSize));
