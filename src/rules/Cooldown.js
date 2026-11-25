/** A move that, once used, must wait a fixed time before it can be used again. */
export class Cooldown {
  #seconds;
  #left = 0;

  constructor(seconds) {
    if (!(seconds >= 0)) throw new RangeError(`cooldown must be zero or more seconds, got ${seconds}`);
    this.#seconds = seconds;
  }

  get isReady() { return this.#left === 0; }

  /** Uses the move if it is ready. Returns whether it was. */
  tryUse() {
    if (!this.isReady) return false;
    this.#left = this.#seconds;
    return true;
  }

  update(dt) {
    this.#left = Math.max(0, this.#left - dt);
  }

  reset() {
    this.#left = 0;
  }
}
