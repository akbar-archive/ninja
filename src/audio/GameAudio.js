// A taiko pulse under the fight that quickens with every wave.
const DRUM = Object.freeze({ baseBpm: 72, bpmPerWave: 6, maxBpm: 156, beatsPerBar: 4 });
const AMBIENCE = Object.freeze({
  rain: { filter: 'highpass', frequency: 2500, gain: 0.05 },
  wind: { filter: 'lowpass', frequency: 380, gain: 0.08 },
});
const COMBO_PITCH = Object.freeze({ base: 520, stepRatio: 1.06, maxSteps: 12 });

/**
 * Every sound in the game, synthesized (no audio files): blade, hits, dash, combo chime,
 * the drum that drives each wave, and rain and wind underneath it all.
 */
export class GameAudio {
  #synth;
  #muted = false;
  #ambienceStarted = false;
  #beatTimer = 0;
  #beat = 0;

  /** @param {import('./Synth.js').Synth} synth */
  constructor(synth) {
    this.#synth = synth;
  }

  /** Call from a user gesture: browsers only allow audio after one. */
  unlock() {
    this.#synth.resume();
    if (this.#ambienceStarted) return;
    this.#ambienceStarted = true;
    this.#synth.loopNoise(AMBIENCE.rain);
    this.#synth.loopNoise(AMBIENCE.wind);
  }

  toggleMute() {
    this.#muted = !this.#muted;
    this.#synth.setMuted(this.#muted);
  }

  /** @param {number} wave the wave being fought, or 0 when there is no fight (title, pause, game over) */
  update(dt, wave) {
    if (wave === 0) {
      this.#beatTimer = 0;
      this.#beat = 0;
      return;
    }
    const bpm = Math.min(DRUM.maxBpm, DRUM.baseBpm + wave * DRUM.bpmPerWave);
    this.#beatTimer -= dt;
    if (this.#beatTimer > 0) return;
    this.#beatTimer += 60 / bpm;
    this.#drum(this.#beat % DRUM.beatsPerBar === 0);
    this.#beat++;
  }

  slash() {
    this.#synth.noise({ filter: 'bandpass', from: 3200, to: 600, q: 1.4, gain: 0.32, attack: 0.02, duration: 0.2 });
  }

  dash() {
    this.#synth.noise({ filter: 'highpass', from: 600, to: 3000, gain: 0.22, attack: 0.03, duration: 0.18 });
  }

  enemyHit(killed) {
    this.#synth.tone({ type: 'sine', from: 160, to: 45, gain: killed ? 0.8 : 0.5, duration: 0.22 });
    this.#synth.noise({ filter: 'lowpass', from: 2500, to: 300, gain: 0.35, duration: 0.08 });
    if (!killed) return;
    // A cut rings: a short metallic glint over the thud.
    this.#synth.tone({ type: 'triangle', from: 1900, to: 1400, gain: 0.1, duration: 0.3 });
  }

  playerHit() {
    this.#synth.tone({ type: 'square', from: 220, to: 70, gain: 0.16, duration: 0.35 });
    this.#synth.noise({ filter: 'lowpass', from: 900, to: 120, gain: 0.4, duration: 0.25 });
  }

  /** Climbs in pitch with the chain, so a long combo sounds like it is building. */
  combo(count) {
    const steps = Math.min(count, COMBO_PITCH.maxSteps);
    const frequency = COMBO_PITCH.base * COMBO_PITCH.stepRatio ** steps;
    this.#synth.tone({ type: 'sine', from: frequency, gain: 0.14, duration: 0.3 });
    this.#synth.tone({ type: 'sine', from: frequency * 1.5, gain: 0.07, duration: 0.25 });
  }

  waveStart() {
    this.#drum(true);
    this.#synth.tone({ type: 'sine', from: 70, to: 40, gain: 0.6, duration: 0.9 });
  }

  defeat() {
    this.#synth.tone({ type: 'sine', from: 330, to: 110, gain: 0.2, attack: 0.05, duration: 1.4 });
  }

  #drum(accent) {
    this.#synth.tone({ type: 'sine', from: accent ? 110 : 90, to: 42, gain: accent ? 0.55 : 0.25, duration: 0.4 });
    this.#synth.noise({ filter: 'lowpass', from: 400, to: 120, gain: accent ? 0.25 : 0.1, duration: 0.12 });
  }
}
