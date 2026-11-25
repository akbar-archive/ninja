const DEFAULTS = Object.freeze({ stiffness: 60, damping: 12 });
// Larger frames are split so a stiff spring never blows up after a stall.
const MAX_SUBSTEP_SECONDS = 1 / 120;

/** A damped spring chasing a target: the secondary motion behind cloth, hats and branches. */
export class Spring {
  #stiffness;
  #damping;
  #value = 0;
  #velocity = 0;

  constructor({ stiffness = DEFAULTS.stiffness, damping = DEFAULTS.damping } = {}) {
    if (!(stiffness > 0)) throw new Error(`Spring stiffness must be > 0, got ${stiffness}`);
    this.#stiffness = stiffness;
    this.#damping = damping;
  }

  get value() { return this.#value; }

  reset(value) {
    this.#value = value;
    this.#velocity = 0;
  }

  /** Advances by dt seconds toward `target` and returns the new value. */
  update(dt, target) {
    const steps = Math.ceil(dt / MAX_SUBSTEP_SECONDS);
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      const acceleration = (target - this.#value) * this.#stiffness - this.#velocity * this.#damping;
      this.#velocity += acceleration * step;
      this.#value += this.#velocity * step;
    }
    return this.#value;
  }
}
