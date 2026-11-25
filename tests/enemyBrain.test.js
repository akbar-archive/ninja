import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnemyBrain } from '../src/rules/EnemyBrain.js';

const make = () => new EnemyBrain({ attackRange: 2, windupSeconds: 0.5, strikeSeconds: 0.2, recoverSeconds: 0.4 });

test('approaches while far', () => {
  const b = make();
  b.update(0.1, 5);
  assert.equal(b.state, 'approach');
  assert.equal(b.wantsToMove, true);
});

test('winds up when in range and commits even if the target leaves', () => {
  const b = make();
  b.update(0.016, 1.5);
  assert.equal(b.state, 'windup');
  assert.equal(b.wantsToMove, false);
  b.update(0.3, 10);
  assert.equal(b.state, 'windup');
  b.update(0.25, 10);
  assert.equal(b.state, 'strike');
  assert.equal(b.isStriking, true);
  assert.equal(b.strikeId, 1);
});

test('recovers then approaches again; strikeId counts strikes', () => {
  const b = make();
  b.update(0.016, 1);
  b.update(0.5, 1);
  b.update(0.2, 1);
  assert.equal(b.state, 'recover');
  b.update(0.4, 5);
  assert.equal(b.state, 'approach');
  b.update(0.016, 1);
  b.update(0.5, 1);
  assert.equal(b.strikeId, 2);
});

test('progress runs 0..1 inside windup', () => {
  const b = make();
  b.update(0.016, 1);
  b.update(0.25, 1);
  assert.ok(Math.abs(b.progress - 0.5) < 0.05);
});
