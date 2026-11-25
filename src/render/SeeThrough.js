import * as THREE from 'three';
import { SEE_THROUGH_LAYER } from './AsciiRenderer.js';

// Faded scenery keeps a little more than half its strength: you see through it, yet it is still there.
const FADED_OPACITY = 0.45;
const FADE_RATE = 10;
const SETTLED = 0.01;
// Aim at the chest, not the feet, so a low wall in front does not count as hiding someone.
const AIM_HEIGHT = 1;
const WORLD_LAYER = 0;

/**
 * Fades any building, tree or gate standing between the camera and the samurai or an enemy,
 * and lets figures behind it show through, dimmed, so it reads that they are behind something. Each faded object gets its own copies of its materials,
 * so fading one house never fades the others.
 */
export class SeeThrough {
  #camera;
  #entries;
  #ray = new THREE.Ray();
  #target = new THREE.Vector3();
  #hit = new THREE.Vector3();

  /** @param {THREE.Object3D[]} occluders static scenery, already placed in the scene */
  constructor(camera, occluders) {
    this.#camera = camera;
    this.#entries = occluders.map((root) => ({
      root,
      box: new THREE.Box3().setFromObject(root),
      materials: ownMaterials(root),
      opacity: 1,
      hiding: false,
    }));
  }

  /**
   * @param {{position, setHidden(hidden: boolean)}} player
   * @param {Iterable<{isAlive: boolean, position, setHidden(hidden: boolean)}>} enemies
   */
  update(dt, player, enemies) {
    for (const entry of this.#entries) entry.hiding = false;
    player.setHidden(this.#markHiding(player.position));
    for (const enemy of enemies) if (enemy.isAlive) enemy.setHidden(this.#markHiding(enemy.position));
    const blend = 1 - Math.exp(-FADE_RATE * dt);
    for (const entry of this.#entries) this.#fade(entry, blend);
  }

  /** Marks every occluder in front of `position`; returns whether there was any. */
  #markHiding(position) {
    const eye = this.#camera.position;
    const target = this.#target.set(position.x, AIM_HEIGHT, position.z);
    const distance = eye.distanceTo(target);
    this.#ray.set(eye, target.sub(eye).normalize());
    let hidden = false;
    for (const entry of this.#entries) {
      const hit = this.#ray.intersectBox(entry.box, this.#hit);
      if (hit === null || eye.distanceTo(hit) >= distance) continue;
      entry.hiding = true;
      hidden = true;
    }
    return hidden;
  }

  #fade(entry, blend) {
    const goal = entry.hiding ? FADED_OPACITY : 1;
    if (entry.opacity === goal) return;
    const wasSolid = entry.opacity === 1;
    entry.opacity += (goal - entry.opacity) * blend;
    if (Math.abs(goal - entry.opacity) < SETTLED) entry.opacity = goal;
    const solid = entry.opacity === 1;
    if (wasSolid !== solid) setSeeThrough(entry, !solid);
    for (const material of entry.materials) material.opacity = entry.opacity;
  }
}

/** Gives every mesh under `root` its own material copies (shared within the root) and returns them. */
function ownMaterials(root) {
  const copies = new Map();
  root.traverse((object) => {
    if (!object.isMesh) return;
    if (!copies.has(object.material)) copies.set(object.material, object.material.clone());
    object.material = copies.get(object.material);
  });
  return [...copies.values()];
}

function setSeeThrough({ root, materials }, seeThrough) {
  for (const material of materials) {
    material.transparent = seeThrough;
    // Changing transparency switches shader programs.
    material.needsUpdate = true;
  }
  root.traverse((object) => object.layers.set(seeThrough ? SEE_THROUGH_LAYER : WORLD_LAYER));
}
