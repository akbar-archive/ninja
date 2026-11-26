import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PauseMenu } from '../src/game/PauseMenu.js';
import { Settings, VOLUME_STEPS } from '../src/game/Settings.js';

const memoryStorage = () => ({ saved: {}, getItem(key) { return this.saved[key] ?? null; }, setItem(key, v) { this.saved[key] = v; } });

function setup() {
  const input = { rows: 0, values: 0, confirm: false,
    consumeMenuRow() { const r = this.rows; this.rows = 0; return r; },
    consumeMenuValue() { const v = this.values; this.values = 0; return v; },
    consumeCardConfirm() { const c = this.confirm; this.confirm = false; return c; } };
  const view = { handlers: null, shown: null,
    showPause(handlers) { this.handlers = handlers; }, renderPause(state) { this.shown = state; } };
  const changes = [];
  const settings = new Settings(memoryStorage());
  const menu = new PauseMenu({ settings, input, view, onChange: (row) => changes.push(row) });
  menu.open();
  return { menu, input, view, settings, changes };
}

test('it opens on Resume, showing the saved volume and quality', () => {
  const { view } = setup();
  assert.deepEqual(view.shown, { selected: 'resume', volume: VOLUME_STEPS, volumeSteps: VOLUME_STEPS, quality: 'Auto' });
});

test('confirming Resume resumes', () => {
  const { menu, input } = setup();
  assert.equal(menu.update(), false);
  input.confirm = true;
  assert.equal(menu.update(), true);
});

test('down then left turns the volume down and says so', () => {
  const { menu, input, view, settings, changes } = setup();
  input.rows = 1;
  menu.update();
  assert.equal(view.shown.selected, 'volume');
  input.values = -1;
  menu.update();
  assert.equal(settings.volume, VOLUME_STEPS - 1);
  assert.equal(view.shown.volume, VOLUME_STEPS - 1);
  assert.deepEqual(changes, ['volume']);
});

test('the rows wrap round, and left or right on Resume changes nothing', () => {
  const { menu, input, view, changes } = setup();
  input.rows = -1;
  menu.update();
  assert.equal(view.shown.selected, 'quality');
  input.rows = 1;
  menu.update();
  input.values = 1;
  menu.update();
  assert.equal(view.shown.selected, 'resume');
  assert.deepEqual(changes, []);
});

test('the arrows and the Resume button work by click or tap too', () => {
  const { menu, view, settings, changes } = setup();
  view.handlers.onStep('quality', 1);
  assert.equal(settings.quality.name, 'High');
  assert.equal(view.shown.quality, 'High');
  assert.deepEqual(changes, ['quality']);
  view.handlers.onResume();
  assert.equal(menu.update(), true);
  assert.equal(menu.update(), false, 'a resume is taken once');
});
