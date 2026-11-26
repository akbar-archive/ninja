import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/actors/Player.js';
import { Powers } from '../src/rules/Powers.js';
import { PLAYER, POWERS } from '../src/rules/tuning.js';

const STEP = 1 / 60;
const IDLE = { moveX: 0, moveZ: 0, slash: false, slashHeld: false, dash: false, run: false, aim: null };
const SLASH = { ...IDLE, slash: true };
const DASH = { ...IDLE, dash: true };
const FREE = () => {};

/** A body with only what Player touches, remembering the reach it was told. */
function fakeModel() {
  const position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
  return {
    root: { position },
    reach: null,
    setFacing() {}, setVisible() {}, setShade() {}, setBladeReady() {}, animate() {},
    setReach(reach) { this.reach = reach; },
    echoReach: null, echoShown: false,
    setEchoReach(reach) { this.echoReach = reach; },
    lastEcho: null,
    showEcho(progress) { this.lastEcho = progress; if (progress !== null) this.echoShown = true; },
  };
}

const createPlayer = () => {
  const model = fakeModel();
  const player = new Player({ model });
  player.place(0, 0);
  return { player, model };
};
const tuningWith = (...ids) => {
  const powers = new Powers(POWERS);
  for (const id of ids) powers.raise(id);
  return powers.playerTuning(PLAYER);
};
const enemyAt = (z) => ({ position: { x: 0, z } });
/** Swings, then reports whether the blade caught a target straight ahead at `z`. */
function slashReaches(player, z) {
  const target = enemyAt(z);
  player.update(STEP, SLASH, FREE);
  for (let t = 0; t < PLAYER.slashSeconds; t += STEP) {
    if (player.tryStrike(target)) return true;
    player.update(STEP, IDLE, FREE);
  }
  return false;
}

test('the model is told the base reach at start', () => {
  assert.equal(createPlayer().model.reach, PLAYER.reach);
});

test('Long Reach lets the slash catch what the base reach misses', () => {
  const far = PLAYER.reach + 0.2;
  const { player } = createPlayer();
  assert.equal(slashReaches(player, far), false);
  const { player: reaching, model } = createPlayer();
  reaching.retune(tuningWith('longReach'));
  assert.equal(model.reach, POWERS.longReach.levels[0].reach);
  assert.equal(slashReaches(reaching, far), true);
});

test('Iron Will adds a filled heart', () => {
  const { player } = createPlayer();
  player.retune(tuningWith('ironWill'));
  assert.equal(player.health.max, 4);
  assert.equal(player.health.current, 4);
});

test('the draw-cut distance follows the tuning', () => {
  const { player } = createPlayer();
  assert.equal(player.drawCutDistance, PLAYER.drawCut.distance);
  player.retune(tuningWith('longCut'));
  assert.equal(player.drawCutDistance, 7);
});

test('Shadow Step III dashes twice in a row', () => {
  const { player } = createPlayer();
  player.retune(tuningWith('shadowStep', 'shadowStep', 'shadowStep'));
  player.update(STEP, DASH, FREE);
  for (let t = 0; t < PLAYER.dash.seconds + STEP; t += STEP) player.update(STEP, IDLE, FREE);
  player.update(STEP, DASH, FREE);
  assert.equal(player.isDashing, true);
});

test('retuning back to base takes the extra hearts away', () => {
  const { player } = createPlayer();
  player.retune(tuningWith('ironWill', 'ironWill'));
  player.retune(PLAYER);
  player.place(0, 0);
  assert.equal(player.health.max, 3);
  assert.equal(player.health.current, 3);
});

test('a fallen ninja\'s blade cuts nothing, even if he fell mid-swing', () => {
  const { player } = createPlayer();
  player.retune({ ...PLAYER, maxHealth: 1 });
  player.place(0, 0);
  const target = enemyAt(1);
  player.update(STEP, SLASH, FREE);
  // Into the strike window, where the blade is live.
  for (let t = 0; t < PLAYER.slashSeconds * PLAYER.strikeWindow[0] + STEP; t += STEP) player.update(STEP, IDLE, FREE);
  player.receiveHit();
  player.update(STEP, IDLE, FREE);
  assert.equal(player.isAlive, false);
  assert.equal(player.tryStrike(target), false);
});

/** Counts how many times the echo of one slash catches a target straight ahead at `z`. */
function echoHits(player, z) {
  const target = enemyAt(z);
  let hits = 0;
  player.update(STEP, SLASH, FREE);
  for (let t = 0; t < 1; t += STEP) {
    if (player.tryEchoStrike(target)) hits++;
    player.update(STEP, IDLE, FREE);
  }
  return hits;
}

test('without Twin Fang there is no echo', () => {
  const { player, model } = createPlayer();
  assert.equal(echoHits(player, 1), 0);
  assert.equal(model.echoShown, false);
});

test('Twin Fang echoes each slash once, at its share of the reach', () => {
  const { player, model } = createPlayer();
  player.retune(tuningWith('twinFang'));
  const echoReach = PLAYER.reach * POWERS.twinFang.levels[0].echoReachShare;
  assert.equal(model.echoReach, echoReach);
  assert.equal(echoHits(player, echoReach - 0.1), 1);
  assert.equal(model.echoShown, true);
  assert.equal(echoHits(player, echoReach + 0.1), 0);
});

const touching = (player) => ({ position: { x: 0, z: player.radius + 0.3 }, radius: 0.35 });

test('a dash cuts a touching enemy once when the power allows it', () => {
  const { player } = createPlayer();
  const enemy = touching(player);
  assert.equal(player.tryDashCut(enemy, true), false);
  player.update(STEP, DASH, FREE);
  enemy.position.z = player.position.z + player.radius;
  assert.equal(player.tryDashCut(enemy, false), false);
  assert.equal(player.tryDashCut(enemy, true), true);
  assert.equal(player.tryDashCut(enemy, true), false);
});

test('a dash does not cut what it does not touch', () => {
  const { player } = createPlayer();
  player.update(STEP, DASH, FREE);
  assert.equal(player.tryDashCut({ position: { x: 5, z: 5 }, radius: 0.35 }, true), false);
});

test('a refunded dash can go again at once', () => {
  const { player } = createPlayer();
  player.update(STEP, DASH, FREE);
  for (let t = 0; t < PLAYER.dash.seconds + STEP; t += STEP) player.update(STEP, IDLE, FREE);
  player.refundDash();
  player.update(STEP, DASH, FREE);
  assert.equal(player.isDashing, true);
});

test('the echo arc goes when he falls mid-echo', () => {
  const { player, model } = createPlayer();
  player.retune({ ...tuningWith('twinFang'), maxHealth: 1 });
  player.place(0, 0);
  player.update(STEP, SLASH, FREE);
  for (let t = 0; t < PLAYER.echoDelaySeconds + 0.05; t += STEP) player.update(STEP, IDLE, FREE);
  assert.notEqual(model.lastEcho, null);
  player.receiveHit();
  player.update(STEP, IDLE, FREE);
  assert.equal(model.lastEcho, null);
});

test('the live slash cuts an arrow in its arc, not one behind him or when idle', () => {
  const { player } = createPlayer();
  assert.equal(player.cutsArrow({ x: 0, z: 1 }), false);
  player.update(STEP, SLASH, FREE);
  for (let t = 0; t < PLAYER.slashSeconds * 0.4; t += STEP) player.update(STEP, IDLE, FREE);
  assert.equal(player.cutsArrow({ x: 0, z: 1 }), true);
  assert.equal(player.cutsArrow({ x: 0, z: -2 }), false);
});
