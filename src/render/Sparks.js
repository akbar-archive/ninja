import * as THREE from 'three';

// Room for a whole draw-cut (seven bursts along the path) plus the kills that follow it.
const MAX_PARTICLES = 640;
const LIFETIME = 0.6;
const GRAVITY = 9;
const BURST_SPEED = 6;
const BURST_COUNT = 40;
const BURST_HEIGHT = 1.1;
const HIDDEN_Y = -100;
// A cut sprays along the blade's path: mostly forward, a little sideways and up.
const FAN = Object.freeze({ speed: 9, spread: 0.55, lift: 0.35 });

/** A fixed pool of glowing particles reused for every hit burst. */
export class Sparks {
  #positions = new Float32Array(MAX_PARTICLES * 3);
  #velocities = new Float32Array(MAX_PARTICLES * 3);
  #ages = new Float32Array(MAX_PARTICLES).fill(LIFETIME);
  #geometry = new THREE.BufferGeometry();
  #direction = new THREE.Vector3();
  #next = 0;

  constructor(scene) {
    for (let i = 0; i < MAX_PARTICLES; i++) this.#positions[i * 3 + 1] = HIDDEN_Y;
    this.#geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xffb040, size: 0.22, depthWrite: false });
    const points = new THREE.Points(this.#geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  /** @param {{x: number, z: number} | null} [cut] unit ground direction of the cut, to spray sparks along it */
  burst(origin, cut = null) {
    for (let n = 0; n < BURST_COUNT; n++) {
      const p = this.#next * 3;
      this.#ages[this.#next] = 0;
      this.#next = (this.#next + 1) % MAX_PARTICLES;

      const direction = this.#direction.randomDirection();
      if (cut) {
        direction.multiplyScalar(FAN.spread);
        direction.x += cut.x;
        direction.z += cut.z;
        direction.y = Math.abs(direction.y) + FAN.lift;
        direction.multiplyScalar(FAN.speed * (0.3 + Math.random() * 0.7));
      } else {
        direction.y = Math.abs(direction.y) + 0.3;
        direction.multiplyScalar(BURST_SPEED * (0.4 + Math.random() * 0.6));
      }
      this.#positions[p] = origin.x;
      this.#positions[p + 1] = origin.y + BURST_HEIGHT;
      this.#positions[p + 2] = origin.z;
      this.#velocities[p] = direction.x;
      this.#velocities[p + 1] = direction.y;
      this.#velocities[p + 2] = direction.z;
    }
  }

  update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.#ages[i] >= LIFETIME) continue;
      this.#ages[i] += dt;
      const p = i * 3;
      this.#velocities[p + 1] -= GRAVITY * dt;
      this.#positions[p] += this.#velocities[p] * dt;
      this.#positions[p + 1] += this.#velocities[p + 1] * dt;
      this.#positions[p + 2] += this.#velocities[p + 2] * dt;
      if (this.#ages[i] >= LIFETIME) this.#positions[p + 1] = HIDDEN_Y;
    }
    this.#geometry.attributes.position.needsUpdate = true;
  }
}
