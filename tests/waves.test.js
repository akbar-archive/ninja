import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waveComposition } from '../src/rules/waves.js';

// Table copied from the spec.
const expected = { 1: [3, 0], 2: [3, 1], 3: [1, 2], 4: [3, 2], 5: [3, 3], 6: [0, 2], 7: [4, 3], 10: [5, 5] };

for (const [wave, [soldiers, dogs]] of Object.entries(expected)) {
  test(`wave ${wave}`, () => assert.deepEqual(waveComposition(Number(wave)), { soldiers, dogs }));
}

test('rejects invalid waves', () => {
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => waveComposition(bad), RangeError);
});
