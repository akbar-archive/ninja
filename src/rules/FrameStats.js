const MS_PER_SECOND = 1000;

/**
 * Frame timing for the debug meter, averaged over a short period so the numbers can be read.
 * add() returns the same report object each period (no allocation per frame).
 */
export class FrameStats {
  #reportEverySeconds;
  #seconds = 0;
  #cpuSeconds = 0;
  #worstSeconds = 0;
  #frames = 0;
  #report = { fps: 0, frameMs: 0, worstMs: 0, cpuMs: 0 };

  /** @param {{reportEverySeconds: number}} options */
  constructor({ reportEverySeconds }) {
    this.#reportEverySeconds = reportEverySeconds;
  }

  /**
   * @param {number} frameSeconds time since the previous frame
   * @param {number} cpuSeconds time the frame's own work took on the main thread
   * @returns {{fps: number, frameMs: number, worstMs: number, cpuMs: number}|null} the period's report once it is over
   */
  add(frameSeconds, cpuSeconds) {
    this.#seconds += frameSeconds;
    this.#cpuSeconds += cpuSeconds;
    this.#worstSeconds = Math.max(this.#worstSeconds, frameSeconds);
    this.#frames++;
    if (this.#seconds < this.#reportEverySeconds) return null;

    const report = this.#report;
    report.fps = this.#frames / this.#seconds;
    report.frameMs = (this.#seconds / this.#frames) * MS_PER_SECOND;
    report.worstMs = this.#worstSeconds * MS_PER_SECOND;
    report.cpuMs = (this.#cpuSeconds / this.#frames) * MS_PER_SECOND;
    this.#seconds = 0;
    this.#cpuSeconds = 0;
    this.#worstSeconds = 0;
    this.#frames = 0;
    return report;
  }
}
