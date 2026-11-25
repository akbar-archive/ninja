import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';
import { Spring } from '../rules/Spring.js';

const TRUNK_BEND = 0.2;
const CROWN_BEND = 0.35;
const RUSTLE = 0.05;
const BRANCH_SPRING = Object.freeze({ stiffness: 9, damping: 1.6 });
const LIMB_SIDES = 7;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * A tree bending in the wind, built from a design (treeDesigns.js): the trunk leans a little, the crown springs
 * after it and its leaf clumps rustle in two halves, so the motion never looks like one rigid tick.
 * Only four draw calls: trunk, crown limbs and the two halves of the foliage.
 */
export class SwayingTree {
  #trunk = new THREE.Group();
  #crown = new THREE.Group();
  #rustling;
  #bendX = new Spring(BRANCH_SPRING);
  #bendZ = new Spring(BRANCH_SPRING);
  #phase;

  /**
   * @param {{trunk: THREE.Material, foliage: THREE.Material}} materials
   * @param {object} design one of TREE_DESIGNS
   * @param {number} phase offsets the rustle (and turns the tree), so no two trees match
   */
  constructor(scene, { x, z }, materials, design, phase) {
    this.#phase = phase;
    this.#trunk.position.set(x, 0, z);
    scene.add(this.#trunk);
    // Every tree of a kind shares one design, turned its own way.
    const turned = new THREE.Group();
    turned.rotation.y = phase * 2.3;
    this.#trunk.add(turned);

    turned.add(shadowed(new THREE.Mesh(limbsGeometry(design.trunk, 0), materials.trunk)));
    const { at, limbs, clumps } = design.crown;
    this.#crown.position.y = at;
    turned.add(this.#crown);
    this.#crown.add(shadowed(new THREE.Mesh(limbsGeometry(limbs, at), materials.trunk)));
    this.#rustling = [0, 1].map((half) => {
      const mesh = shadowed(new THREE.Mesh(clumpsGeometry(clumps.filter((_, i) => i % 2 === half), at), materials.foliage));
      this.#crown.add(mesh);
      return mesh;
    });
  }

  get root() { return this.#trunk; }

  /** @param {{x:number, z:number}} wind current wind push, roughly -1..1 per axis */
  update(dt, time, wind) {
    const bendX = this.#bendX.update(dt, wind.z);
    const bendZ = this.#bendZ.update(dt, -wind.x);
    this.#trunk.rotation.set(bendX * TRUNK_BEND, 0, bendZ * TRUNK_BEND);
    this.#crown.rotation.set(bendX * CROWN_BEND, 0, bendZ * CROWN_BEND);
    for (let i = 0; i < this.#rustling.length; i++) {
      const t = time * 2.1 + this.#phase + i * 1.7;
      this.#rustling[i].rotation.set(Math.sin(t) * RUSTLE, Math.sin(t * 0.6) * RUSTLE, Math.cos(t * 1.3) * RUSTLE);
    }
  }
}

function shadowed(mesh) {
  mesh.castShadow = true;
  return mesh;
}

/** Tapered cylinders between the given points, lowered by `pivot` (the height of the group they hang in). */
function limbsGeometry(limbs, pivot) {
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  return mergeGeometries(limbs.map(([x0, y0, z0, x1, y1, z1, startRadius, endRadius]) => {
    from.set(x0, y0 - pivot, z0);
    to.set(x1, y1 - pivot, z1);
    const length = direction.subVectors(to, from).length();
    turn.setFromUnitVectors(UP, direction.normalize());
    return new THREE.CylinderGeometry(endRadius, startRadius, length, LIMB_SIDES)
      .applyQuaternion(turn)
      .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  }));
}

function clumpsGeometry(clumps, pivot) {
  return mergeGeometries(clumps.map(([x, y, z, radiusX, radiusY, radiusZ]) =>
    new THREE.IcosahedronGeometry(1, 1).scale(radiusX, radiusY, radiusZ).translate(x, y - pivot, z)));
}
