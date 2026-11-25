/** A short burst of movement with a cooldown counted from its start. */
export class Dash {
  #seconds;
  #cooldownSeconds;
  #sinceStart = Infinity;

  /** @param {{seconds:number, cooldownSeconds:number}} tuning */
  constructor({ seconds, cooldownSeconds }) {
    if (cooldownSeconds < seconds) throw new RangeError(`dash cooldown (${cooldownSeconds}) must cover the dash (${seconds})`);
    this.#seconds = seconds;
    this.#cooldownSeconds = cooldownSeconds;
  }

  get isActive() { return this.#sinceStart < this.#seconds; }

  /** Dashing now, or finished less than `graceSeconds` ago. */
  isRecent(graceSeconds) { return this.#sinceStart < this.#seconds + graceSeconds; }

  /** Starts a dash if the cooldown allows. Returns whether it started. */
  tryStart() {
    if (this.#sinceStart < this.#cooldownSeconds) return false;
    this.#sinceStart = 0;
    return true;
  }

  update(dt) {
    this.#sinceStart += dt;
  }

  reset() {
    this.#sinceStart = Infinity;
  }
}
