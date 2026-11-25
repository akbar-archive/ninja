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
