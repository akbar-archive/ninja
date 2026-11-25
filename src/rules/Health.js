/** Whole-number hit points with a short invulnerability window after each hit. */
export class Health {
  #max;
  #invulnerableSeconds;
  #current;
  #invulnerableFor = 0;

  constructor(max, invulnerableSeconds) {
    if (!Number.isInteger(max) || max < 1) throw new RangeError(`max health must be a positive integer, got ${max}`);
    this.#max = max;
    this.#invulnerableSeconds = invulnerableSeconds;
    this.#current = max;
  }

  get current() { return this.#current; }
  get max() { return this.#max; }
  get isDead() { return this.#current === 0; }
  get isInvulnerable() { return this.#invulnerableFor > 0; }

  /** Applies one point of damage. Returns false when the hit was ignored. */
  hit() {
    if (this.isDead || this.isInvulnerable) return false;
    this.#current--;
    this.#invulnerableFor = this.#invulnerableSeconds;
    return true;
  }

  heal(amount) {
    if (this.isDead) return;
    this.#current = Math.min(this.#max, this.#current + amount);
  }

  update(dt) {
    this.#invulnerableFor = Math.max(0, this.#invulnerableFor - dt);
  }

  reset() {
    this.#current = this.#max;
    this.#invulnerableFor = 0;
  }
}
