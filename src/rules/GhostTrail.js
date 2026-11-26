// More than a dash can leave before its first ghost bursts.
const MAX_GHOSTS = 16;

/**
 * Ghost Trail: a dash leaves a ghost every `spacing` units of ground (by distance, so any frame rate gives the same
 * trail), and each one bursts `burstAfterSeconds` later, as its afterimage fades. update() returns this step's bursts
 * in an array it reuses (no allocation per frame).
 */
export class GhostTrail {
  #spacing;
  #burstAfterSeconds;
  #ghosts = Array.from({ length: MAX_GHOSTS }, () => ({ x: 0, z: 0, age: 0, waiting: false }));
  #next = 0;
  #bursts = [];
  #last = null;
  #lastPoint = { x: 0, z: 0 };
  #travelled = 0;

  /** @param {{spacing: number, burstAfterSeconds: number}} options */
  constructor({ spacing, burstAfterSeconds }) {
    this.#spacing = spacing;
    this.#burstAfterSeconds = burstAfterSeconds;
  }

  /**
   * @param {{x: number, z: number}} position where the ninja is now
   * @param {boolean} dashing whether he is dashing this step
   * @returns {{x: number, z: number}[]} the ghosts that burst this step
   */
  update(dt, position, dashing) {
    this.#bursts.length = 0;
    for (const ghost of this.#ghosts) {
      if (!ghost.waiting) continue;
      ghost.age += dt;
      if (ghost.age < this.#burstAfterSeconds) continue;
      ghost.waiting = false;
      this.#bursts.push(ghost);
    }
    this.#follow(position, dashing);
    return this.#bursts;
  }

  reset() {
    for (const ghost of this.#ghosts) ghost.waiting = false;
    this.#last = null;
  }

  #follow(position, dashing) {
    if (!dashing) {
      this.#last = null;
      return;
    }
    if (this.#last === null) {
      this.#last = this.#lastPoint;
      this.#last.x = position.x;
      this.#last.z = position.z;
      this.#travelled = 0;
      return;
    }
    this.#travelled += Math.hypot(position.x - this.#last.x, position.z - this.#last.z);
    this.#last.x = position.x;
    this.#last.z = position.z;
    while (this.#travelled >= this.#spacing) {
      this.#travelled -= this.#spacing;
      this.#leave(position);
    }
  }

  #leave(position) {
    const ghost = this.#ghosts[this.#next];
    this.#next = (this.#next + 1) % MAX_GHOSTS;
    ghost.x = position.x;
    ghost.z = position.z;
    ghost.age = 0;
    ghost.waiting = true;
  }
}
