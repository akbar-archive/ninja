import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../src/rules/random.js';
import { pickSpawnPoint } from '../src/rules/spawn.js';

const bounds = { minX: -18, maxX: 18, minZ: -16, maxZ: 14 };

test('spawn points stay on the margin edge and far from the player', () => {
  const random = createRandom(42);
  for (const avoid of [{ x: 0, z: 0 }, { x: 17, z: 13 }, { x: -17, z: -15 }, { x: 17, z: 0 }]) {
    for (let i = 0; i < 500; i++) {
      const p = pickSpawnPoint({ random, bounds, avoid, minDistance: 10, margin: 1 });
      assert.ok(Math.hypot(p.x - avoid.x, p.z - avoid.z) >= 10);
      assert.ok(p.x >= -17 && p.x <= 17 && p.z >= -15 && p.z <= 13);
    }
  }
});

test('createRandom is deterministic per seed', () => {
  const a = createRandom(7);
  const b = createRandom(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('spawn points prefer the edge within maxDistance, so a big village does not leave enemies far away', () => {
  const random = createRandom(3);
  const wide = { minX: -48, maxX: 48, minZ: -38, maxZ: 28 };
  const avoid = { x: 0, z: -4 };
  for (let i = 0; i < 300; i++) {
    const p = pickSpawnPoint({ random, bounds: wide, avoid, minDistance: 10, maxDistance: 38, margin: 1 });
    const distance = Math.hypot(p.x - avoid.x, p.z - avoid.z);
    assert.ok(distance >= 10 && distance <= 38, `spawned ${distance.toFixed(1)} away`);
  }
});

test('without a perimeter point in reach, spawning still keeps minDistance', () => {
  const random = createRandom(5);
  const p = pickSpawnPoint({ random, bounds, avoid: { x: 0, z: 0 }, minDistance: 10, maxDistance: 11, margin: 1 });
  assert.ok(Math.hypot(p.x, p.z) >= 10);
});
