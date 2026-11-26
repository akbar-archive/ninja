/**
 * Steps render quality down when the frame rate stays low, one level at a time, and never back up
 * (stepping up and down again would make the look pump). Level 0 is full quality.
 */
export class AutoQuality {
  #lastLevel;
  #slowFrameSeconds;
  #windowSeconds;
  #settleSeconds;
  #level = 0;
  #settleLeft = 0;
  #seconds = 0;
  #frames = 0;

  /**
   * @param {{levelCount: number, slowFrameSeconds: number, windowSeconds: number, settleSeconds: number}} options
   *   slowFrameSeconds: an average frame longer than this is too slow; windowSeconds: how long it is averaged over;
   *   settleSeconds: time ignored after a change, which recompiles shaders and can stall
   */
  constructor({ levelCount, slowFrameSeconds, windowSeconds, settleSeconds }) {
    this.#lastLevel = levelCount - 1;
    this.#slowFrameSeconds = slowFrameSeconds;
    this.#windowSeconds = windowSeconds;
    this.#settleSeconds = settleSeconds;
  }

  get level() { return this.#level; }

  /** @returns {boolean} true when the level just dropped */
  observe(frameSeconds) {
    if (this.#level === this.#lastLevel) return false;
    if (this.#settleLeft > 0) {
      this.#settleLeft -= frameSeconds;
      return false;
    }
    this.#seconds += frameSeconds;
    this.#frames++;
    if (this.#seconds < this.#windowSeconds) return false;

    const tooSlow = this.#seconds / this.#frames > this.#slowFrameSeconds;
    this.#seconds = 0;
    this.#frames = 0;
    if (!tooSlow) return false;
    this.#level++;
    this.#settleLeft = this.#settleSeconds;
    return true;
  }
}
