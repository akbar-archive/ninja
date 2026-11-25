import * as THREE from 'three';

const MAX_PARTICLES = 400;
const LIFETIME = 0.6;
const GRAVITY = 9;
const BURST_SPEED = 6;
const BURST_HEIGHT = 1.2;
const HIDDEN_Y = -100;

/** A fixed pool of glowing particles reused for every hit burst. */
export class Sparks {
  #positions = new Float32Array(MAX_PARTICLES * 3);
  #velocities = new Float32Array(MAX_PARTICLES * 3);
  #ages = new Float32Array(MAX_PARTICLES).fill(LIFETIME);
  #geometry = new THREE.BufferGeometry();
  #next = 0;

  constructor(scene) {
    for (let i = 0; i < MAX_PARTICLES; i++) this.#positions[i * 3 + 1] = HIDDEN_Y;
    this.#geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xffb040, size: 0.22, depthWrite: false });
    const points = new THREE.Points(this.#geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  burst(origin, count = 40) {
    for (let n = 0; n < count; n++) {
      const i = this.#next;
      this.#next = (this.#next + 1) % MAX_PARTICLES;
      const direction = new THREE.Vector3().randomDirection();
      direction.y = Math.abs(direction.y) + 0.3;
      direction.multiplyScalar(BURST_SPEED * (0.4 + Math.random() * 0.6));
      this.#positions.set([origin.x, origin.y + BURST_HEIGHT, origin.z], i * 3);
      this.#velocities.set([direction.x, direction.y, direction.z], i * 3);
      this.#ages[i] = 0;
    }
  }

  update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.#ages[i] >= LIFETIME) continue;
      this.#ages[i] += dt;
      const p = i * 3;
      this.#velocities[p + 1] -= GRAVITY * dt;
      for (let axis = 0; axis < 3; axis++) this.#positions[p + axis] += this.#velocities[p + axis] * dt;
      if (this.#ages[i] >= LIFETIME) this.#positions[p + 1] = HIDDEN_Y;
    }
    this.#geometry.attributes.position.needsUpdate = true;
  }
}
