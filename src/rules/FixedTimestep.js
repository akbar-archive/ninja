// Absorbs floating-point drift so e.g. 0.015 + 0.006 counts as two 0.01 steps.
const EPSILON = 1e-9;

/** Converts variable frame durations into a whole number of fixed simulation steps. */
export class FixedTimestep {
  #stepSeconds;
  #maxSteps;
  #accumulated = 0;

  constructor({ stepSeconds = 1 / 60, maxSteps = 5 } = {}) {
    this.#stepSeconds = stepSeconds;
    this.#maxSteps = maxSteps;
  }

  get stepSeconds() { return this.#stepSeconds; }

  /** Returns how many steps to simulate for a frame that took `frameSeconds`. */
  advance(frameSeconds) {
    if (!(frameSeconds > 0)) return 0;
    this.#accumulated += frameSeconds;
    const steps = Math.floor((this.#accumulated + EPSILON) / this.#stepSeconds);

    if (steps > this.#maxSteps) {
      // Too far behind (e.g. a backgrounded tab): drop the backlog instead of fast-forwarding.
      this.#accumulated = 0;
      return this.#maxSteps;
    }
    this.#accumulated = Math.max(0, this.#accumulated - steps * this.#stepSeconds);
    return steps;
  }

  reset() {
    this.#accumulated = 0;
  }
}
