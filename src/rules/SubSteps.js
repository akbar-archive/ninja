// Absorbs floating-point drift so a frame of exactly the limit stays one step.
const EPSILON = 1e-9;

/**
 * Splits each frame's real duration into equal simulation steps no longer than a limit.
 * Every frame simulates exactly the time that passed, so motion stays smooth on any refresh rate
 * (a fixed 1/60 s step made bodies judder against the camera on 120 and 144 Hz screens),
 * while the limit keeps springs and collisions stable when a frame is slow.
 */
export class SubSteps {
  #maxStepSeconds;
  #count = 0;
  #stepSeconds = 0;

  constructor({ maxStepSeconds }) {
    this.#maxStepSeconds = maxStepSeconds;
  }

  get count() { return this.#count; }
  get stepSeconds() { return this.#stepSeconds; }

  split(frameSeconds) {
    if (!(frameSeconds > 0)) {
      this.#count = 0;
      this.#stepSeconds = 0;
      return;
    }
    this.#count = Math.max(1, Math.ceil(frameSeconds / this.#maxStepSeconds - EPSILON));
    this.#stepSeconds = frameSeconds / this.#count;
  }
}
