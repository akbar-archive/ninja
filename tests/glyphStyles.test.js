import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLYPH_STYLE, GLYPH_STYLE_COUNT, GLYPH_STYLE_LOOKS, glyphStyleCode } from '../src/render/glyphStyles.js';

const decode = (alpha) => Math.min(Math.floor(alpha * GLYPH_STYLE_COUNT), GLYPH_STYLE_COUNT - 1);

test('every style survives the trip through alpha', () => {
  for (const style of Object.values(GLYPH_STYLE)) assert.equal(decode(glyphStyleCode(style)), style);
});

test('an unmarked surface (alpha 1) reads as light', () => {
  assert.equal(decode(1), GLYPH_STYLE.light);
});

test('every style has a look whose ramp starts empty, so dark cells stay blank', () => {
  assert.equal(GLYPH_STYLE_LOOKS.length, Object.keys(GLYPH_STYLE).length);
  for (const { ramp, cell } of GLYPH_STYLE_LOOKS) {
    assert.equal(ramp[0], ' ');
    assert.ok(cell >= 1);
  }
});

test('styles differ in size, so the screen is not one even grid', () => {
  assert.ok(new Set(GLYPH_STYLE_LOOKS.map(({ cell }) => cell)).size >= 3);
});
