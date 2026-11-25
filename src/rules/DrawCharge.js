/**
 * Hold-to-charge for the draw-cut: holding (when nothing blocks it) enters the stance,
 * staying long enough arms it, and letting go while armed fires. Letting go early just cancels.
 */
export class DrawCharge {
  #chargeSeconds;
  #held = null;

  constructor(chargeSeconds) {
    this.#chargeSeconds = chargeSeconds;
  }

  get isCharging() { return this.#held !== null; }
  get isArmed() { return this.#held !== null && this.#held >= this.#chargeSeconds; }
  /** 0..1 through the charge. */
  get progress() { return this.#held === null ? 0 : Math.min(1, this.#held / this.#chargeSeconds); }

  /**
   * @param {boolean} held whether the button is down
   * @param {boolean} canStart whether a new stance may begin (not mid-swing, not dashing, off cooldown)
   * @returns {boolean} true on the step the cut fires
   */
  update(dt, held, canStart) {
    if (this.#held === null) {
      // The step the stance begins counts toward the charge.
      if (held && canStart) this.#held = dt;
      return false;
    }
    if (held) {
      this.#held += dt;
      return false;
    }
    const fires = this.isArmed;
    this.#held = null;
    return fires;
  }

  cancel() {
    this.#held = null;
  }
}
