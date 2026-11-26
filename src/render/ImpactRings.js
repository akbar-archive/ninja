import * as THREE from 'three';
import { keepGlyphStyleBeneath } from './keepGlyphStyleBeneath.js';

const POOL_SIZE = 10;
const LIFETIME = 0.32;
const START_RADIUS = 0.3;
const END_RADIUS = 2.4;
const COLOR = 0xffe0b0;
// The boss's shockwave ring burns red and travels at a steady pace: where it is drawn is where it strikes.
const WAVE_COLOR = 0xff4030;
const HEIGHT = 0.05;

const easeOutQuad = (t) => 1 - (1 - t) ** 2;

/** A quick bright ring that races out across the ground under every hit (and the boss's slower red shockwave). */
export class ImpactRings {
  #rings = [];
  #next = 0;

  constructor(scene) {
    // Unit-radius ring, scaled per hit; the hole grows with it, so the band stays thin.
    const geometry = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i < POOL_SIZE; i++) {
      const material = keepGlyphStyleBeneath(new THREE.MeshBasicMaterial({
        color: COLOR, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      this.#rings.push({ mesh, age: LIFETIME, lifetime: LIFETIME, steady: false, strength: 0, radius: END_RADIUS });
    }
  }

  /**
   * @param {{x: number, z: number}} at  @param {number} strength 0..1, kills ring brighter than plain hits
   * @param {number} [radius] how far the ring races out
   */
  burst(at, strength, radius = END_RADIUS) {
    this.#start(at, { strength, radius, lifetime: LIFETIME, steady: false, color: COLOR });
  }

  /** A shockwave: a red ring racing out at a steady speed, reaching `radius` after `seconds`. */
  wave(at, radius, seconds) {
    this.#start(at, { strength: 1, radius, lifetime: seconds, steady: true, color: WAVE_COLOR });
  }

  #start(at, { strength, radius, lifetime, steady, color }) {
    const ring = this.#rings[this.#next];
    this.#next = (this.#next + 1) % POOL_SIZE;
    Object.assign(ring, { age: 0, strength, radius, lifetime, steady });
    ring.mesh.material.color.setHex(color);
    ring.mesh.position.set(at.x, HEIGHT, at.z);
    ring.mesh.visible = true;
  }

  update(dt) {
    for (const ring of this.#rings) {
      if (ring.age >= ring.lifetime) continue;
      ring.age += dt;
      const t = Math.min(1, ring.age / ring.lifetime);
      ring.mesh.scale.setScalar(THREE.MathUtils.lerp(START_RADIUS, ring.radius, ring.steady ? t : easeOutQuad(t)));
      // A shockwave stays bright until its very end, so its front is always readable.
      ring.mesh.material.opacity = ring.strength * (ring.steady ? 1 - t * t : 1 - t);
      ring.mesh.visible = t < 1;
    }
  }
}
