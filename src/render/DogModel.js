import * as THREE from 'three';
import { FigureShade, ownMaterials } from './FigureShade.js';

const STRIDE_PER_UNIT = 2.6;
const LEG_SWING = 0.7;
const FLASH_SECONDS = 0.12;
const TAIL_WAG_SPEED = 14;
// Diagonal gait: front-left moves with back-right, front-right with back-left.
const LEGS = Object.freeze([
  { x: 0.14, z: 0.38, phase: 1 }, { x: -0.14, z: -0.38, phase: 1 },
  { x: -0.14, z: 0.38, phase: -1 }, { x: 0.14, z: -0.38, phase: -1 },
]);

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/** A wild dog built from primitives with glowing red eyes. Faces +z at rotation 0. */
export class DogModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #head;
  #tail;
  #legs = [];
  #flashMaterial;
  #shade;
  #walkPhase = 0;
  #age = 0;
  #flashLeft = 0;

  static createGeometry() {
    return {
      torso: new THREE.BoxGeometry(0.42, 0.4, 1.0),
      head: new THREE.BoxGeometry(0.32, 0.32, 0.36),
      snout: new THREE.BoxGeometry(0.18, 0.14, 0.24),
      ear: new THREE.ConeGeometry(0.07, 0.16, 4),
      eye: new THREE.BoxGeometry(0.06, 0.05, 0.02),
      leg: new THREE.BoxGeometry(0.12, 0.45, 0.12),
      tail: new THREE.BoxGeometry(0.08, 0.08, 0.45),
    };
  }

  static createMaterials({ fur, dark, eyes }) {
    return {
      fur: new THREE.MeshLambertMaterial({ color: fur }),
      dark: new THREE.MeshLambertMaterial({ color: dark }),
      eyes: new THREE.MeshBasicMaterial({ color: eyes }),
    };
  }

  constructor(geometry, palette) {
    // Its own copies, so a hit flash or a dim behind a wall touches only this dog.
    const materials = ownMaterials(palette);
    this.#flashMaterial = materials.fur;
    const fur = this.#flashMaterial;
    this.#root.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    this.#mesh(this.#body, geometry.torso, fur, 0, 0.62, 0);
    this.#head = this.#pivot(this.#body, 0, 0.85, 0.55);
    this.#mesh(this.#head, geometry.head, fur, 0, 0, 0.05);
    this.#mesh(this.#head, geometry.snout, materials.dark, 0, -0.06, 0.32);
    for (const side of [-1, 1]) {
      this.#mesh(this.#head, geometry.ear, materials.dark, side * 0.1, 0.22, 0);
      this.#mesh(this.#head, geometry.eye, materials.eyes, side * 0.08, 0.06, 0.24);
    }
    for (const { x, z } of LEGS) {
      const hip = this.#pivot(this.#body, x, 0.45, z);
      this.#mesh(hip, geometry.leg, materials.dark, 0, -0.225, 0);
      this.#legs.push(hip);
    }
    this.#tail = this.#pivot(this.#body, 0, 0.75, -0.5);
    this.#mesh(this.#tail, geometry.tail, fur, 0, 0, -0.2);
    this.#tail.rotation.x = -0.6;
    this.#shade = new FigureShade(this.#root);
  }

  get root() { return this.#root; }

  setFacing(angle) {
    this.#root.rotation.y = angle;
  }

  setVisible(visible) {
    this.#root.visible = visible;
  }

  flash() {
    this.#flashLeft = FLASH_SECONDS;
  }

  setShade(hidden) {
    this.#shade.setHidden(hidden);
  }

  /** @param {'none'|'windup'|'strike'|'slash'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#age += dt;
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    this.#flashMaterial.emissive.setScalar(this.#flashLeft > 0 ? 1 : 0);

    this.#walk(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.position.y = 0;
    this.#body.rotation.set(0, 0, 0);
    this.#head.rotation.x = 0;
    this.#head.position.z = 0.55;
    this.#tail.rotation.y = Math.sin(this.#age * TAIL_WAG_SPEED) * 0.4;

    if (action === 'windup') this.#poseCrouch(progress);
    else if (action === 'strike') this.#poseLunge(progress);
    else if (action === 'fall') this.#poseFall(progress);
  }

  #walk(dt, moveSpeed) {
    const moving = moveSpeed > 0;
    if (moving) this.#walkPhase += dt * moveSpeed * STRIDE_PER_UNIT;
    const swing = moving ? Math.sin(this.#walkPhase) * LEG_SWING : 0;
    this.#legs.forEach((leg, index) => { leg.rotation.x = swing * LEGS[index].phase; });
  }

  #poseCrouch(progress) {
    const eased = easeOutCubic(progress);
    this.#body.position.y = -0.15 * eased;
    this.#head.rotation.x = 0.35 * eased;
  }

  #poseLunge(progress) {
    const stretch = Math.sin(progress * Math.PI);
    this.#body.rotation.x = -0.15 * stretch;
    this.#head.position.z = 0.55 + 0.15 * stretch;
    this.#legs.forEach((leg, index) => { leg.rotation.x = 0.9 * stretch * LEGS[index].phase; });
  }

  #poseFall(progress) {
    this.#body.rotation.z = Math.min(1, progress * 1.8) * (Math.PI / 2);
    this.#body.position.y = -Math.max(0, progress - 0.6) * 1.2;
  }

  #pivot(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  #mesh(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
