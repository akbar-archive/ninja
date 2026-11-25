import * as THREE from 'three';
import { Spring } from '../rules/Spring.js';

const TRUNK_HEIGHT = 3;
// [x, y, z, radius] of each leaf clump, relative to the top of the trunk.
const CLUMPS = Object.freeze([
  [0, 0.6, 0, 1.8], [1.2, 0.1, 0.4, 1.2], [-1.1, 0.2, -0.3, 1.3], [0.2, 1.5, -0.2, 1.1],
  [-0.4, -0.2, 1.0, 0.9], [0.6, 0.9, -1.0, 1.0], [-1.3, 1.0, 0.5, 0.8],
]);
const TRUNK_BEND = 0.25;
const CROWN_BEND = 0.6;
const RUSTLE = 0.06;
const BRANCH_SPRING = Object.freeze({ stiffness: 9, damping: 1.6 });

/**
 * A tree bending in the wind: the trunk leans a little, the crown springs after it
 * and every clump rustles on its own, so the motion never looks like one rigid tick.
 */
export class SwayingTree {
  #trunk = new THREE.Group();
  #crown = new THREE.Group();
  #clumps = [];
  #bendX = new Spring(BRANCH_SPRING);
  #bendZ = new Spring(BRANCH_SPRING);
  #phase;

  /** @param {{trunk: THREE.Material, foliage: THREE.Material}} materials */
  constructor(scene, { x, z }, materials, phase) {
    this.#phase = phase;
    this.#trunk.position.set(x, 0, z);
    scene.add(this.#trunk);

    const trunkMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, TRUNK_HEIGHT, 8), materials.trunk);
    trunkMesh.position.y = TRUNK_HEIGHT / 2;
    trunkMesh.castShadow = true;
    this.#trunk.add(trunkMesh);

    this.#crown.position.y = TRUNK_HEIGHT;
    this.#trunk.add(this.#crown);
    for (const [dx, dy, dz, radius] of CLUMPS) {
      const clump = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), materials.foliage);
      clump.position.set(dx, dy, dz);
      clump.castShadow = true;
      this.#crown.add(clump);
      this.#clumps.push(clump);
    }
  }

  get root() { return this.#trunk; }

  /** @param {{x:number, z:number}} wind current wind push, roughly -1..1 per axis */
  update(dt, time, wind) {
    const bendX = this.#bendX.update(dt, wind.z);
    const bendZ = this.#bendZ.update(dt, -wind.x);
    this.#trunk.rotation.set(bendX * TRUNK_BEND, 0, bendZ * TRUNK_BEND);
    this.#crown.rotation.set(bendX * CROWN_BEND, 0, bendZ * CROWN_BEND);
    for (let i = 0; i < this.#clumps.length; i++) {
      const t = time * 2.1 + this.#phase + i * 1.7;
      this.#clumps[i].rotation.set(Math.sin(t) * RUSTLE, Math.sin(t * 0.6) * RUSTLE, Math.cos(t * 1.3) * RUSTLE);
    }
  }
}
