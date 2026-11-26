/** Whole-number hit points with a short invulnerability window after each hit. */
export class Health {
  #max;
  #invulnerableSeconds;
  #current;
  #invulnerableFor = 0;

  constructor(max, invulnerableSeconds) {
    assertValidMax(max);
    this.#max = max;
    this.#invulnerableSeconds = invulnerableSeconds;
    this.#current = max;
  }

  get current() { return this.#current; }
  get max() { return this.#max; }
  get isDead() { return this.#current === 0; }
  get isInvulnerable() { return this.#invulnerableFor > 0; }

  /** Applies `amount` points of damage (a boss takes a draw-cut's many at once). Returns false when ignored. */
  hit(amount = 1) {
    if (this.isDead || this.isInvulnerable) return false;
    this.#current = Math.max(0, this.#current - amount);
    this.#invulnerableFor = this.#invulnerableSeconds;
    return true;
  }

  heal(amount) {
    if (this.isDead) return;
    this.#current = Math.min(this.#max, this.#current + amount);
  }

  /** Growing the max fills the new points (a power adding a heart); shrinking keeps current within it. */
  setMax(max) {
    assertValidMax(max);
    this.#current = Math.min(max, this.#current + Math.max(0, max - this.#max));
    this.#max = max;
  }

  update(dt) {
    this.#invulnerableFor = Math.max(0, this.#invulnerableFor - dt);
  }

  reset() {
    this.#current = this.#max;
    this.#invulnerableFor = 0;
  }
}

function assertValidMax(max) {
  if (!Number.isInteger(max) || max < 1) throw new RangeError(`max health must be a positive integer, got ${max}`);
}
