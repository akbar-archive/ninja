import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Boss } from '../src/actors/Boss.js';
import { BOSS } from '../src/rules/tuning.js';

const STEP = 1 / 60;
const PACE = { speedScale: 1, attackTimeScale: 1 };
const FREE = () => {};

function fakeModel() {
  const position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
  return {
    root: { position }, actions: new Set(),
    setVisible() {}, setShade() {}, setFacing() {}, flash() {}, setWarning() {},
    animate(dt, speed, action) { this.actions.add(action); },
  };
}
const openNavigator = { nextStep: (from, to, out) => Object.assign(out, to), canSee: () => true };
/** The boss tuning with one attack ready at once (its first cooldown is zero). */
const readyAt = (name) => ({
  ...BOSS, attacks: { ...BOSS.attacks, [name]: { ...BOSS.attacks[name], cooldownSeconds: 0 } },
});

function arena({ ninjaZ, tuning = BOSS, roll = 0 }) {
  const model = fakeModel();
  const boss = new Boss({ kind: 'boss', tuning, model, navigator: openNavigator, random: () => roll });
  boss.spawn({ x: 0, z: 0 }, PACE);
  const ninja = {
    position: { x: 0, z: ninjaZ }, isAlive: true, hits: 0,
    receiveHit() { this.hits++; return true; },
  };
  return { boss, ninja, model };
}
/** Runs the boss, collecting its moments. */
function moments(boss, ninja, seconds, constrain = FREE) {
  const seen = [];
  const out = { x: 0, z: 0, toX: 0, toZ: 0, dirX: 0, dirZ: 0, count: 0 };
  for (let t = 0; t < seconds; t += STEP) {
    boss.update(STEP, ninja, constrain);
    for (let name = boss.takeMoment(out); name; name = boss.takeMoment(out)) seen.push({ name, ...out });
  }
  return seen;
}
const named = (list, name) => list.filter((moment) => moment.name === name);

test('it arrives with a roar', () => {
  const { boss, ninja } = arena({ ninjaZ: 30 });
  assert.equal(named(moments(boss, ninja, STEP), 'roar').length, 1);
});

test('it walks toward a far ninja with heavy steps', () => {
  const { boss, ninja } = arena({ ninjaZ: 30 });
  const steps = named(moments(boss, ninja, 3), 'step');
  assert.ok(boss.position.z > 5, `walked to ${boss.position.z}`);
  assert.ok(steps.length >= 2, `${steps.length} steps`);
});

test('close by, its swipe lands once after the wind-up', () => {
  const { boss, ninja } = arena({ ninjaZ: 3, tuning: readyAt('swipe') });
  moments(boss, ninja, BOSS.attacks.swipe.windupSeconds + BOSS.attacks.swipe.activeSeconds + 0.05);
  assert.equal(ninja.hits, 1);
});

test('its smash sends out a shockwave in front of it', () => {
  const { boss, ninja } = arena({ ninjaZ: 3, tuning: readyAt('smash'), roll: 0.99 });
  const [wave] = named(moments(boss, ninja, 2), 'shockwave');
  assert.ok(wave, 'a shockwave');
  assert.ok(Math.abs(wave.z - BOSS.smash.ahead) < 0.3, `at ${wave.z}`);
});

test('the charge shows its line first, then rushes along it and hits him once', () => {
  const { boss, ninja, model } = arena({ ninjaZ: 12, tuning: readyAt('charge') });
  const seen = moments(boss, ninja, BOSS.attacks.charge.windupSeconds + BOSS.attacks.charge.activeSeconds + 0.1);
  const [aim] = named(seen, 'chargeAim');
  assert.ok(Math.abs(aim.toZ - BOSS.charge.length) < 1e-6, `aimed to ${aim.toZ}`);
  assert.equal(named(seen, 'charge').length, 1);
  assert.equal(ninja.hits, 1);
  assert.ok(model.actions.has('dazed'), 'dazed after the rush');
});

test('a wall ends the charge early', () => {
  const { boss, ninja, model } = arena({ ninjaZ: 12, tuning: readyAt('charge') });
  ninja.receiveHit = () => false;
  const wall = (point) => { point.z = Math.min(point.z, 3); };
  moments(boss, ninja, BOSS.attacks.charge.windupSeconds + 0.2, wall);
  assert.ok(boss.position.z <= 3);
  assert.ok(model.actions.has('dazed'));
});

test('its roar summons goblins round it', () => {
  const { boss, ninja } = arena({ ninjaZ: 30, tuning: readyAt('summon') });
  const [summon] = named(moments(boss, ninja, 2), 'summon');
  assert.equal(summon.count, BOSS.summon.count);
});

test('a draw-cut takes a big bite but does not fell it', () => {
  const { boss } = arena({ ninjaZ: 30 });
  assert.equal(boss.cutDown(), 'hurt');
  assert.equal(boss.healthShare, (BOSS.hits.first - BOSS.drawCutDamage) / BOSS.hits.first);
  assert.equal(boss.isAlive, true);
  assert.equal(boss.takeHit(), 'hurt');
});

test('it spawns with the health its wave gives it', () => {
  const model = fakeModel();
  const boss = new Boss({ kind: 'boss', tuning: BOSS, model, navigator: openNavigator, random: () => 0 });
  boss.spawn({ x: 0, z: 0 }, { ...PACE, bossHits: 32 });
  boss.cutDown();
  assert.equal(boss.healthShare, (32 - BOSS.drawCutDamage) / 32);
});
