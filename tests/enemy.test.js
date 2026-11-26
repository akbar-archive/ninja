import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Enemy } from '../src/actors/Enemy.js';
import { ENEMY_KINDS } from '../src/rules/tuning.js';

const STEP = 1 / 60;
const PACE = { speedScale: 1, attackTimeScale: 1 };
const FREE = () => {};

function fakeModel() {
  const position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
  return { root: { position }, setVisible() {}, setShade() {}, setFacing() {}, animate() {}, flash() {} };
}
/** Walks straight at the target; `sees` decides whether a wall is in the way. */
const openNavigator = (sees = true) => ({ nextStep: (from, to, out) => Object.assign(out, to), canSee: () => sees });

function archerFacing(ninjaZ, { sees = true } = {}) {
  const archer = new Enemy({ kind: 'archer', tuning: ENEMY_KINDS.archer, model: fakeModel(), navigator: openNavigator(sees) });
  archer.spawn({ x: 0, z: 0 }, PACE);
  const ninja = { position: { x: 0, z: ninjaZ }, isAlive: true, hits: 0, receiveHit() { this.hits++; return true; } };
  return { archer, ninja };
}
/** Runs the archer, collecting every shot it looses. */
function shotsOver(archer, ninja, seconds) {
  const shots = [];
  for (let t = 0; t < seconds; t += STEP) {
    archer.update(STEP, ninja, FREE);
    const shot = { x: 0, z: 0, dirX: 0, dirZ: 0 };
    if (archer.takeMoment(shot) === 'shot') shots.push(shot);
  }
  return shots;
}

test('an archer in range with a clear sight draws, then looses one arrow toward the ninja per strike', () => {
  const { archer, ninja } = archerFacing(8);
  const { windupSeconds, strikeSeconds, recoverSeconds } = ENEMY_KINDS.archer;
  const shots = shotsOver(archer, ninja, windupSeconds + strikeSeconds + recoverSeconds - 0.05);
  assert.equal(shots.length, 1);
  assert.ok(Math.abs(shots[0].dirZ - 1) < 1e-9 && Math.abs(shots[0].dirX) < 1e-9);
  assert.ok(shots[0].z > 0, 'the arrow leaves in front of the archer');
});

test('an archer never shoots through a wall', () => {
  const { archer, ninja } = archerFacing(8, { sees: false });
  assert.equal(shotsOver(archer, ninja, 4).length, 0);
});

test('an archer backs away from a ninja who comes too close', () => {
  const { archer, ninja } = archerFacing(2);
  shotsOver(archer, ninja, 0.5);
  assert.ok(archer.position.z < -0.5, `backed off to ${archer.position.z}`);
});

test('an archer never lands a melee strike, even point blank', () => {
  const { archer, ninja } = archerFacing(5);
  shotsOver(archer, ninja, 6);
  assert.equal(ninja.hits, 0);
});
