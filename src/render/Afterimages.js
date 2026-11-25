import * as THREE from 'three';
import { IntervalEmitter } from '../rules/IntervalEmitter.js';
import { cloneRig } from './cloneRig.js';

// A dash lasts 0.18 s, so a copy every 0.025 s leaves a chain of about seven, overlapping as in the demo.
const INTERVAL_SECONDS = 0.025;
const COPIES = 8;
// Each copy freezes, starts fainter than the ninja and fades out; the oldest is always the faintest.
const LIFETIME_SECONDS = 0.4;
const START_LEVEL = 0.7;

/**
 * Afterimages: frozen grey copies of a figure left along its path (the ninja's dash), each fading away.
 * Copies are built once (sharing geometry) and reused; leaving one copies the figure's current pose into it.
 * They fade by colour, not alpha, because the figure grid keeps only opaque cells.
 */
export class Afterimages {
  #source;
  #copies = [];
  #next = 0;
  #emitter = new IntervalEmitter(INTERVAL_SECONDS);

  /**
   * @param {THREE.Object3D} scene where the copies stand
   * @param {THREE.Object3D} source the figure's root, fully built (a direct child of the scene)
   * @param {(root: THREE.Object3D) => void} register draws a copy like a figure (fine glyphs)
   */
  constructor(scene, source, register) {
    this.#source = source;
    for (let i = 0; i < COPIES; i++) {
      const copy = buildCopy(source);
      scene.add(copy.root);
      register(copy.root);
      this.#copies.push(copy);
    }
  }

  /** @param {boolean} emitting true while the figure should leave copies behind */
  update(dt, emitting) {
    if (this.#emitter.update(dt, emitting)) this.#leave();
    for (const copy of this.#copies) {
      if (!copy.root.visible) continue;
      copy.age += dt;
      const level = START_LEVEL * (1 - copy.age / LIFETIME_SECONDS);
      if (level <= 0) {
        copy.root.visible = false;
        continue;
      }
      for (const material of copy.materials) material.color.setScalar(level);
    }
  }

  /** Reuses the oldest copy for the figure's pose right now. */
  #leave() {
    const copy = this.#copies[this.#next];
    this.#next = (this.#next + 1) % this.#copies.length;
    for (const [from, to] of copy.pairs) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      to.scale.copy(from.scale);
      to.visible = from.visible;
    }
    // The source may be mid-blink (hurt); a copy is always seen.
    copy.root.visible = true;
    copy.age = 0;
  }
}

/** A copy of the figure with its own bones and flat, unlit materials, and the pairs of objects it mirrors. */
function buildCopy(source) {
  const root = cloneRig(source);
  const pairs = [];
  const materials = [];
  const copyOf = new Map();
  pair(source, root, pairs);
  root.traverse((object) => {
    // Layers were cloned from the figure (it may be drawn on top); a copy starts plain and is registered afresh.
    object.layers.set(0);
    if (!object.isMesh) return;
    object.castShadow = false;
    // Shader effects (the slash trail) are live geometry of the figure, not part of its body.
    if (object.material.isShaderMaterial) {
      object.visible = false;
      return;
    }
    if (!copyOf.has(object.material)) {
      const flat = new THREE.MeshBasicMaterial({ map: object.material.map ?? null, side: object.material.side });
      copyOf.set(object.material, flat);
      materials.push(flat);
    }
    object.material = copyOf.get(object.material);
  });
  const mirrored = pairs.filter(([, to]) => !(to.isMesh && to.material.isShaderMaterial));
  root.visible = false;
  return { root, pairs: mirrored, materials, age: 0 };
}

function pair(from, to, pairs) {
  pairs.push([from, to]);
  from.children.forEach((child, i) => pair(child, to.children[i], pairs));
}
