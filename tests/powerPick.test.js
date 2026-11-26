import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PowerPick } from '../src/game/PowerPick.js';
import { Powers } from '../src/rules/Powers.js';
import { createRandom } from '../src/rules/random.js';
import { CARDS_OFFERED, POWERS } from '../src/rules/tuning.js';

const FRAME = 1 / 60;
const OUTRO_LIMIT_SECONDS = 3;

/** Records what the pick asked of the card screen; `click(i)` stands in for a tap on a card. */
function fakeCards() {
  return {
    shown: null, chosen: [], hidden: false, onPick: null, selected: null,
    show(cards, onPick) { this.shown = cards; this.onPick = onPick; },
    select(index) { this.selected = index; },
    choose(index) { this.chosen.push(index); },
    hide() { this.hidden = true; },
    click(index) { this.onPick(index); },
  };
}
function fakeInput() {
  return {
    key: -1, step: 0, confirm: false, drains: 0,
    consumeCardPick() { const key = this.key; this.key = -1; return key; },
    consumeCardStep() { const step = this.step; this.step = 0; return step; },
    consumeCardConfirm() { const confirm = this.confirm; this.confirm = false; return confirm; },
    drain() { this.drains++; },
  };
}
function setup(powers = new Powers(POWERS)) {
  const cards = fakeCards();
  const input = fakeInput();
  const player = { tunings: [], retune(tuning) { this.tunings.push(tuning); } };
  const effects = { log: [], begin() { this.log.push('begin'); }, chosen() { this.log.push('chosen'); }, end() { this.log.push('end'); } };
  const pick = new PowerPick({ powers, random: createRandom(5), cards, input, player, effects });
  return { pick, powers, cards, input, player, effects };
}
/** Runs frames until the pick reports it is over; returns the seconds that took. */
function finish(pick) {
  let seconds = 0;
  while (!pick.update(FRAME)) {
    seconds += FRAME;
    if (seconds > OUTRO_LIMIT_SECONDS) throw new Error('the pick never finished');
  }
  return seconds;
}

test('shows the offered cards and starts the moment', () => {
  const { pick, cards, input, effects } = setup();
  assert.equal(pick.begin(), true);
  assert.equal(cards.shown.length, CARDS_OFFERED);
  assert.deepEqual(effects.log, ['begin']);
  assert.equal(input.drains, 1);
});

test('with every power maxed there is no pick at all', () => {
  const powers = new Powers(POWERS);
  for (const [id, { levels }] of Object.entries(POWERS)) for (let i = 0; i < levels.length; i++) powers.raise(id);
  const { pick, cards, effects } = setup(powers);
  assert.equal(pick.begin(), false);
  assert.equal(cards.shown, null);
  assert.deepEqual(effects.log, []);
});

test('waits for a choice', () => {
  const { pick } = setup();
  pick.begin();
  for (let i = 0; i < 300; i++) assert.equal(pick.update(FRAME), false);
});

test('a key picks: the power levels up and the ninja is retuned', () => {
  const { pick, powers, cards, input, player, effects } = setup();
  pick.begin();
  input.key = 1;
  pick.update(FRAME);
  const { id } = cards.shown[1];
  assert.equal(powers.level(id), 1);
  assert.equal(player.tunings.length, 1);
  assert.deepEqual(cards.chosen, [1]);
  assert.deepEqual(effects.log, ['begin', 'chosen']);
});

test('a tap on a card picks it', () => {
  const { pick, powers, cards } = setup();
  pick.begin();
  cards.click(2);
  assert.equal(powers.level(cards.shown[2].id), 1);
  assert.deepEqual(cards.chosen, [2]);
});

test('only the first choice counts', () => {
  const { pick, powers, cards, input } = setup();
  pick.begin();
  cards.click(0);
  input.key = 2;
  pick.update(FRAME);
  cards.click(1);
  assert.deepEqual(cards.chosen, [0]);
  assert.equal(powers.level(cards.shown[2].id), 0);
  assert.equal(powers.level(cards.shown[1].id), 0);
});

test('a key past the cards shown is ignored', () => {
  const powers = new Powers(POWERS);
  const ids = Object.keys(POWERS);
  for (const id of ids.slice(1)) for (let i = 0; i < POWERS[id].levels.length; i++) powers.raise(id);
  const { pick, cards, input } = setup(powers);
  pick.begin();
  assert.equal(cards.shown.length, 1);
  input.key = 2;
  pick.update(FRAME);
  assert.deepEqual(cards.chosen, []);
});

test('after the choice the cards linger, then the moment ends and input is cleared', () => {
  const { pick, cards, input, effects } = setup();
  pick.begin();
  cards.click(0);
  const seconds = finish(pick);
  assert.ok(seconds > 0.5, `ended after ${seconds} s`);
  assert.equal(cards.hidden, true);
  assert.deepEqual(effects.log, ['begin', 'chosen', 'end']);
  assert.equal(input.drains, 2);
});

test('the first card starts selected', () => {
  const { pick, cards } = setup();
  pick.begin();
  assert.equal(cards.selected, 0);
});

test('next and previous move the selection and wrap around', () => {
  const { pick, cards, input } = setup();
  pick.begin();
  const seen = [];
  for (const step of [1, 1, 1, -1, -1]) {
    input.step = step;
    pick.update(FRAME);
    seen.push(cards.selected);
  }
  assert.deepEqual(seen, [1, 2, 0, 2, 1]);
});

test('confirm picks the selected card', () => {
  const { pick, powers, cards, input } = setup();
  pick.begin();
  input.step = -1;
  pick.update(FRAME);
  input.confirm = true;
  pick.update(FRAME);
  assert.deepEqual(cards.chosen, [2]);
  assert.equal(powers.level(cards.shown[2].id), 1);
});

test('the selection does not move after the choice', () => {
  const { pick, cards, input } = setup();
  pick.begin();
  cards.click(1);
  input.step = 1;
  pick.update(FRAME);
  assert.equal(cards.selected, 0);
});

test('play comes back quickly after the choice', () => {
  const { pick, cards } = setup();
  pick.begin();
  cards.click(0);
  assert.ok(finish(pick) <= 0.65);
});
