import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Menus } from '../src/game/Menus.js';
import { Settings, VOLUME_STEPS } from '../src/game/Settings.js';

const memoryStorage = () => ({ saved: {}, getItem(key) { return this.saved[key] ?? null; }, setItem(key, v) { this.saved[key] = v; } });

/** Keys as the player presses them: each call queues presses for the next update. */
function fakeInput() {
  const queue = { rows: 0, values: 0, confirm: false, back: false };
  const take = (key, none) => { const value = queue[key]; queue[key] = none; return value; };
  return {
    queue,
    consumeMenuRow: () => take('rows', 0),
    consumeMenuValue: () => take('values', 0),
    consumeCardConfirm: () => take('confirm', false),
    consumePause: () => take('back', false),
  };
}

function setup() {
  const input = fakeInput();
  const view = {
    pages: [], handlers: null, shown: null,
    showMenu({ page, motion }, handlers) { this.pages.push({ page, motion }); this.handlers = handlers; },
    renderMenu(state) { this.shown = state; },
  };
  const sounds = [];
  const changes = [];
  const settings = new Settings(memoryStorage());
  const menus = new Menus({
    settings, input, view,
    sound: { move: () => sounds.push('move'), select: () => sounds.push('select'), volume: () => sounds.push('volume') },
    onSettingChanged: (row) => changes.push(row),
  });
  /** Presses, then lets the menus read them. */
  const press = (keys) => { Object.assign(input.queue, keys); return menus.update(); };
  return { menus, view, settings, sounds, changes, press };
}

test('the title opens on Play, so Enter or Space starts at once', () => {
  const { menus, view, press } = setup();
  menus.open('title', { best: null });
  assert.equal(view.shown.page, 'title');
  assert.deepEqual(view.shown.rows, ['play', 'guide', 'settings']);
  assert.equal(view.shown.selected, 'play');
  assert.deepEqual(view.shown.info, { best: null });
  assert.equal(press({ confirm: true }), 'play');
});

test('pause offers Resume, Guide, Settings and Quit, and Esc resumes', () => {
  const { menus, view, press } = setup();
  menus.open('pause');
  assert.deepEqual(view.shown.rows, ['resume', 'guide', 'settings', 'quit']);
  assert.equal(press({ back: true }), 'resume');
  press({ rows: 3 });
  assert.equal(press({ confirm: true }), 'quit');
});

test('Settings slides in as its own page, and Esc or Back slides back to where it came from', () => {
  const { menus, view, press } = setup();
  menus.open('pause');
  press({ rows: 2 });
  assert.equal(press({ confirm: true }), null);
  assert.equal(view.shown.page, 'settings');
  assert.deepEqual(view.shown.rows, ['volume', 'quality', 'back']);
  assert.equal(view.pages.at(-1).motion, 'forward');
  assert.equal(press({ back: true }), null, 'Esc on a page goes back, it does not resume');
  assert.equal(view.shown.page, 'pause');
  assert.equal(view.shown.selected, 'settings', 'back where it was');
  assert.equal(view.pages.at(-1).motion, 'back');
  press({ confirm: true });
  press({ rows: -1 });
  assert.equal(view.shown.selected, 'back', 'the rows wrap round');
  press({ confirm: true });
  assert.equal(view.shown.page, 'pause');
});

test('a volume step sounds at its new level (after the change), instead of the tick', () => {
  const { menus, sounds, changes, press } = setup();
  menus.open('title', { best: null });
  press({ rows: 2 });
  press({ confirm: true });
  sounds.length = 0;
  const order = [];
  changes.push = (row) => order.push(`changed ${row}`);
  sounds.push = (sound) => order.push(sound);
  press({ values: -1 });
  assert.deepEqual(order, ['changed volume', 'volume']);
});

