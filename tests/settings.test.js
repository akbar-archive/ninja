import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Settings, VOLUME_STEPS } from '../src/game/Settings.js';

const memoryStorage = (saved = {}) => ({
  saved, getItem(key) { return this.saved[key] ?? null; }, setItem(key, value) { this.saved[key] = value; },
});

test('a first visit plays at full volume on auto quality', () => {
  const settings = new Settings(memoryStorage());
  assert.equal(settings.volume, VOLUME_STEPS);
  assert.equal(settings.volumeShare, 1);
  assert.equal(settings.quality.name, 'Auto');
  assert.equal(settings.quality.level, null);
});

test('volume steps between silent and full, never past either', () => {
  const settings = new Settings(memoryStorage());
  settings.stepVolume(1);
  assert.equal(settings.volume, VOLUME_STEPS);
  settings.stepVolume(-3);
  assert.equal(settings.volumeShare, (VOLUME_STEPS - 3) / VOLUME_STEPS);
  for (let i = 0; i < 20; i++) settings.stepVolume(-1);
  assert.equal(settings.volume, 0);
});

test('quality goes round Auto, High, Medium, Low, each but Auto holding one fixed level', () => {
  const settings = new Settings(memoryStorage());
  const names = [];
  for (let i = 0; i < 4; i++) {
    settings.stepQuality(1);
    names.push(settings.quality.name);
  }
  assert.deepEqual(names, ['High', 'Medium', 'Low', 'Auto']);
  settings.stepQuality(-1);
  assert.equal(settings.quality.name, 'Low');
  assert.equal(settings.quality.level, 3);
});

test('the choices survive a reload', () => {
  const storage = memoryStorage();
  const settings = new Settings(storage);
  settings.stepVolume(-4);
  settings.stepQuality(2);
  const reloaded = new Settings(storage);
  assert.equal(reloaded.volume, VOLUME_STEPS - 4);
  assert.equal(reloaded.quality.name, 'Medium');
});

test('corrupt or unreadable storage gives the defaults', () => {
  assert.equal(new Settings(memoryStorage({ 'ascii-ninja.settings': '{oops' })).volume, VOLUME_STEPS);
  const odd = new Settings(memoryStorage({ 'ascii-ninja.settings': '{"volume":99,"quality":"Ultra"}' }));
  assert.equal(odd.volume, VOLUME_STEPS);
  assert.equal(odd.quality.name, 'Auto');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const settings = new Settings(broken);
  assert.doesNotThrow(() => settings.stepVolume(-1));
  assert.equal(settings.volume, VOLUME_STEPS - 1);
});
