/**
 * Spaces copies evenly along a moving path (dash afterimages), by distance rather than time,
 * so the chain has no gaps whatever the frame rate.
 */
export class TrailSpacing {
  #spacing;
  #carry = 0;

  constructor(spacing) {
    if (!(spacing > 0)) throw new RangeError(`spacing must be positive, got ${spacing}`);
    this.#spacing = spacing;
  }

  reset() {
    this.#carry = 0;
  }

  /**
   * The path grew by `moved`. Calls `place(back)` for each copy now due, oldest first,
   * where `back` is how far behind the current point along the step that copy stands.
   */
  advance(moved, place) {
    this.#carry += moved;
    // A small tolerance, so steps that add up to exactly one spacing land on time despite float rounding.
    while (this.#carry >= this.#spacing - 1e-9) {
      this.#carry -= this.#spacing;
      place(Math.max(0, this.#carry));
    }
  }
}
