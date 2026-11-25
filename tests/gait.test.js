import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gaitWeights } from '../src/rules/gait.js';

const GAIT = { walkSpeed: 2, runSpeed: 6 };

test('standing still is pure idle', () => assert.deepEqual(gaitWeights(0, GAIT), { idle: 1, walk: 0, run: 0 }));
test('slow movement walks', () => assert.deepEqual(gaitWeights(1.5, GAIT), { idle: 0, walk: 1, run: 0 }));
test('between the two speeds walk fades into run', () => assert.deepEqual(gaitWeights(4, GAIT), { idle: 0, walk: 0.5, run: 0.5 }));
test('full speed and beyond is pure run', () => assert.deepEqual(gaitWeights(9, GAIT), { idle: 0, walk: 0, run: 1 }));
test('rejects a run speed not above the walk speed', () => {
  assert.throws(() => gaitWeights(1, { walkSpeed: 3, runSpeed: 3 }), /runSpeed/);
});
