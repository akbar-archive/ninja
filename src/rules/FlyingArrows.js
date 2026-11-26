/**
 * The archers' arrows in flight: a fixed pool, each flying straight and flat until it has flown its range or
 * something stops it (a wall, a slash, the ninja). Who it hits is the caller's business.
 */
export class FlyingArrows {
  #speed;
  #range;
  #arrows;
  #next = 0;
  #broken = [];

  /** @param {{speed:number, range:number, capacity:number}} tuning */
  constructor({ speed, range, capacity }) {
    this.#speed = speed;
    this.#range = range;
    this.#arrows = Array.from({ length: capacity }, () => ({ x: 0, z: 0, dirX: 0, dirZ: 0, flown: 0, isFlying: false }));
  }

  /** Every arrow in the pool; only those `isFlying` are in the air. */
  get all() { return this.#arrows; }

  /** Looses an arrow; with all of them in the air the oldest is taken. @param {{x, z, dirX, dirZ}} shot */
  fire({ x, z, dirX, dirZ }) {
    const arrow = this.#arrows.find((candidate) => !candidate.isFlying) ?? this.#arrows[this.#next];
    this.#next = (this.#arrows.indexOf(arrow) + 1) % this.#arrows.length;
    Object.assign(arrow, { x, z, dirX, dirZ, flown: 0, isFlying: true });
  }

  breakArrow(arrow) {
    arrow.isFlying = false;
  }

  /**
   * Flies every arrow on. @param {(point:{x, z}) => boolean} isBlocked where an arrow breaks
   * @returns {object[]} the arrows that broke against something this step (reused array)
   */
  update(dt, isBlocked) {
    this.#broken.length = 0;
    const distance = this.#speed * dt;
    for (const arrow of this.#arrows) {
      if (!arrow.isFlying) continue;
      arrow.x += arrow.dirX * distance;
      arrow.z += arrow.dirZ * distance;
      arrow.flown += distance;
      if (isBlocked(arrow)) {
        arrow.isFlying = false;
        this.#broken.push(arrow);
      } else if (arrow.flown >= this.#range) arrow.isFlying = false;
    }
    return this.#broken;
  }
}
