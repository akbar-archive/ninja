import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyHalves } from '../src/rules/bodyHalves.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const bottomOf = (half) => half.centerY - half.height / 2;
const topOf = (half) => half.centerY + half.height / 2;

for (const height of [1.35, 2.1, 3.2]) {
  test(`the halves of a body ${height} tall cover it from the feet to the top`, () => {
    const { lower, upper } = bodyHalves(height, 0.5);
    close(bottomOf(lower), 0);
    close(topOf(lower), bottomOf(upper));
    close(topOf(upper), height);
  });
}

test('the cut sits at its share of the height', () => {
  const { lower } = bodyHalves(3.2, 0.45);
  close(topOf(lower), 3.2 * 0.45);
});
