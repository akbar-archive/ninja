import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../src/audio/GameAudio.js';

/** Remembers the master level. */
const levelSynth = () => ({ level: 1, setLevel(level) { this.level = level; }, resume() {}, loopNoise() {} });
/** Remembers only whether the master is silent. */
const fakeSynth = () => ({ get muted() { return this.level === 0; }, ...levelSynth() });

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

test('the volume sets the master level, and mute or pause still silence it', () => {
  const synth = levelSynth();
  const audio = new GameAudio(synth);
  audio.setVolume(0.4);
  assert.equal(synth.level, 0.4);
  audio.setPaused(true);
  assert.equal(synth.level, 0);
  audio.setPaused(false);
  audio.toggleMute();
  assert.equal(synth.level, 0);
  audio.toggleMute();
  assert.equal(synth.level, 0.4);
});
