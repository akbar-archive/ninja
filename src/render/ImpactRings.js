import * as THREE from 'three';
import { keepGlyphStyleBeneath } from './keepGlyphStyleBeneath.js';

const POOL_SIZE = 10;
const LIFETIME = 0.32;
const START_RADIUS = 0.3;
const END_RADIUS = 2.4;
const COLOR = 0xffe0b0;
const HEIGHT = 0.05;

const easeOutQuad = (t) => 1 - (1 - t) ** 2;

/** A quick bright ring that races out across the ground under every hit. */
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
      this.#rings.push({ mesh, age: LIFETIME });
    }
  }

  /**
   * @param {{x: number, z: number}} at  @param {number} strength 0..1, kills ring brighter than plain hits
   * @param {number} [radius] how far the ring races out
   */
  burst(at, strength, radius = END_RADIUS) {
    const ring = this.#rings[this.#next];
    this.#next = (this.#next + 1) % POOL_SIZE;
    ring.age = 0;
    ring.strength = strength;
    ring.radius = radius;
    ring.mesh.position.set(at.x, HEIGHT, at.z);
    ring.mesh.visible = true;
  }

  update(dt) {
    for (const ring of this.#rings) {
      if (ring.age >= LIFETIME) continue;
      ring.age += dt;
      const t = Math.min(1, ring.age / LIFETIME);
      ring.mesh.scale.setScalar(THREE.MathUtils.lerp(START_RADIUS, ring.radius, easeOutQuad(t)));
      ring.mesh.material.opacity = ring.strength * (1 - t);
      ring.mesh.visible = t < 1;
    }
  }
}
