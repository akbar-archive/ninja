import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../src/audio/GameAudio.js';

/** Remembers only whether the master is muted. */
const fakeSynth = () => ({ muted: false, setMuted(muted) { this.muted = muted; }, resume() {}, loopNoise() {} });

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
