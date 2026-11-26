import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MusicScore, musicTension, IN_SCALE } from '../src/rules/MusicScore.js';
import { createRandom } from '../src/rules/random.js';

const FRAME = 1 / 60;

/** Plays `seconds` of the score at one tension; returns the notes it plucked. */
function play(score, seconds, tension) {
  const notes = [];
  for (let t = 0; t < seconds; t += FRAME) {
    const note = score.update(FRAME, tension);
    if (note) notes.push({ ...note });
  }
  return notes;
}

test('the title is calm, and each level of waves is tenser, up to a limit', () => {
  assert.equal(musicTension(0), 0);
  assert.equal(musicTension(1), 0, 'waves 1-2 are level 1');
  assert.ok(musicTension(3) > musicTension(2));
  assert.ok(musicTension(9) > musicTension(3));
  assert.equal(musicTension(200), 1);
});

test('a tenser fight plucks notes more often', () => {
  const calm = play(new MusicScore(createRandom(1)), 120, 0).length;
  const tense = play(new MusicScore(createRandom(1)), 120, 1).length;
  assert.ok(calm >= 8, `calm plucked ${calm}`);
  assert.ok(tense > calm * 2, `calm ${calm}, tense ${tense}`);
});

test('every note is on the scale, and tension takes the notes higher', () => {
  const steps = (notes) => notes.map((note) => note.semitones);
  const average = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const calm = steps(play(new MusicScore(createRandom(2)), 300, 0));
  const tense = steps(play(new MusicScore(createRandom(2)), 300, 1));
  for (const semitones of [...calm, ...tense]) assert.ok(IN_SCALE.includes(((semitones % 12) + 12) % 12), `${semitones}`);
  assert.ok(average(tense) > average(calm));
});

test('no note comes right on top of the last', () => {
  let since = 0;
  let shortest = Infinity;
  const score = new MusicScore(createRandom(3));
  for (let t = 0; t < 120; t += FRAME) {
    since += FRAME;
    if (!score.update(FRAME, 1)) continue;
    shortest = Math.min(shortest, since);
    since = 0;
  }
  assert.ok(shortest > 0.5, `${shortest} s`);
});