test('left and right change the volume and quality, saved and reported at once', () => {
  const { menus, view, settings, changes, press } = setup();
  menus.open('title', { best: null });
  press({ rows: 2 });
  press({ confirm: true });
  press({ values: -2 });
  assert.equal(settings.volume, VOLUME_STEPS - 2);
  assert.equal(view.shown.volume, VOLUME_STEPS - 2);
  press({ rows: 1 });
  press({ values: 1 });
  assert.equal(view.shown.quality, 'High');
  press({ confirm: true });
  assert.equal(view.shown.quality, 'Medium', 'Enter on Quality steps it too');
  assert.deepEqual(changes, ['volume', 'quality', 'quality']);
});

test('the Guide holds How to play and the Enemies, each a page of its own', () => {
  const { menus, view, press } = setup();
  menus.open('title', { best: null });
  press({ rows: 1 });
  press({ confirm: true });
  assert.equal(view.shown.page, 'guide');
  assert.deepEqual(view.shown.rows, ['howTo', 'enemies', 'back']);
  press({ confirm: true });
  assert.equal(view.shown.page, 'howTo');
  press({ confirm: true });
  press({ rows: 1 });
  press({ confirm: true });
  assert.equal(view.shown.page, 'enemies');
  assert.deepEqual(view.shown.rows, ['goblin', 'troll', 'archer', 'boss', 'back']);
  assert.equal(menus.showcase, 'goblin', 'the selected enemy is shown');
  press({ rows: 3 });
  assert.equal(menus.showcase, 'boss');
  assert.equal(press({ confirm: true }), null, 'choosing an enemy does nothing more');
  press({ rows: 1 });
  assert.equal(menus.showcase, null, 'Back shows none');
  press({ back: true });
  assert.equal(view.shown.page, 'guide');
  assert.equal(menus.showcase, null);
});

test('clicking an enemy or the Volume row moves the highlight there, and the keys go on from it', () => {
  const { menus, view, press } = setup();
  menus.open('title', { best: null });
  press({ rows: 1 });
  press({ confirm: true });
  press({ rows: 1 });
  press({ confirm: true });
  view.handlers.onChoose('boss');
  assert.equal(view.shown.selected, 'boss');
  press({ rows: 1 });
  assert.equal(view.shown.selected, 'back');
  press({ back: true });
  press({ back: true });
  press({ rows: 1 });
  press({ confirm: true });
  view.handlers.onChoose('volume');
  assert.equal(view.shown.selected, 'volume');
});

test('the highlight follows the mouse onto a row, with a tick, and stays put on the same row', () => {
  const { menus, view, sounds } = setup();
  menus.open('title', { best: null });
  view.handlers.onSelect('settings');
  assert.equal(view.shown.selected, 'settings');
  assert.deepEqual(sounds, ['move']);
  view.handlers.onSelect('settings');
  assert.deepEqual(sounds, ['move']);
});

test('Esc on the title does nothing; left or right on an action row changes nothing', () => {
  const { menus, view, changes, press } = setup();
  menus.open('title', { best: null });
  assert.equal(press({ back: true }), null);
  press({ values: 1 });
  assert.equal(view.shown.page, 'title');
  assert.deepEqual(changes, []);
});

test('the game over page plays again or goes to the title', () => {
  const { menus, view, press } = setup();
  const info = { stats: { wave: 3 } };
  menus.open('over', info);
  assert.deepEqual(view.shown.rows, ['playAgain', 'title']);
  assert.equal(view.shown.info, info);
  press({ rows: 1 });
  assert.equal(press({ confirm: true }), 'title');
});

test('clicks and taps choose a row at once, or step a setting', () => {
  const { menus, view, settings, press } = setup();
  menus.open('pause');
  view.handlers.onChoose('settings');
  assert.equal(view.shown.page, 'settings');
  view.handlers.onStep('quality', -1);
  assert.equal(settings.quality.name, 'Low');
  view.handlers.onChoose('back');
  view.handlers.onChoose('resume');
  assert.equal(press({}), 'resume');
  assert.equal(press({}), null, 'an action is taken once');
});

test('moving ticks and choosing clicks', () => {
  const { menus, sounds, press } = setup();
  menus.open('title', { best: null });
  press({ rows: 1 });
  press({ confirm: true });
  assert.deepEqual(sounds, ['move', 'select']);
});
