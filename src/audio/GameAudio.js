const WIND = Object.freeze({ filter: 'lowpass', frequency: 380, gain: 0.08 });
const COMBO_PITCH = Object.freeze({ base: 520, stepRatio: 1.06, maxSteps: 12 });

/**
 * Every sound in the game, synthesized (no audio files): blade, hits, dash, combo chime,
 * a drum hit when a wave starts, and wind underneath it all.
 */
export class GameAudio {
  #synth;
  #muted = false;
  #paused = false;
  #pageActive = true;
  #volume = 1;
  #ambienceStarted = false;

  /** @param {import('./Synth.js').Synth} synth */
  constructor(synth) {
    this.#synth = synth;
  }

  /** Call from a user gesture: browsers only allow audio after one. */
  unlock() {
    this.#synth.resume();
    if (this.#ambienceStarted) return;
    this.#ambienceStarted = true;
    this.#synth.loopNoise(WIND);
  }

  toggleMute() {
    this.#muted = !this.#muted;
    this.#applyMute();
  }

  /** @param {number} share 0 (silent) to 1 (full): the pause menu's volume */
  setVolume(share) {
    this.#volume = share;
    this.#applyMute();
  }

  /**
   * A paused game is silent, the wind too, but the menu's ticks and clicks still sound (at the set volume), so the
   * volume can be heard as it changes; resuming brings back whatever M left on.
   */
  setPaused(paused) {
    this.#paused = paused;
    this.#applyMute();
  }

  /** A page in the background (another tab or window) is silent on every screen. */
  setPageActive(active) {
    this.#pageActive = active;
    this.#applyMute();
  }

  #applyMute() {
    this.#synth.setLevel(this.#muted || !this.#pageActive ? 0 : this.#volume);
    this.#synth.setGameLevel(this.#paused ? 0 : 1);
  }

  /** One step of the ninja's: soft, under everything else, and different on each ground. */
  footstep(ground) {
    const synth = this.#synth;
    if (ground === 'grass') {
      // A brush of blades: airy, high, slow to rise.
      synth.noise({ filter: 'bandpass', from: 3800, to: 2200, q: 0.9, gain: 0.05, attack: 0.02, duration: 0.11 });
    } else if (ground === 'wood') {
      // A hollow knock on the planks.
      synth.tone({ type: 'triangle', from: 210, to: 150, gain: 0.08, duration: 0.09 });
      synth.noise({ filter: 'bandpass', from: 1100, to: 700, q: 2, gain: 0.04, duration: 0.04 });
    } else if (ground === 'stone') {
      // A dry, gritty scuff on flagstones and gravel.
      synth.noise({ filter: 'bandpass', from: 2600, to: 1500, q: 1.8, gain: 0.06, attack: 0.003, duration: 0.06 });
      synth.noise({ filter: 'highpass', from: 5000, to: 4000, gain: 0.02, duration: 0.03 });
    } else {
      // Packed earth: a dull, low pat.
      synth.noise({ filter: 'lowpass', from: 600, to: 200, gain: 0.07, duration: 0.07 });
    }
  }

  /** The menu selection moves: a soft wooden tick. */
  menuMove() {
    this.#synth.tone({ type: 'triangle', from: 1400, to: 1100, gain: 0.05, duration: 0.05, menu: true });
  }

  /** A menu row is chosen: a deeper, rounder click. */
  menuSelect() {
    this.#synth.tone({ type: 'sine', from: 520, to: 330, gain: 0.14, duration: 0.14, menu: true });
    this.#synth.noise({ filter: 'bandpass', from: 2400, to: 900, q: 1.2, gain: 0.06, duration: 0.05, menu: true });
  }

  /** The volume stepped: a clear chime about as loud as the game's blows, so the new level can be judged. */
  volumeSample() {
    this.#synth.tone({ type: 'sine', from: 880, to: 860, gain: 0.25, attack: 0.005, duration: 0.3, menu: true });
    this.#synth.tone({ type: 'triangle', from: 1760, gain: 0.06, duration: 0.18, menu: true });
  }

  slash() {
    this.#synth.noise({ filter: 'bandpass', from: 3200, to: 600, q: 1.4, gain: 0.32, attack: 0.02, duration: 0.2 });
  }

  dash() {
    this.#synth.noise({ filter: 'highpass', from: 600, to: 3000, gain: 0.22, attack: 0.03, duration: 0.18 });
  }

  /** The iai release: a hiss of air, then silence until the split. */
  drawCut() {
    this.#synth.noise({ filter: 'highpass', from: 2500, to: 8000, gain: 0.28, attack: 0.01, duration: 0.14 });
  }

  /** Everyone on the line falls at once: a deep blow under one long, clean ring of steel. */
  drawCutSplit() {
    this.#synth.tone({ type: 'sine', from: 120, to: 35, gain: 0.9, duration: 0.5 });
    this.#synth.noise({ filter: 'lowpass', from: 3000, to: 200, gain: 0.45, duration: 0.25 });
    this.#synth.tone({ type: 'triangle', from: 2300, to: 2150, gain: 0.14, duration: 1.4 });
    this.#synth.tone({ type: 'sine', from: 3460, to: 3300, gain: 0.05, duration: 1.1 });
  }

