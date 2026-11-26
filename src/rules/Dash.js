/**
 * A short burst of movement. Each dash spends a charge; spent charges come back one per cooldown, counted from the
 * first dash that left the charges short. With one charge that is a cooldown counted from the dash's start.
 */
export class Dash {
  #seconds;
  #cooldownSeconds;
  #charges;
  #ready;
  #refillIn = 0;
  #sinceStart = Infinity;

  /** @param {{seconds:number, cooldownSeconds:number, charges?:number}} tuning */
  constructor({ seconds, cooldownSeconds, charges = 1 }) {
    if (cooldownSeconds < seconds) throw new RangeError(`dash cooldown (${cooldownSeconds}) must cover the dash (${seconds})`);
    this.#seconds = seconds;
    this.#cooldownSeconds = cooldownSeconds;
    this.#charges = charges;
    this.#ready = charges;
  }

  get isActive() { return this.#sinceStart < this.#seconds; }

  /** Starts a dash if one is not running and a charge is ready. Returns whether it started. */
  tryStart() {
    if (this.isActive || this.#ready === 0) return false;
    if (this.#ready === this.#charges) this.#refillIn = this.#cooldownSeconds;
    this.#ready--;
    this.#sinceStart = 0;
    return true;
  }

  /** One spent charge back (Phantom Dash III); never more than the dash holds. */
  refund() {
    this.#ready = Math.min(this.#charges, this.#ready + 1);
  }

  update(dt) {
    this.#sinceStart += dt;
    if (this.#ready === this.#charges) return;
    this.#refillIn -= dt;
    if (this.#refillIn > 0) return;
    this.#ready++;
    this.#refillIn += this.#cooldownSeconds;
  }

  reset() {
    this.#sinceStart = Infinity;
    this.#ready = this.#charges;
    this.#refillIn = 0;
  }
}
