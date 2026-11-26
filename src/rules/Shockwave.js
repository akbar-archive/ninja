/**
 * A ring of force racing out from a point (the boss's ground smash). Its front strikes a point once as it passes
 * it; whoever stands beyond its full radius is safe.
 */
export class Shockwave {
  #center = { x: 0, z: 0 };
  #speed = 0;
  #maxRadius = 0;
  #band = 0;
  #radius = 0;
  #running = false;
  #struck = false;

  get isRunning() { return this.#running; }

  /** @param {{speed:number, radius:number, band:number}} shape band: how thick the striking front is */
  start({ x, z }, { speed, radius, band }) {
    this.#center.x = x;
    this.#center.z = z;
    this.#speed = speed;
    this.#maxRadius = radius;
    this.#band = band;
    this.#radius = 0;
    this.#running = true;
    this.#struck = false;
  }

  update(dt) {
    if (!this.#running) return;
    this.#radius += this.#speed * dt;
    if (this.#radius > this.#maxRadius + this.#band) this.#running = false;
  }

  /** True once, when the front is passing `point`. */
  strikes({ x, z }) {
    if (!this.#running || this.#struck) return false;
    const distance = Math.hypot(x - this.#center.x, z - this.#center.z);
    if (distance > this.#maxRadius || Math.abs(distance - this.#radius) > this.#band) return false;
    this.#struck = true;
    return true;
  }
}
