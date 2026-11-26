import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Navigator } from '../src/rules/Navigator.js';

const BOUNDS = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const step = (navigator, from, to) => navigator.nextStep(from, to, { x: 0, z: 0 });

test('walks straight at the target when nothing is in the way', () => {
  const navigator = new Navigator({ obstacles: [], bounds: BOUNDS, clearance: 0.5 });
  assert.deepEqual(step(navigator, { x: 0, z: 0 }, { x: 5, z: 5 }), { x: 5, z: 5 });
});

test('heads for a corner of a wall that blocks the way', () => {
  const wall = { minX: -1, maxX: 1, minZ: -10, maxZ: 3 };
  const navigator = new Navigator({ obstacles: [wall], bounds: BOUNDS, clearance: 0.5 });
  const next = step(navigator, { x: -5, z: 0 }, { x: 5, z: 0 });
  // The wall's open end is the near (+z) one, so the route bends round it.
  assert.ok(next.z > 3, `expected to pass the +z end, got ${JSON.stringify(next)}`);
  assert.ok(next.x < 0, 'the first waypoint is on our side of the wall');
});

test('crosses a river only at the gap', () => {
  const river = [{ minX: -21, maxX: -1, minZ: -1, maxZ: 1 }, { minX: 1.5, maxX: 21, minZ: -1, maxZ: 1 }];
  const navigator = new Navigator({ obstacles: river, bounds: BOUNDS, clearance: 0.4 });
  const next = step(navigator, { x: -12, z: -6 }, { x: -12, z: 6 });
  assert.ok(next.x > -2 && next.x < 2.5, `expected to aim for the gap, got ${JSON.stringify(next)}`);
});

test('falls back to walking straight when no route exists', () => {
  const sealed = [{ minX: -21, maxX: 21, minZ: -1, maxZ: 1 }];
  const navigator = new Navigator({ obstacles: sealed, bounds: BOUNDS, clearance: 0.4 });
  assert.deepEqual(step(navigator, { x: 0, z: -6 }, { x: 0, z: 6 }), { x: 0, z: 6 });
});

test('in the real village, an enemy south of the stream walks to a bridge, not into the water', async () => {
  const { OBSTACLES, BOUNDS: VILLAGE, START, STREAM } = await import('../src/world/layout.js');
  const navigator = new Navigator({ obstacles: OBSTACLES, bounds: VILLAGE, clearance: 0.45 });
  let at = { x: -25, z: 22 };
  // Follow the route; it must reach the plaza without ever stepping into the stream band.
  for (let hop = 0; hop < 12 && Math.hypot(at.x - START.x, at.z - START.z) > 0.01; hop++) {
    const next = step(navigator, at, START);
    const crossesWater = (at.z - STREAM.z) * (next.z - STREAM.z) < 0;
    if (crossesWater) assert.ok(Math.abs(next.x) < 3 || Math.abs(next.x - 21) < 3, `crossed at x=${next.x}`);
    at = next;
  }
  assert.ok(Math.hypot(at.x - START.x, at.z - START.z) < 0.01, 'reached the plaza');
});

test('canSee tells whether a wall stands between two points', () => {
  const wall = { minX: -1, maxX: 1, minZ: -5, maxZ: 5 };
  const navigator = new Navigator({ obstacles: [wall], bounds: BOUNDS, clearance: 0.3 });
  assert.equal(navigator.canSee({ x: -4, z: 0 }, { x: 4, z: 0 }), false);
  assert.equal(navigator.canSee({ x: -4, z: 8 }, { x: 4, z: 8 }), true);
});

test('a wide walker finds the bridge to a ninja standing at the water edge between bridges', async () => {
  const { OBSTACLES, BOUNDS: VILLAGE, STREAM, BRIDGES } = await import('../src/world/layout.js');
  const onABridge = (x) => BRIDGES.some((bridge) => Math.abs(x - bridge.x) < bridge.halfWidth);
  // A troll-wide walker; the ninja (radius 0.45) stands on the north bank, nearer the water than the troll's width.
  const navigator = new Navigator({ obstacles: OBSTACLES, bounds: VILLAGE, clearance: 0.85 });
  const ninja = { x: 10, z: STREAM.z - STREAM.halfWidth - 0.45 };
  let at = { x: 10, z: STREAM.z + STREAM.halfWidth + 3 };
  for (let hop = 0; hop < 20 && Math.hypot(at.x - ninja.x, at.z - ninja.z) > 1; hop++) {
    const next = step(navigator, at, ninja);
    assert.ok(Math.hypot(next.x - at.x, next.z - at.z) > 0.01, `stuck at ${at.x}, ${at.z}`);
    const crossesWater = (at.z - STREAM.z) * (next.z - STREAM.z) < 0;
    if (crossesWater) assert.ok(onABridge((at.x + next.x) / 2), `walked into the water at x=${next.x}`);
    at = next;
  }
  assert.ok(Math.hypot(at.x - ninja.x, at.z - ninja.z) <= 1, `ended at ${at.x}, ${at.z}`);
});
