import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/actors/Player.js';
import { Battle } from '../src/game/Battle.js';
import { Powers } from '../src/rules/Powers.js';
import { createRandom } from '../src/rules/random.js';
import { PLAYER, POWERS } from '../src/rules/tuning.js';
import { START } from '../src/world/layout.js';

const STEP = 1 / 60;

// A small world for Battle: a real Player on a fake body, scripted input, a flat camera and hand-placed enemies.
function fakeModel() {
  const position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
  return {
    root: { position },
    setFacing() {}, setVisible() {}, setShade() {}, setBladeReady() {}, animate() {}, setReach() {},
    setEchoReach() {}, showEcho() {},
  };
}
function scriptedInput() {
  return {
    dash: false,
    moveAxis: () => ({ x: 0, y: 0 }), consumeSlash: () => false, isSlashHeld: () => false, isRunHeld: () => false,
    aimScreen: () => null, consumeDash() { const dash = this.dash; this.dash = false; return dash; },
  };
}
const flatCamera = { groundBasis: () => ({ forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } }), groundPointAt: () => null };
/** A goblin standing still that falls to one hit. */
function standingGoblin(x, z) {
  return {
    kind: 'goblin', position: { x, z }, radius: 0.35, isAlive: true, life: 1, hits: 0,
    update: () => false, takeSlam: () => false, hold() {}, cutDown: () => 'ignored',
    takeHit() { if (!this.isAlive) return 'ignored'; this.hits++; this.isAlive = false; return 'killed'; },
  };
}
function setup(...powerIds) {
  const powers = new Powers(POWERS);
  for (const id of powerIds) powers.raise(id);
  const player = new Player({ model: fakeModel() });
  player.retune({ ...powers.playerTuning(PLAYER), maxHealth: 1 });
  player.place(START.x, START.z);
  const enemies = [];
  const pool = { all: enemies, acquire: () => { throw new Error('no spawns in these tests'); } };
  const input = scriptedInput();
  const seen = { ghostBursts: 0, kills: 0 };
  const events = new Proxy({}, {
    get: (_, name) => (...args) => {
      if (name === 'onGhostBurst') seen.ghostBursts++;
      if (name === 'onEnemyHit' && args[1]) seen.kills++;
    },
  });
  const battle = new Battle({ player, pool, input, cameraRig: flatCamera, random: createRandom(1), powers, events });
  return { battle, player, enemies, input, seen };
}
const run = (battle, seconds) => { for (let t = 0; t < seconds; t += STEP) battle.update(STEP); };

/** Dashes, then puts a goblin beside the path, within a ghost's ring but clear of his body. */
function dashPastAGoblin({ battle, player, enemies, input }) {
  input.dash = true;
  run(battle, PLAYER.dash.seconds + STEP);
  const goblin = standingGoblin(player.position.x + 1.2, player.position.z - 1);
  enemies.push(goblin);
  return goblin;
}

test('ghosts a dash leaves cut a goblin beside the path', () => {
  const world = setup('ghostTrail');
  const goblin = dashPastAGoblin(world);
  run(world.battle, 1);
  assert.equal(goblin.isAlive, false);
});

test('ghosts left behind do not cut once he has fallen', () => {
  const world = setup('ghostTrail');
  const goblin = dashPastAGoblin(world);
  world.player.receiveHit();
  assert.equal(world.player.isAlive, false);
  run(world.battle, 1);
  assert.equal(goblin.isAlive, true);
  assert.equal(world.seen.ghostBursts, 0);
});
