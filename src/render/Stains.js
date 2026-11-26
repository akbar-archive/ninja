import * as THREE from 'three';
import { keepGlyphStyleBeneath } from './keepGlyphStyleBeneath.js';

const POOL_SIZE = 24;
const LIFETIME = 10;
// Fade only over the last few seconds, so a fight's trail stays readable for a while.
const FADE_SECONDS = 3;
const COLOR = 0x5c1218;
const OPACITY = 0.85;
// Just above the plaza and paths, so stains sit on top of every ground layer.
const HEIGHT = 0.03;
const SHAPES = 4;
const BLOB = Object.freeze({ radius: 0.55, wobble: 0.35, points: 14 });
// Droplets flung ahead along the cut (+z before the stain is turned to face it).
const DROPLETS = Object.freeze({ count: 4, reach: 1.8, minRadius: 0.07, maxRadius: 0.18 });

/** Dark marks left where enemies fall; they stay for a while, then fade into the ground. */
export class Stains {
  #stains = [];
  #next = 0;

  constructor(scene) {
    const shapes = Array.from({ length: SHAPES }, createSplatGeometry);
    for (let i = 0; i < POOL_SIZE; i++) {
      const material = keepGlyphStyleBeneath(new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, depthWrite: false }));
      const mesh = new THREE.Mesh(shapes[i % SHAPES], material);
      mesh.visible = false;
      scene.add(mesh);
      this.#stains.push({ mesh, age: LIFETIME });
    }
  }

  /** @param {{x: number, z: number}} at  @param {{x: number, z: number}} cut unit ground direction of the cut */
  mark(at, cut) {
    const stain = this.#stains[this.#next];
    this.#next = (this.#next + 1) % POOL_SIZE;
    stain.age = 0;
    stain.mesh.position.set(at.x, HEIGHT, at.z);
    stain.mesh.rotation.y = Math.atan2(cut.x, cut.z);
    stain.mesh.scale.setScalar(0.8 + Math.random() * 0.4);
    stain.mesh.visible = true;
  }

  update(dt) {
    for (const stain of this.#stains) {
      if (stain.age >= LIFETIME) continue;
      stain.age += dt;
      stain.mesh.material.opacity = OPACITY * Math.min(1, (LIFETIME - stain.age) / FADE_SECONDS);
      stain.mesh.visible = stain.age < LIFETIME;
    }
  }

  clear() {
    for (const stain of this.#stains) {
      stain.age = LIFETIME;
      stain.mesh.visible = false;
    }
  }
}

/** One irregular blob plus a few droplets thrown ahead of it, flat on the ground. */
function createSplatGeometry() {
  const parts = [blob(0, 0, BLOB.radius, BLOB.wobble)];
  for (let i = 0; i < DROPLETS.count; i++) {
    const distance = BLOB.radius + Math.random() * DROPLETS.reach;
    const side = (Math.random() - 0.5) * 0.8;
    const radius = THREE.MathUtils.lerp(DROPLETS.maxRadius, DROPLETS.minRadius, distance / (BLOB.radius + DROPLETS.reach));
    parts.push(blob(side, distance, radius, 0.2));
  }
  const positions = parts.flat();
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
}

/** Triangles of a wobbly disc centred at (x, z), facing up. */
function blob(x, z, radius, wobble) {
  const rim = Array.from({ length: BLOB.points }, (_, i) => {
    const angle = (i / BLOB.points) * Math.PI * 2;
    const r = radius * (1 - wobble / 2 + Math.random() * wobble);
    return [x + Math.sin(angle) * r, z + Math.cos(angle) * r];
  });
  const triangles = [];
  rim.forEach(([ax, az], i) => {
    const [bx, bz] = rim[(i + 1) % rim.length];
    // Counter-clockwise seen from above, so the face points up.
    triangles.push(x, 0, z, ax, 0, az, bx, 0, bz);
  });
  return triangles;
}
