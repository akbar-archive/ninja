/**
 * Crimson Wave: after a draw-cut, a wave runs on from where the ninja landed, the way he cut, at a steady speed until
 * it has covered its length. update() returns the stretch it covered this step (one reused object) or null.
 */
export class CrimsonWave {
  #speed;
  #head = { x: 0, z: 0 };
  #direction = { x: 0, z: 0 };
  #left = 0;
  #segment = { from: { x: 0, z: 0 }, to: { x: 0, z: 0 } };

  /** @param {{speed: number}} options units per second */
  constructor({ speed }) {
    this.#speed = speed;
  }

  get isRunning() { return this.#left > 0; }

  /**
   * @param {{x: number, z: number}} from where it starts
   * @param {{x: number, z: number}} direction unit length
   * @param {number} length how far it runs
   */
  start(from, direction, length) {
    this.#head.x = from.x;
    this.#head.z = from.z;
    this.#direction.x = direction.x;
    this.#direction.z = direction.z;
    this.#left = length;
  }

  update(dt) {
    if (!this.isRunning) return null;
    const step = Math.min(this.#left, this.#speed * dt);
    this.#left -= step;
    const { from, to } = this.#segment;
    from.x = this.#head.x;
    from.z = this.#head.z;
    this.#head.x += this.#direction.x * step;
    this.#head.z += this.#direction.z * step;
    to.x = this.#head.x;
    to.z = this.#head.z;
    return this.#segment;
  }

  reset() {
    this.#left = 0;
  }
}
