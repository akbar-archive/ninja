import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Music } from '../src/audio/Music.js';

/** A Synth that remembers its drones' settings, the plucks and the music level. */
function fakeSynth() {
  const synth = {
    drones: [], plucks: [], musicLevel: 1,
    drone({ frequency }) {
      const drone = { frequency, gain: 0, sets: 0, set(values) { Object.assign(this, values); this.sets++; } };
      synth.drones.push(drone);
      return drone;
    },
    pluck(note) { synth.plucks.push(note); },
    setMusicLevel(level) { synth.musicLevel = level; },
  };
  return synth;
}
const silentScore = { update: () => null };
const loud = (drones) => drones.filter((drone) => drone.gain > 0).length;

function setup(score = silentScore) {
  const synth = fakeSynth();
  const music = new Music(synth, score);
  music.start();
  return { synth, music };
}

test('the title is a lone drone; later waves add voices and open it up', () => {
  const { synth, music } = setup();
  music.update(0.1, { wave: 0, boss: false, stance: false });
  const calm = { voices: loud(synth.drones), brightness: synth.drones[0].brightness };
  music.update(0.1, { wave: 14, boss: false, stance: false });
  assert.equal(calm.voices, 1);
  assert.ok(loud(synth.drones) > calm.voices);
  assert.ok(synth.drones[0].brightness > calm.brightness);
});

test('a boss wave adds the clashing voice and darkens the drone', () => {
  const { synth, music } = setup();
  music.update(0.1, { wave: 5, boss: false, stance: false });
  const before = { voices: loud(synth.drones), brightness: synth.drones[0].brightness };
  music.update(0.1, { wave: 5, boss: true, stance: false });
  assert.equal(loud(synth.drones), before.voices + 1);
  assert.ok(synth.drones[0].brightness < before.brightness);
});

test('the stance softens the music and leaving it brings it back', () => {
  const { synth, music } = setup();
  music.update(0.1, { wave: 3, boss: false, stance: true });
  assert.ok(synth.musicLevel < 0.5);
  music.update(0.1, { wave: 3, boss: false, stance: false });
  assert.equal(synth.musicLevel, 1);
});

test('the drone is only retuned when the mood changes', () => {
  const { synth, music } = setup();
  for (let i = 0; i < 10; i++) music.update(0.1, { wave: 3, boss: false, stance: false });
  assert.ok(synth.drones.every((drone) => drone.sets === 1));
});

test('the score\'s notes are plucked, higher notes higher in pitch', () => {
  const notes = [{ semitones: 0, strength: 1 }, { semitones: 7, strength: 0.5 }];
  const { synth, music } = setup({ update: () => notes.shift() ?? null });
  music.update(0.1, { wave: 1, boss: false, stance: false });
  music.update(0.1, { wave: 1, boss: false, stance: false });
  music.update(0.1, { wave: 1, boss: false, stance: false });
  assert.equal(synth.plucks.length, 2);
  assert.ok(synth.plucks[1].frequency > synth.plucks[0].frequency);
  assert.ok(synth.plucks[1].gain < synth.plucks[0].gain);
});
