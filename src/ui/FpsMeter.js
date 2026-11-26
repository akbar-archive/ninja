const THOUSAND = 1000;

/** A hidden debug readout of frame timing and render load, toggled by the platform (main.js). */
export class FpsMeter {
  #element;

  /** @param {HTMLElement} element starts hidden unless `shown` */
  constructor(element, { shown }) {
    this.#element = element;
    element.hidden = !shown;
  }

  get visible() { return !this.#element.hidden; }

  toggle() { this.#element.hidden = !this.#element.hidden; }

  /**
   * @param {{fps: number, frameMs: number, worstMs: number, cpuMs: number}} timing see rules/FrameStats.js
   * @param {{draws: number, triangles: number, level: number, levelCount: number}} load
   */
  show({ fps, frameMs, worstMs, cpuMs }, { draws, triangles, level, levelCount }) {
    // Frame time far above the CPU time means the graphics chip is the bottleneck.
    this.#element.textContent = `${Math.round(fps)} fps | frame ${frameMs.toFixed(1)} ms | worst ${worstMs.toFixed(1)} ms`
      + ` | cpu ${cpuMs.toFixed(1)} ms | ${draws} draws | ${Math.round(triangles / THOUSAND)}k triangles`
      + ` | quality ${level + 1}/${levelCount}`;
  }
}
