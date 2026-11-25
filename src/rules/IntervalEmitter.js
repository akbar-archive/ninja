/**
 * Paces something left behind at regular intervals (such as dash afterimages):
 * fires at once when switched on, then once every `interval` seconds while it stays on.
 */
export class IntervalEmitter {
  #interval;
  #sinceLast = 0;
  #wasOn = false;

  constructor(interval) {
    if (!(interval > 0)) throw new RangeError(`interval must be positive, got ${interval}`);
    this.#interval = interval;
  }

  /** @returns {boolean} true when one should be emitted this step */
  update(dt, on) {
    const justStarted = on && !this.#wasOn;
    this.#wasOn = on;
    if (!on) return false;
    if (justStarted) {
      this.#sinceLast = 0;
      return true;
    }
    this.#sinceLast += dt;
    // A small tolerance, so steps that add up to exactly one interval fire on time despite float rounding.
    if (this.#sinceLast < this.#interval - 1e-9) return false;
    this.#sinceLast -= this.#interval;
    return true;
  }
}
