import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../src/audio/GameAudio.js';

/** Remembers the master level and the game's level under it (the menu's sounds skip the latter). */
const levelSynth = () => ({
  level: 1, gameLevel: 1, setLevel(level) { this.level = level; }, setGameLevel(level) { this.gameLevel = level; },
  resume() {}, loopNoise() {},
});
/** Remembers only whether the game is silent. */
const fakeSynth = () => ({ get muted() { return this.level === 0 || this.gameLevel === 0; }, ...levelSynth() });

test('every ground has its own footstep', () => {
  const played = [];
  const synth = { ...levelSynth(), tone: (spec) => played.push({ tone: spec }), noise: (spec) => played.push({ noise: spec }) };
  const audio = new GameAudio(synth);
  const sounds = ['grass', 'wood', 'stone', 'earth'].map((ground) => {
    played.length = 0;
    audio.footstep(ground);
    assert.ok(played.length > 0, ground);
    return JSON.stringify(played);
  });
  assert.equal(new Set(sounds).size, 4);
});

test('pausing silences everything, the wind too, and resuming brings it back', () => {
  const synth = fakeSynth();
  const audio = new GameAudio(synth);
  audio.setPaused(true);
  assert.equal(synth.muted, true);
  audio.setPaused(false);
  assert.equal(synth.muted, false);
});

test('a game muted with M stays silent after a pause ends', () => {
  const synth = fakeSynth();
  const audio = new GameAudio(synth);
  audio.toggleMute();
  audio.setPaused(true);
  audio.setPaused(false);
  assert.equal(synth.muted, true);
});

test('the volume sets the master level, and mute still silences it', () => {
  const synth = levelSynth();
  const audio = new GameAudio(synth);
  audio.setVolume(0.4);
  assert.equal(synth.level, 0.4);
  audio.toggleMute();
  assert.equal(synth.level, 0);
  audio.toggleMute();
  assert.equal(synth.level, 0.4);
});

test('pause silences the game but not the menu, so its sounds and the volume chime are heard at the set volume', () => {
  const played = [];
  const synth = { ...levelSynth(), tone: (spec) => played.push(spec), noise: (spec) => played.push(spec) };
  const audio = new GameAudio(synth);
  audio.setVolume(0.4);
  audio.setPaused(true);
  assert.equal(synth.gameLevel, 0);
  assert.equal(synth.level, 0.4);
  audio.menuMove();
  audio.menuSelect();
  audio.volumeSample();
  assert.ok(played.length >= 3);
  assert.ok(played.every((spec) => spec.menu === true), 'menu sounds go to the menu, past the pause');
  played.length = 0;
  audio.slash();
  assert.ok(played.every((spec) => !spec.menu), 'game sounds stay under the pause');
});

test('a page in the background is silent on every screen, and comes back as it was', () => {
  const synth = levelSynth();
  const audio = new GameAudio(synth);
  audio.setVolume(0.4);
  audio.setPageActive(false);
  assert.equal(synth.level, 0);
  audio.setPageActive(true);
  assert.equal(synth.level, 0.4);
  audio.toggleMute();
  audio.setPageActive(false);
  audio.setPageActive(true);
  assert.equal(synth.level, 0, 'M stays on');
});
