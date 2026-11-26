import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BossBrain } from '../src/rules/BossBrain.js';
import { ENEMY_KINDS } from '../src/rules/tuning.js';

const BOSS = ENEMY_KINDS.boss;
const { swipe, charge } = BOSS.attacks;
const always = (value) => () => value;
// The swipe ready at once (its first cooldown is zero), for the tests about what follows it.
const SWIPE_READY = { ...BOSS, attacks: { ...BOSS.attacks, swipe: { ...swipe, cooldownSeconds: 0 } } };
/** Runs the brain at a fixed distance for some seconds. */
const run = (brain, seconds, distance, step = 1 / 60) => { for (let t = 0; t < seconds; t += step) brain.update(step, distance); };

test('it walks while nothing is in reach', () => {
  const brain = new BossBrain(BOSS, always(0));
  run(brain, 1, 30);
  assert.equal(brain.state, 'walk');
  assert.equal(brain.attack, null);
});

test('close by it winds up a swipe, strikes, recovers, then walks again', () => {
  const brain = new BossBrain(SWIPE_READY, always(0));
  brain.update(1 / 60, 3);
  assert.equal(brain.state, 'windup');
  assert.equal(brain.attack, 'swipe');
  run(brain, swipe.windupSeconds, 3);
  assert.equal(brain.state, 'attack');
  assert.equal(brain.attackId, 1);
  run(brain, swipe.activeSeconds, 30);
  assert.equal(brain.state, 'recover');
  run(brain, swipe.recoverSeconds, 30);
  assert.equal(brain.state, 'walk');
});

test('the charge waits for its cooldown, then comes from mid range', () => {
  const brain = new BossBrain(BOSS, always(0));
  run(brain, charge.cooldownSeconds - 0.5, 12);
  assert.equal(brain.state, 'walk');
  run(brain, 1, 12);
  assert.equal(brain.attack, 'charge');
});

test('finishAttack ends a running attack early (a charge stopped by a wall)', () => {
  const brain = new BossBrain(BOSS, always(0));
  run(brain, charge.cooldownSeconds + 0.1, 12);
  run(brain, charge.windupSeconds, 12);
  assert.equal(brain.state, 'attack');
  brain.finishAttack();
  assert.equal(brain.state, 'recover');
});

test('enraged it winds up faster', () => {
  const calm = new BossBrain(SWIPE_READY, always(0));
  const angry = new BossBrain(SWIPE_READY, always(0));
  angry.setEnraged(true);
  const windupTime = (brain) => { let t = 0; brain.update(1 / 60, 3); while (brain.state === 'windup') { brain.update(1 / 60, 3); t += 1 / 60; } return t; };
  assert.ok(windupTime(angry) < windupTime(calm) * 0.8);
});

test('with several attacks ready it picks among them by the random roll', () => {
  const picks = new Set();
  for (const roll of [0, 0.99]) {
    const brain = new BossBrain(BOSS, always(roll));
    run(brain, 30, 30);
    brain.update(1 / 60, 3);
    picks.add(brain.attack);
  }
  assert.ok(picks.size > 1, [...picks].join());
});

test('after an attack it rests before it can start another', () => {
  const brain = new BossBrain(SWIPE_READY, always(0));
  brain.update(1 / 60, 3);
  const { windupSeconds, activeSeconds, recoverSeconds } = swipe;
  run(brain, windupSeconds + activeSeconds + recoverSeconds + 0.05, 3);
  assert.equal(brain.state, 'walk');
  run(brain, BOSS.restSeconds - 0.2, 3);
  assert.equal(brain.state, 'walk', 'still resting');
  run(brain, 0.3, 3);
  assert.equal(brain.state, 'windup');
});

test('it never makes the same attack twice in a row while another is ready', async () => {
  const { createRandom } = await import('../src/rules/random.js');
  const brain = new BossBrain(BOSS, createRandom(9));
  const made = [];
  let lastId = 0;
  for (let t = 0; t < 120; t += 1 / 60) {
    brain.update(1 / 60, 3);
    if (brain.attackId !== lastId) { lastId = brain.attackId; made.push(brain.attack); }
  }
  assert.ok(new Set(made).size >= 3, made.join());
  for (let i = 1; i < made.length; i++) assert.notEqual(made[i], made[i - 1], made.join());
});
