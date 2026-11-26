// The music's notes, chosen as it plays: never a loop, never the same twice.
// The In scale (miyako-bushi), the old Japanese five-note scale: semitones above the root.
export const IN_SCALE = Object.freeze([0, 1, 5, 7, 8]);
// Tension climbs with the difficulty levels (two waves each, rules/difficulty.js): calm at level 1, full from level 8.
const WAVES_PER_LEVEL = 2;
const FULL_TENSION_LEVEL = 8;
// Seconds between plucks: long and loose when calm, closer when tense; each gap varies by ±40%.
const GAP = Object.freeze({ calm: 7, tense: 2.2, spread: 0.4 });
// How far above the root a note may fall (in scale steps): the low octave when calm, a higher one when tense.
const RANGE = Object.freeze({ lowestCalm: 0, lowestTense: 3, width: 7 });
// Phrases move mostly by step: a leap is at most this many scale steps.
const MAX_LEAP = 2;

/** 0 (the title, the first waves) to 1 (a long run): how tense the music is during this wave. */
export function musicTension(wave) {
  if (wave < 1) return 0;
  const level = Math.ceil(wave / WAVES_PER_LEVEL);
  return Math.min(1, (level - 1) / (FULL_TENSION_LEVEL - 1));
}

/**
 * When and which notes the music plucks: a sparse, wandering line on the In scale. It moves by small steps
 * (a melody, not random dots), climbs and quickens with tension. Pure: the random source is injected.
 */
export class MusicScore {
  #random;
  #untilNext;
  #step = 0;
  #note = { semitones: 0, strength: 1 };

  /** @param {() => number} random 0..1 */
  constructor(random) {
    this.#random = random;
    this.#untilNext = this.#gap(0);
  }

  /**
   * @param {number} tension 0..1 (musicTension)
   * @returns {{semitones: number, strength: number}|null} a note to pluck now (semitones above the root; strength
   *   0..1, the accent), or null. The object is reused.
   */
  update(dt, tension) {
    this.#untilNext -= dt;
    if (this.#untilNext > 0) return null;
    this.#untilNext = this.#gap(tension);
    this.#step = this.#nextStep(tension);
    const octave = Math.floor(this.#step / IN_SCALE.length);
    this.#note.semitones = octave * 12 + IN_SCALE[this.#step % IN_SCALE.length];
    this.#note.strength = 0.6 + this.#random() * 0.4;
    return this.#note;
  }

  #gap(tension) {
    const base = GAP.calm + (GAP.tense - GAP.calm) * tension;
    return base * (1 - GAP.spread + this.#random() * 2 * GAP.spread);
  }

  #nextStep(tension) {
    const lowest = Math.round(RANGE.lowestCalm + (RANGE.lowestTense - RANGE.lowestCalm) * tension);
    const highest = lowest + RANGE.width;
    const leap = Math.floor(this.#random() * (2 * MAX_LEAP + 1)) - MAX_LEAP;
    return Math.min(highest, Math.max(lowest, this.#step + leap));
  }
}
