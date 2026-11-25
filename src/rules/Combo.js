/** Counts kills chained within a time window of each other; the chain breaks when the window lapses. */
export class Combo {
  #windowSeconds;
  #count = 0;
  #sinceKill = 0;

  constructor(windowSeconds) {
    if (!(windowSeconds > 0)) throw new RangeError(`combo window must be positive, got ${windowSeconds}`);
    this.#windowSeconds = windowSeconds;
  }

  get count() { return this.#count; }

  /** Returns the chain length including this kill. */
  registerKill() {
    this.#count++;
    this.#sinceKill = 0;
    return this.#count;
  }

  update(dt) {
    if (this.#count === 0) return;
    this.#sinceKill += dt;
    if (this.#sinceKill > this.#windowSeconds) this.#count = 0;
  }
}
