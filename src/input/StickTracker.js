/**
 * Virtual joystick state for one pointer at a time: the first finger down owns the stick
 * until it lifts, so a second finger (tapping slash) can never hijack or reset it.
 */
export class StickTracker {
  #radius;
  #deadzone;
  #pointerId = null;
  #origin = { x: 0, y: 0 };
  #vector = { x: 0, y: 0 };

  constructor({ radius = 60, deadzone = 0.15 } = {}) {
    this.#radius = radius;
    this.#deadzone = deadzone;
  }

  /** Screen-relative direction: +x right, +y up, length <= 1. */
  get vector() { return this.#vector; }
  get origin() { return this.#pointerId === null ? null : this.#origin; }
  get radius() { return this.#radius; }

  press(pointerId, x, y) {
    if (this.#pointerId !== null) return false;
    this.#pointerId = pointerId;
    this.#origin.x = x;
    this.#origin.y = y;
    this.#setVector(0, 0);
    return true;
  }

  move(pointerId, x, y) {
    if (pointerId !== this.#pointerId) return;
    const dx = (x - this.#origin.x) / this.#radius;
    const dy = (this.#origin.y - y) / this.#radius;
    const length = Math.hypot(dx, dy);
    if (length < this.#deadzone) this.#setVector(0, 0);
    else if (length > 1) this.#setVector(dx / length, dy / length);
    else this.#setVector(dx, dy);
  }

  release(pointerId) {
    if (pointerId !== this.#pointerId) return;
    this.#pointerId = null;
    this.#setVector(0, 0);
  }

  #setVector(x, y) {
    // `+ 0` turns -0 into 0 so a resting stick is exactly zero.
    this.#vector.x = x + 0;
    this.#vector.y = y + 0;
  }
}
