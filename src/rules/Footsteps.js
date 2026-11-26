import { TrailSpacing } from './TrailSpacing.js';

/**
 * When the ninja's feet come down: one step every `stepLength` of ground walked or run, by distance rather than
 * time (so running simply steps more often). Nothing while off his feet (a dash) and nothing for a jump longer
 * than `maxMove` in one update (the draw-cut's blink), after which the stride starts afresh.
 */
export class Footsteps {
  #spacing;
  #maxMove;
  #lastX = 0;
  #lastZ = 0;
  #stepped = false;

  /** @param {{stepLength: number, maxMove: number}} spec */
  constructor({ stepLength, maxMove }) {
    this.#spacing = new TrailSpacing(stepLength);
    this.#maxMove = maxMove;
  }

  reset({ x, z }) {
    this.#lastX = x;
    this.#lastZ = z;
    this.#spacing.reset();
  }

  /** @returns {boolean} true when a foot came down during this update */
  update({ x, z }, onFoot) {
    const moved = Math.hypot(x - this.#lastX, z - this.#lastZ);
    this.#lastX = x;
    this.#lastZ = z;
    if (!onFoot || moved > this.#maxMove) {
      this.#spacing.reset();
      return false;
    }
    this.#stepped = false;
    this.#spacing.advance(moved, () => { this.#stepped = true; });
    return this.#stepped;
  }
}
