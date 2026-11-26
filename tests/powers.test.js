import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Powers } from '../src/rules/Powers.js';
import { createRandom } from '../src/rules/random.js';
import { POWERS, PLAYER } from '../src/rules/tuning.js';

const CATALOG = {
  longReach: { name: 'Sharp', levels: [{ reach: 3, line: 'a' }, { reach: 4, line: 'b' }, { reach: 5, line: 'c' }] },
  ironWill: { name: 'Tough', levels: [{ maxHealth: 4, line: 'd' }, { maxHealth: 5, line: 'e' }] },
  shadowStep: { name: 'Quick', levels: [{ dashCooldownSeconds: 0.3, dashCharges: 2, line: 'f' }] },
};
const create = () => new Powers(CATALOG);
const raise = (powers, id, times) => { for (let i = 0; i < times; i++) powers.raise(id); };

test('a run starts with no powers', () => {
  const powers = create();
  assert.equal(powers.level('longReach'), 0);
  assert.deepEqual(powers.taken, []);
});

test('picking a power again levels it up', () => {
  const powers = create();
  raise(powers, 'longReach', 2);
  assert.equal(powers.level('longReach'), 2);
  assert.deepEqual(powers.taken, [{ name: 'Sharp', level: 2 }]);
});

test('a power cannot be raised past its last level', () => {
  const powers = create();
  raise(powers, 'ironWill', 2);
  assert.throws(() => powers.raise('ironWill'), /last level/);
});

test('an unknown power is an error', () => {
  assert.throws(() => create().raise('flying'), /unknown/);
});

test('offers distinct cards, each the next level of its power', () => {
  const powers = create();
  powers.raise('longReach');
  const cards = powers.offer(createRandom(7), 3);
  assert.equal(cards.length, 3);
  assert.equal(new Set(cards.map((card) => card.id)).size, 3);
  const sharp = cards.find((card) => card.id === 'longReach');
  assert.deepEqual(sharp, { id: 'longReach', name: 'Sharp', level: 2, line: 'b' });
});

test('a maxed power is never offered, and fewer cards show when fewer powers are left', () => {
  const powers = create();
  raise(powers, 'ironWill', 2);
  powers.raise('shadowStep');
  for (let seed = 1; seed < 20; seed++) {
    assert.deepEqual(powers.offer(createRandom(seed), 3).map((card) => card.id), ['longReach']);
  }
});

test('no cards once every power is maxed', () => {
  const powers = create();
  raise(powers, 'longReach', 3);
  raise(powers, 'ironWill', 2);
  powers.raise('shadowStep');
  assert.deepEqual(powers.offer(createRandom(1), 3), []);
});

test('the offer depends on the seed only', () => {
  const ids = (seed) => new Powers(POWERS).offer(createRandom(seed), 3).map((card) => card.id);
  assert.deepEqual(ids(42), ids(42));
});

test('every catalog power shows up in offers', () => {
  const seen = new Set();
  for (let seed = 1; seed < 200; seed++) for (const card of new Powers(POWERS).offer(createRandom(seed), 3)) seen.add(card.id);
  assert.deepEqual([...seen].sort(), Object.keys(POWERS).sort());
});

test('without powers the player keeps the base tuning', () => {
  assert.deepEqual(new Powers(POWERS).playerTuning(PLAYER), PLAYER);
});

test('powers change the player tuning they cover and leave the rest', () => {
  const powers = create();
  raise(powers, 'longReach', 2);
  powers.raise('ironWill');
  powers.raise('shadowStep');
  const tuning = powers.playerTuning(PLAYER);
  assert.equal(tuning.reach, 4);
  assert.equal(tuning.maxHealth, 4);
  assert.equal(tuning.dash.cooldownSeconds, 0.3);
  assert.equal(tuning.dash.charges, 2);
  assert.equal(tuning.dash.speed, PLAYER.dash.speed);
  assert.equal(tuning.speed, PLAYER.speed);
  assert.equal(tuning.drawCut.distance, PLAYER.drawCut.distance);
});

test('reset takes every power away', () => {
  const powers = create();
  powers.raise('longReach');
  powers.reset();
  assert.equal(powers.level('longReach'), 0);
});

