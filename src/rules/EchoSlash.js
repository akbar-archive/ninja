/**
 * Twin Fang's echo: a second swing that follows a slash after a short delay, cutting inside the same share of its
 * swing as the slash does (its strike window).
 */
export class EchoSlash {
  #delaySeconds;
  #slashSeconds;
  #strikeWindow;
  // Seconds into the echo's swing; negative while it waits out the delay; null when idle.
  #time = null;

  /** @param {{delaySeconds: number, slashSeconds: number, strikeWindow: [number, number]}} timing */
  constructor({ delaySeconds, slashSeconds, strikeWindow }) {
    this.#delaySeconds = delaySeconds;
    this.#slashSeconds = slashSeconds;
    this.#strikeWindow = strikeWindow;
  }

  /** 0..1 through the echo's swing, or null while it waits or is idle. */
  get progress() {
    return this.#time === null || this.#time < 0 ? null : this.#time / this.#slashSeconds;
  }

  get isLive() {
    const progress = this.progress;
    const [start, end] = this.#strikeWindow;
    return progress !== null && progress >= start && progress <= end;
  }

  start() {
    this.#time = -this.#delaySeconds;
  }

  cancel() {
    this.#time = null;
  }

  update(dt) {
    if (this.#time === null) return;
    this.#time += dt;
    if (this.#time >= this.#slashSeconds) this.#time = null;
  }
}