  enemyHit(killed) {
    // A bright 'shing' on contact, so a hit never sounds like a swing at the air.
    this.#synth.noise({ filter: 'highpass', from: 7000, to: 3500, q: 0.8, gain: 0.3, attack: 0.003, duration: 0.07 });
    this.#synth.tone({ type: 'sine', from: 160, to: 45, gain: killed ? 0.8 : 0.5, duration: 0.22 });
    this.#synth.noise({ filter: 'lowpass', from: 2500, to: 300, gain: 0.35, duration: 0.08 });
    if (!killed) return;
    // A cut rings: a short metallic glint over the thud.
    this.#synth.tone({ type: 'triangle', from: 1900, to: 1400, gain: 0.1, duration: 0.3 });
  }

  /** A troll's smash hits the ground: a deep, rolling thud. */
  slam() {
    this.#synth.tone({ type: 'sine', from: 75, to: 26, gain: 0.85, duration: 0.5 });
    this.#synth.noise({ filter: 'lowpass', from: 700, to: 70, gain: 0.5, duration: 0.32 });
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

  /** A bright rising chime: a heart won back. */
  heartEarned() {
    this.#synth.tone({ type: 'triangle', from: 660, to: 990, gain: 0.16, duration: 0.35 });
    this.#synth.tone({ type: 'sine', from: 1320, gain: 0.06, duration: 0.5 });
  }

  /** A power taken: a deep drum under a bright ring of steel that rises as it fades. */
  powerChosen() {
    this.#drum();
    this.#synth.tone({ type: 'triangle', from: 1760, to: 2640, gain: 0.12, duration: 0.9 });
    this.#synth.tone({ type: 'sine', from: 3520, gain: 0.04, duration: 1.2 });
  }

  /** The boss arrives or roars to summon: a long, low growl under a rush of breath. */
  bossRoar() {
    this.#synth.tone({ type: 'sawtooth', from: 95, to: 55, gain: 0.3, attack: 0.08, duration: 1.1 });
    this.#synth.tone({ type: 'square', from: 140, to: 70, gain: 0.08, attack: 0.08, duration: 0.9 });
    this.#synth.noise({ filter: 'lowpass', from: 900, to: 200, gain: 0.35, attack: 0.1, duration: 1.0 });
  }

  /** A heavy footfall, felt more than heard; nearer steps are louder. @param {number} loudness 0..1 */
  bossStep(loudness) {
    this.#synth.tone({ type: 'sine', from: 60, to: 28, gain: 0.55 * loudness, duration: 0.25 });
    this.#synth.noise({ filter: 'lowpass', from: 400, to: 60, gain: 0.25 * loudness, duration: 0.15 });
  }

  /** The charge is aimed: a rumble that rises. */
  bossChargeAim() {
    this.#synth.noise({ filter: 'bandpass', from: 150, to: 700, q: 1.2, gain: 0.3, attack: 0.3, duration: 1.0 });
  }

  /** The boss falls: a long, deep boom and a ring of steel that hangs. */
  bossFall() {
    this.#synth.tone({ type: 'sine', from: 90, to: 22, gain: 1, duration: 1.6 });
    this.#synth.noise({ filter: 'lowpass', from: 2000, to: 80, gain: 0.6, duration: 1.0 });
    this.#synth.tone({ type: 'triangle', from: 1760, to: 1660, gain: 0.12, duration: 2.2 });
  }

  /** An archer looses: a low twang of the string and the hiss of the arrow leaving. */
  arrowLoosed() {
    this.#synth.tone({ type: 'triangle', from: 190, to: 120, gain: 0.22, duration: 0.18 });
    this.#synth.noise({ filter: 'bandpass', from: 1800, to: 900, q: 2, gain: 0.12, duration: 0.25 });
  }

  /** An arrow cut out of the air: a small, high tink. */
  arrowCut() {
    this.#synth.tone({ type: 'triangle', from: 3200, to: 2600, gain: 0.14, duration: 0.15 });
    this.#synth.noise({ filter: 'highpass', from: 6000, to: 3000, gain: 0.15, attack: 0.003, duration: 0.05 });
  }

  waveStart() {
    this.#drum();
    this.#synth.tone({ type: 'sine', from: 70, to: 40, gain: 0.6, duration: 0.9 });
  }

  defeat() {
    this.#synth.tone({ type: 'sine', from: 330, to: 110, gain: 0.2, attack: 0.05, duration: 1.4 });
  }

  #drum() {
    this.#synth.tone({ type: 'sine', from: 110, to: 42, gain: 0.55, duration: 0.4 });
    this.#synth.noise({ filter: 'lowpass', from: 400, to: 120, gain: 0.25, duration: 0.12 });
  }
}
