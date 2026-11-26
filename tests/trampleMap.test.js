import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrampleMap } from '../src/rules/TrampleMap.js';

const AREA = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 };
const make = () => new TrampleMap({ area: AREA, cellSize: 0.5, recoverSeconds: 4 });

test('a body flattens the grass under it and not beyond its reach', () => {
  const map = make();
  map.press(2, 1, 1);
  assert.equal(map.at(2, 1), 1);
  assert.ok(map.at(2.6, 1) > 0, 'within the reach');
  assert.equal(map.at(4, 1), 0, 'out of reach');
  assert.equal(map.at(-8, -3), 0);
});

test('trampled grass rises back over recoverSeconds', () => {
  const map = make();
  map.press(0, 0, 1);
  map.update(2);
  assert.ok(Math.abs(map.at(0, 0) - 0.5) < 0.02, `half risen: ${map.at(0, 0)}`);
  map.update(2.5);
  assert.equal(map.at(0, 0), 0);
});

test('a path walked leaves a trail, freshest where he is now', () => {
  const map = make();
  for (let x = -6; x <= 6; x += 0.25) {
    map.press(x, 0, 0.6);
    map.update(0.05);
  }
  assert.ok(map.at(6, 0) > map.at(0, 0) && map.at(0, 0) > map.at(-6, 0) && map.at(-6, 0) > 0);
});

test('pressing off the edge of the area is harmless', () => {
  const map = make();
  assert.doesNotThrow(() => map.press(50, 50, 2));
  map.press(10, 5, 1);
  assert.equal(map.at(10, 5), 1, 'the corner cell itself');
});

test('it reports when nothing changed, so the texture is not re-sent', () => {
  const map = make();
  assert.equal(map.update(0.1), false, 'all calm');
  map.press(0, 0, 1);
  assert.equal(map.update(0.1), true);
});

test('its cells are bytes, 255 at fully flattened, for the shader', () => {
  const map = make();
  assert.equal(map.cells.length, map.columns * map.rows);
  assert.equal(map.columns, 40);
  assert.equal(map.rows, 20);
  map.press(0, 0, 0.6);
  assert.equal(Math.max(...map.cells), 255);
});
