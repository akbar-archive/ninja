import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombinedInput } from '../src/input/CombinedInput.js';

const fake = (axis, overrides = {}) => ({
  moveAxis: () => axis,
  consumeSlash: () => false,
  isSlashHeld: () => false,
  isRunHeld: () => false,
  aimScreen: () => null,
  consumeStart: () => false,
  consumePause: () => false,
  consumeDash: () => false,
  consumeMute: () => false,
  consumeZoom: () => 0,
  consumeCardPick: () => -1,
  consumeCardStep: () => 0,
  consumeCardConfirm: () => false,
  consumeMenuRow: () => 0,
  consumeMenuValue: () => 0,
  ...overrides,
});

test('move axes sum and clamp to unit length', () => {
  const combined = new CombinedInput([fake({ x: 1, y: 0 }), fake({ x: 0, y: 1 })]);
  const axis = combined.moveAxis();
  assert.ok(Math.abs(Math.hypot(axis.x, axis.y) - 1) < 1e-9);
});

test('consume drains every source', () => {
  let drained = 0;
  const source = () => fake({ x: 0, y: 0 }, { consumeSlash: () => { drained++; return true; } });
  assert.equal(new CombinedInput([source(), source()]).consumeSlash(), true);
  assert.equal(drained, 2);
});

test('a hold on any source counts', () => {
  const combined = new CombinedInput([fake({ x: 0, y: 0 }), fake({ x: 0, y: 0 }, { isSlashHeld: () => true, isRunHeld: () => true })]);
  assert.equal(combined.isSlashHeld(), true);
  assert.equal(combined.isRunHeld(), true);
  assert.equal(new CombinedInput([fake({ x: 0, y: 0 })]).isSlashHeld(), false);
});

test('aims with the first source that is aiming', () => {
  const aim = { x: 0.5, y: -0.2 };
  const combined = new CombinedInput([fake({ x: 0, y: 0 }), fake({ x: 0, y: 0 }, { aimScreen: () => aim })]);
  assert.equal(combined.aimScreen(), aim);
  assert.equal(new CombinedInput([fake({ x: 0, y: 0 })]).aimScreen(), null);
});

test('a card pick comes from the source that has one', () => {
  const combined = new CombinedInput([fake({ x: 0, y: 0 }), fake({ x: 0, y: 0 }, { consumeCardPick: () => 1 })]);
  assert.equal(combined.consumeCardPick(), 1);
});

test('no card pick is -1', () => {
  assert.equal(new CombinedInput([fake({ x: 0, y: 0 })]).consumeCardPick(), -1);
});

test('drain clears a pending card pick', () => {
  let pending = 2;
  const source = fake({ x: 0, y: 0 }, { consumeCardPick: () => { const pick = pending; pending = -1; return pick; } });
  const combined = new CombinedInput([source]);
  combined.drain();
  assert.equal(combined.consumeCardPick(), -1);
});

test('card steps from every source add up', () => {
  const combined = new CombinedInput([fake({ x: 0, y: 0 }, { consumeCardStep: () => 1 }), fake({ x: 0, y: 0 }, { consumeCardStep: () => 1 })]);
  assert.equal(combined.consumeCardStep(), 2);
});

test('a card confirm from any source counts', () => {
  const combined = new CombinedInput([fake({ x: 0, y: 0 }), fake({ x: 0, y: 0 }, { consumeCardConfirm: () => true })]);
  assert.equal(combined.consumeCardConfirm(), true);
});

test('drain clears card steps and confirms', () => {
  let step = 1;
  let confirm = true;
  const source = fake({ x: 0, y: 0 }, {
    consumeCardStep: () => { const s = step; step = 0; return s; },
    consumeCardConfirm: () => { const c = confirm; confirm = false; return c; },
  });
  const combined = new CombinedInput([source]);
  combined.drain();
  assert.equal(combined.consumeCardStep(), 0);
  assert.equal(combined.consumeCardConfirm(), false);
});

test('pause menu moves add up across sources', () => {
  const combined = new CombinedInput([fake({ x: 0, y: 0 }, { consumeMenuRow: () => 1 }), fake({ x: 0, y: 0 }, { consumeMenuValue: () => -1 })]);
  assert.equal(combined.consumeMenuRow(), 1);
  assert.equal(combined.consumeMenuValue(), -1);
});
