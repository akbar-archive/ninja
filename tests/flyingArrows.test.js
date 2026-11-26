import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlyingArrows } from '../src/rules/FlyingArrows.js';

const OPEN = () => false;
const make = (capacity = 4) => new FlyingArrows({ speed: 10, range: 5, capacity });
const flying = (arrows) => arrows.all.filter((arrow) => arrow.isFlying);

test('an arrow flies along its direction at its speed', () => {
  const arrows = make();
  arrows.fire({ x: 1, z: 2, dirX: 0, dirZ: 1 });
  arrows.update(0.1, OPEN);
  const [arrow] = flying(arrows);
  assert.equal(arrow.x, 1);
  assert.ok(Math.abs(arrow.z - 3) < 1e-9);
});

test('an arrow falls once it has flown its range', () => {
  const arrows = make();
  arrows.fire({ x: 0, z: 0, dirX: 1, dirZ: 0 });
  arrows.update(0.45, OPEN);
  assert.equal(flying(arrows).length, 1);
  arrows.update(0.1, OPEN);
  assert.equal(flying(arrows).length, 0);
});

test('a wall breaks an arrow and update reports where', () => {
  const arrows = make();
  arrows.fire({ x: 0, z: 0, dirX: 1, dirZ: 0 });
  const broken = arrows.update(0.1, (point) => point.x > 0.5);
  assert.equal(flying(arrows).length, 0);
  assert.equal(broken.length, 1);
  assert.ok(Math.abs(broken[0].x - 1) < 1e-9);
});

test('breakArrow stops it at once', () => {
  const arrows = make();
  arrows.fire({ x: 0, z: 0, dirX: 1, dirZ: 0 });
  arrows.breakArrow(flying(arrows)[0]);
  assert.equal(flying(arrows).length, 0);
});

test('firing with every arrow in flight reuses the oldest', () => {
  const arrows = make(2);
  arrows.fire({ x: 1, z: 0, dirX: 1, dirZ: 0 });
  arrows.fire({ x: 2, z: 0, dirX: 1, dirZ: 0 });
  arrows.fire({ x: 3, z: 0, dirX: 1, dirZ: 0 });
  assert.deepEqual(flying(arrows).map((arrow) => arrow.x).sort(), [2, 3]);
});