test('Blood Edge sets the heal chance per kill', () => {
  const powers = new Powers(POWERS);
  assert.equal(powers.healChance, 0);
  powers.raise('bloodEdge');
  assert.equal(powers.healChance, POWERS.bloodEdge.levels[0].healChance);
});

test('Focus lengthens slow motion, then also slows time on big chains', () => {
  const powers = new Powers(POWERS);
  assert.equal(powers.slowMotionSeconds(0.6), 0.6);
  assert.equal(powers.slowsOnCombo(10), false);
  powers.raise('focus');
  assert.equal(powers.slowMotionSeconds(0.6), POWERS.focus.levels[0].slowMotionSeconds);
  assert.equal(powers.slowsOnCombo(10), false);
  powers.raise('focus');
  assert.equal(powers.slowsOnCombo(10), true);
  assert.equal(powers.slowsOnCombo(5), false);
  powers.raise('focus');
  assert.equal(powers.slowsOnCombo(5), true);
  assert.equal(powers.slowsOnCombo(7), false);
});

test('Iron Will stops at five hearts', () => {
  const powers = new Powers(POWERS);
  powers.raise('ironWill');
  powers.raise('ironWill');
  assert.equal(powers.playerTuning(PLAYER).maxHealth, 5);
  assert.equal(powers.offer(createRandom(3), 99).some((card) => card.id === 'ironWill'), false);
});

test('Focus chain slow motion is short', () => {
  const powers = new Powers(POWERS);
  powers.raise('focus');
  powers.raise('focus');
  assert.equal(powers.comboSlowSeconds, 0.35);
});

test('the base draw-cut is 5 and Long Cut takes it to 7, 9, 11', () => {
  const powers = new Powers(POWERS);
  const distance = () => powers.playerTuning(PLAYER).drawCut.distance;
  assert.equal(distance(), 5);
  for (const expected of [7, 9, 11]) {
    powers.raise('longCut');
    assert.equal(distance(), expected);
  }
});

test('Shadow Step III gives two dash charges', () => {
  const powers = new Powers(POWERS);
  for (let i = 0; i < 3; i++) powers.raise('shadowStep');
  assert.equal(powers.playerTuning(PLAYER).dash.charges, 2);
});

test('there is no Execution power', () => assert.equal('execution' in POWERS, false));

test('Twin Fang sets how far the echo reaches, as a share of the slash', () => {
  const powers = new Powers(POWERS);
  const share = () => powers.playerTuning(PLAYER).echoReachShare;
  assert.equal(share(), 0);
  for (const expected of [0.7, 0.85, 1]) {
    powers.raise('twinFang');
    assert.equal(share(), expected);
  }
});

test('Phantom Dash cuts goblins, then trolls too, then refunds the dash on a kill', () => {
  const powers = new Powers(POWERS);
  assert.equal(powers.dashCuts('goblin'), false);
  powers.raise('phantomDash');
  assert.equal(powers.dashCuts('goblin'), true);
  assert.equal(powers.dashCuts('troll'), false);
  assert.equal(powers.dashKillRefunds, false);
  powers.raise('phantomDash');
  assert.equal(powers.dashCuts('troll'), true);
  assert.equal(powers.dashKillRefunds, false);
  powers.raise('phantomDash');
  assert.equal(powers.dashKillRefunds, true);
});

test('Ghost Trail widens its cutting rings', () => {
  const powers = new Powers(POWERS);
  assert.equal(powers.ghostRadius, 0);
  for (const expected of [1, 1.4, 1.8]) {
    powers.raise('ghostTrail');
    assert.equal(powers.ghostRadius, expected);
  }
});

test('Crimson Wave runs further each level', () => {
  const powers = new Powers(POWERS);
  assert.equal(powers.waveLength, 0);
  for (const expected of [3, 5, 7]) {
    powers.raise('crimsonWave');
    assert.equal(powers.waveLength, expected);
  }
});

test('Phantom Dash II promises a cut, not passing through: a troll’s body still stops the dash', () => {
  assert.equal(POWERS.phantomDash.levels[1].line, 'Your dash cuts trolls too.');
});

test('Phantom Dash treats the boss like a troll', () => {
  const powers = new Powers(POWERS);
  powers.raise('phantomDash');
  assert.equal(powers.dashCuts('boss'), false);
  powers.raise('phantomDash');
  assert.equal(powers.dashCuts('boss'), true);
});
