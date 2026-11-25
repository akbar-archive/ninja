import * as THREE from 'three';

const COUNT = 70;
// Pale steel, not gold: the stance gathers cold light into the blade.
const COLOR = 0xd8e4ff;
const SIZE = 0.09;
const SHELL = Object.freeze({ inner: 1.6, outer: 3.2 });
const CENTER_HEIGHT = 1.0;
// Speed at the start and at full charge: the pull gets fiercer as the stance builds.
const PULL = Object.freeze({ slow: 3, fast: 9 });
const ARRIVED = 0.2;
const HIDDEN_Y = -100;

/**
 * Sparks drawn in from the dark toward the samurai while he holds the iai stance:
 * a few at first, a storm by full charge. One draw call, no allocation per frame.
 */
export class ChargeAura {
  #positions = new Float32Array(COUNT * 3);
  #active = new Uint8Array(COUNT);
  #geometry = new THREE.BufferGeometry();
  #points;
  #toCenter = new THREE.Vector3();

  constructor(scene) {
    for (let i = 0; i < COUNT; i++) this.#positions[i * 3 + 1] = HIDDEN_Y;
    this.#geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    this.#points = new THREE.Points(this.#geometry, new THREE.PointsMaterial({ color: COLOR, size: SIZE }));
    this.#points.frustumCulled = false;
    scene.add(this.#points);
  }

  get root() { return this.#points; }

  /** @param {{x: number, z: number}} center  @param {number} charge 0 (off) .. 1 (fully charged) */
  update(dt, center, charge) {
    const centerY = CENTER_HEIGHT;
    const speed = THREE.MathUtils.lerp(PULL.slow, PULL.fast, charge);
    for (let i = 0; i < COUNT; i++) {
      const p = i * 3;
      if (!this.#active[i]) {
        // More of the pool joins in as the charge builds.
        if (charge > 0 && i / COUNT < charge * 1.2) this.#spawn(i, center, centerY);
        continue;
      }
      const toCenter = this.#toCenter.set(
        center.x - this.#positions[p], centerY - this.#positions[p + 1], center.z - this.#positions[p + 2]);
      const distance = toCenter.length();
      if (distance < ARRIVED) {
        if (charge > 0) this.#spawn(i, center, centerY);
        else this.#hide(i);
        continue;
      }
      const step = Math.min(distance, speed * dt) / distance;
      this.#positions[p] += toCenter.x * step;
      this.#positions[p + 1] += toCenter.y * step;
      this.#positions[p + 2] += toCenter.z * step;
    }
    this.#geometry.attributes.position.needsUpdate = true;
  }

  #spawn(i, center, centerY) {
    const angle = Math.random() * Math.PI * 2;
    const radius = THREE.MathUtils.lerp(SHELL.inner, SHELL.outer, Math.random());
    const p = i * 3;
    this.#positions[p] = center.x + Math.sin(angle) * radius;
    this.#positions[p + 1] = centerY + (Math.random() - 0.3) * 1.6;
    this.#positions[p + 2] = center.z + Math.cos(angle) * radius;
    this.#active[i] = 1;
  }

  #hide(i) {
    this.#positions[i * 3 + 1] = HIDDEN_Y;
    this.#active[i] = 0;
  }
}
