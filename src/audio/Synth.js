const NOISE_SECONDS = 2;
// Ramps cannot reach exactly zero; this is silence for the ear.
const SILENT = 0.0001;
// The music's echo: plucks repeat softer and duller, like a koto in a wooden hall.
const ECHO = Object.freeze({ seconds: 0.42, feedback: 0.38, dullAbove: 1800 });
// Music changes glide (seconds to get most of the way), so a level change is a swell, not a step.
const GLIDE_SECONDS = 1.5;

/**
 * Sound building blocks on Web Audio: shaped noise bursts, pitch-swept tones and looping
 * filtered noise. Everything goes through one master gain, so volume and muting are a single switch.
 * Under it, the game's sounds pass one more gain (the pause silences it) and the menu's (`menu: true`) skip it.
 */
export class Synth {
  #context;
  #master;
  #game;
  #music;
  #echo;
  #noise;

  /** @param {AudioContext} context */
  constructor(context) {
    this.#context = context;
    this.#master = context.createGain();
    this.#master.connect(context.destination);
    this.#game = context.createGain();
    this.#game.connect(this.#master);
    // The music is part of the game's sound (the pause silences it), with its own level and echo.
    this.#music = context.createGain();
    this.#music.connect(this.#game);
    this.#echo = createEcho(context, this.#music);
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

  /** @param {number} level 0..1: the music alone (it softens through the draw-cut stance) */
  setMusicLevel(level) {
    this.#music.gain.setTargetAtTime(level, this.now, GLIDE_SECONDS / 3);
  }

  /**
   * A held music voice: an oscillator through a lowpass, sounding until the page closes. It starts silent;
   * its pitch, loudness and brightness glide to what is set.
   * @returns {{set({frequency?: number, gain?: number, brightness?: number})}} brightness: the lowpass in Hz
   */
  drone({ type, frequency }) {
    const oscillator = this.#context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const shape = this.#context.createBiquadFilter();
    shape.type = 'lowpass';
    const level = this.#context.createGain();
    level.gain.value = 0;
    oscillator.connect(shape).connect(level).connect(this.#music);
    oscillator.start();
    const glide = (param, value) => { if (value !== undefined) param.setTargetAtTime(value, this.now, GLIDE_SECONDS); };
    return {
      set: ({ frequency: pitch, gain, brightness }) => {
        glide(oscillator.frequency, pitch);
        glide(level.gain, gain);
        glide(shape.frequency, brightness);
      },
    };
  }

  /** A plucked music note: a quick attack and a long ring, into the music and its echo. */
  pluck({ frequency, gain, duration }) {
    const at = this.now;
    const oscillator = this.#context.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    const envelope = this.#context.createGain();
    envelope.gain.setValueAtTime(SILENT, at);
    envelope.gain.exponentialRampToValueAtTime(gain, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(SILENT, at + duration);
    oscillator.connect(envelope);
    envelope.connect(this.#music);
    envelope.connect(this.#echo);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.05);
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

/** A delay that feeds back through a lowpass: each repeat quieter and duller. @returns {AudioNode} its input */
function createEcho(context, output) {
  const delay = context.createDelay(1);
  delay.delayTime.value = ECHO.seconds;
  const feedback = context.createGain();
  feedback.gain.value = ECHO.feedback;
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = ECHO.dullAbove;
  delay.connect(dull).connect(feedback).connect(delay);
  dull.connect(output);
  return delay;
}

function createNoiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}
