const NOISE_SECONDS = 2;
// Ramps cannot reach exactly zero; this is silence for the ear.
const SILENT = 0.0001;

/**
 * Sound building blocks on Web Audio: shaped noise bursts, pitch-swept tones and looping
 * filtered noise. Everything goes through one master gain, so volume and muting are a single switch.
 * Under it, the game's sounds pass one more gain (the pause silences it) and the menu's (`menu: true`) skip it.
 */
export class Synth {
  #context;
  #master;
  #game;
  #noise;

  /** @param {AudioContext} context */
  constructor(context) {
    this.#context = context;
    this.#master = context.createGain();
    this.#master.connect(context.destination);
    this.#game = context.createGain();
    this.#game.connect(this.#master);
    this.#noise = createNoiseBuffer(context);
  }

  get now() { return this.#context.currentTime; }

  /** Browsers start audio suspended until the page gets a user gesture. */
  resume() {
    if (this.#context.state === 'suspended') this.#context.resume();
  }

  /** @param {number} level 0 (silent) to 1 (full) */
  setLevel(level) {
    this.#master.gain.setTargetAtTime(level, this.now, 0.02);
  }

  /** @param {number} level 0 (silent) to 1 (full): the game's sounds only, not the menu's */
  setGameLevel(level) {
    this.#game.gain.setTargetAtTime(level, this.now, 0.02);
  }

  /** A filtered noise burst whose filter frequency sweeps from `from` to `to` (swishes, thuds). */
  noise({ filter, from, to = from, q = 1, gain, attack = 0.005, duration, at = this.now, menu = false }) {
    const source = this.#context.createBufferSource();
    source.buffer = this.#noise;
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const shape = this.#context.createBiquadFilter();
    shape.type = filter;
    shape.Q.value = q;
    shape.frequency.setValueAtTime(from, at);
    shape.frequency.exponentialRampToValueAtTime(to, at + duration);
    source.connect(shape).connect(this.#envelope(gain, attack, duration, at, menu));
    source.start(at, Math.random() * (NOISE_SECONDS - duration));
    source.stop(at + duration + 0.05);
  }

  /** A tone gliding from `from` Hz to `to` Hz (drums, thumps, chimes). */
  tone({ type, from, to = from, gain, attack = 0.003, duration, at = this.now, menu = false }) {
    const oscillator = this.#context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
    oscillator.connect(this.#envelope(gain, attack, duration, at, menu));
    oscillator.start(at);
    oscillator.stop(at + duration + 0.05);
  }

  /** Endless filtered noise at a steady level (wind). */
  loopNoise({ filter, frequency, q = 0.7, gain }) {
    const source = this.#context.createBufferSource();
    source.buffer = this.#noise;
    source.loop = true;
    const shape = this.#context.createBiquadFilter();
    shape.type = filter;
    shape.frequency.value = frequency;
    shape.Q.value = q;
    const level = this.#context.createGain();
    level.gain.value = gain;
    source.connect(shape).connect(level).connect(this.#game);
    source.start();
  }

  #envelope(gain, attack, duration, at, menu) {
    const envelope = this.#context.createGain();
    envelope.gain.setValueAtTime(SILENT, at);
    envelope.gain.exponentialRampToValueAtTime(gain, at + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENT, at + duration);
    envelope.connect(menu ? this.#master : this.#game);
    return envelope;
  }
}

function createNoiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}
