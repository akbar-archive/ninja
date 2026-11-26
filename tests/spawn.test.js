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

test('spawn points land at random round the ninja, near enough to fight and never on top of him', () => {
  const random = createRandom(3);
  const wide = { minX: -48, maxX: 48, minZ: -38, maxZ: 28 };
  const avoid = { x: 0, z: -4 };
  const sides = new Set();
  for (let i = 0; i < 300; i++) {
    const p = pickSpawnPoint({ random, bounds: wide, avoid, minDistance: 12, maxDistance: 20, margin: 1, isOpen: () => true });
    const distance = Math.hypot(p.x - avoid.x, p.z - avoid.z);
    assert.ok(distance >= 12 && distance <= 20, `spawned ${distance.toFixed(1)} away`);
    sides.add(`${Math.sign(p.x - avoid.x)},${Math.sign(p.z - avoid.z)}`);
  }
  assert.equal(sides.size, 4, 'from every side');
});

test('spawn points skip places that are not open (walls, the far bank)', () => {
  const random = createRandom(4);
  const wide = { minX: -48, maxX: 48, minZ: -38, maxZ: 28 };
  for (let i = 0; i < 200; i++) {
    const p = pickSpawnPoint({ random, bounds: wide, avoid: { x: 0, z: 0 }, minDistance: 12, maxDistance: 20, margin: 1, isOpen: (q) => q.x > 0 });
    assert.ok(p.x > 0);
  }
});

test('with no open point in reach, spawning falls back to the edge and still keeps minDistance', () => {
  const random = createRandom(5);
  const p = pickSpawnPoint({ random, bounds, avoid: { x: 0, z: 0 }, minDistance: 10, maxDistance: 11, margin: 1, isOpen: () => false });
  assert.ok(Math.hypot(p.x, p.z) >= 10);
});
