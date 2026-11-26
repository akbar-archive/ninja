import { musicTension } from '../rules/MusicScore.js';

// D: a low drone at D2 and plucks two octaves up.
const ROOT_HZ = 73.42;
const PLUCK_ROOT_HZ = ROOT_HZ * 4;
const SEMITONE = 2 ** (1 / 12);
// The drone's voices: the root always; a fifth and an octave come in with tension; on a boss wave a minor second
// rubs against the root (unease) and the whole drone darkens. Gains are small: the music stays under the fight.
const VOICES = Object.freeze({
  root: Object.freeze({ type: 'triangle', ratio: 1, gain: 0.07 }),
  fifth: Object.freeze({ type: 'triangle', ratio: 1.5, gain: 0.04 }),
  octave: Object.freeze({ type: 'sine', ratio: 2, gain: 0.03 }),
  clash: Object.freeze({ type: 'triangle', ratio: SEMITONE, gain: 0.045 }),
});
// The lowpass over the drone, in Hz: dark and soft when calm, opening as the waves grow; a boss closes it again.
const BRIGHTNESS = Object.freeze({ calm: 260, tense: 900, bossDarker: 0.6 });
const PLUCK = Object.freeze({ gain: 0.08, seconds: 2.6 });
// Through the draw-cut stance the music sinks, so the slowed moment is quiet.
const STANCE_LEVEL = 0.3;

/**
 * The music: a drone and a sparse koto-like line (MusicScore) that grow tenser with the waves, darker on a boss wave
 * and quieter through the stance. Generated (Synth), no audio files. It plays on the game's sound, so pause, mute,
 * the volume and a page in the background all apply to it.
 */
export class Music {
  #synth;
  #score;
  #voices = null;
  #mood = { tension: -1, boss: false, stance: false };

  /**
   * @param {import('./Synth.js').Synth} synth
   * @param {import('../rules/MusicScore.js').MusicScore} score
   */
  constructor(synth, score) {
    this.#synth = synth;
    this.#score = score;
  }

  /** Starts the drone (silent until the first update sets the mood). */
  start() {
    if (this.#voices) return;
    this.#voices = Object.fromEntries(Object.entries(VOICES).map(([name, { type, ratio }]) =>
      [name, this.#synth.drone({ type, frequency: ROOT_HZ * ratio })]));
  }

  /**
   * @param {{wave: number, boss: boolean, stance: boolean}} now wave 0 on the title; boss: a boss is alive;
   *   stance: the ninja is in the draw-cut stance
   */
  update(dt, { wave, boss, stance }) {
    if (!this.#voices) return;
    const tension = musicTension(wave);
    this.#setMood(tension, boss, stance);
    const note = this.#score.update(dt, tension);
    if (note) {
      this.#synth.pluck({
        frequency: PLUCK_ROOT_HZ * SEMITONE ** note.semitones, gain: PLUCK.gain * note.strength, duration: PLUCK.seconds,
      });
    }
  }

  /** Only on a change: each one starts a slow glide. */
  #setMood(tension, boss, stance) {
    const mood = this.#mood;
    if (mood.stance !== stance) this.#synth.setMusicLevel(stance ? STANCE_LEVEL : 1);
    if (mood.tension !== tension || mood.boss !== boss) {
      const voices = this.#voices;
      const open = BRIGHTNESS.calm + (BRIGHTNESS.tense - BRIGHTNESS.calm) * tension;
      const brightness = boss ? open * BRIGHTNESS.bossDarker : open;
      voices.root.set({ gain: VOICES.root.gain, brightness });
      voices.fifth.set({ gain: VOICES.fifth.gain * tension, brightness });
      voices.octave.set({ gain: VOICES.octave.gain * tension, brightness });
      voices.clash.set({ gain: boss ? VOICES.clash.gain : 0, brightness });
    }
    mood.tension = tension;
    mood.boss = boss;
    mood.stance = stance;
  }
}
