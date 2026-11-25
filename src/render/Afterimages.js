import * as THREE from 'three';
import { TrailSpacing } from '../rules/TrailSpacing.js';
import { cloneRig } from './cloneRig.js';

// One copy per this much ground: overlapping (the ninja is about 0.6 wide), so the chain has no gaps.
// A dash covers about 3 units, so about 11 copies; the pool holds a few spare.
const SPACING = 0.3;
const COPIES = 14;
// The newest copy, right behind the ninja, is nearly as bright as him; each older one is fainter.
const BRIGHTEST = 0.75;
const FADE_SECONDS = 0.3;
// When the dash ends the chain snaps back into the ninja (share of the way closed per second, exponential).
const PULL_PER_SECOND = 20;

/**
 * Dash afterimages: frozen grey copies of the ninja left along his path, faintest at the start and brightest
 * right behind him. When the dash ends they rush into him as they fade.
 * Copies are built once and reused. They are drawn from a light mesh when one is given (they are faint and brief,
 * so detail would be wasted), unlit and without shadows. They fade by colour, not alpha,
 * because the figure grid keeps only opaque cells.
 */
export class Afterimages {
  #source;
  #copies = [];
  #next = 0;
  #spacing = new TrailSpacing(SPACING);
  #wasEmitting = false;
  #last = new THREE.Vector3();
  #step = new THREE.Vector3();

  /**
   * @param {THREE.Object3D} scene where the copies stand
   * @param {THREE.Object3D} source the figure's root, fully built (a direct child of the scene)
   * @param {(root: THREE.Object3D) => void} register draws a copy like a figure (fine glyphs)
   * @param {THREE.Object3D|null} [lightBody] a loaded low-detail version of the figure's skinned mesh
   *   (same skeleton), or null to copy the full mesh
   */
  constructor(scene, source, register, lightBody = null) {
    this.#source = source;
    const geometry = lightBody && skinnedGeometryOf(lightBody);
    for (let i = 0; i < COPIES; i++) {
      const copy = buildCopy(source, geometry);
      scene.add(copy.root);
      register(copy.root);
      this.#copies.push(copy);
    }
  }

  /** @param {boolean} emitting true while the figure dashes */
  update(dt, emitting) {
    const at = this.#source.position;
    if (emitting && !this.#wasEmitting) {
      this.#spacing.reset();
      this.#leave(at, 0);
    } else if (emitting) {
      const moved = this.#step.subVectors(at, this.#last).length();
      if (moved > 0) this.#spacing.advance(moved, (back) => this.#leave(at, back / moved));
    }
    this.#wasEmitting = emitting;
    this.#last.copy(at);
    this.#fade(dt, emitting);
  }

  #fade(dt, emitting) {
    const pull = 1 - Math.exp(-PULL_PER_SECOND * dt);
    for (const copy of this.#copies) {
      if (!copy.root.visible) continue;
      copy.age += dt;
      const level = BRIGHTEST * (1 - copy.age / FADE_SECONDS);
      if (level <= 0) {
        copy.root.visible = false;
        continue;
      }
      for (const material of copy.materials) material.color.setScalar(level);
      if (!emitting) copy.root.position.lerp(this.#source.position, pull);
    }
  }

  /** Reuses the oldest copy for the figure's pose right now, `share` of this step's length behind it. */
  #leave(at, share) {
    const copy = this.#copies[this.#next];
    this.#next = (this.#next + 1) % this.#copies.length;
    for (const [from, to] of copy.pairs) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      to.scale.copy(from.scale);
      to.visible = from.visible;
    }
    copy.root.position.copy(at).addScaledVector(this.#step, -share);
    // The source may be mid-blink (hurt); a copy is always seen.
    copy.root.visible = true;
    copy.age = 0;
  }
}

/** A copy of the figure with its own bones and flat, unlit materials, and the pairs of objects it mirrors. */
function buildCopy(source, lightGeometry) {
  const root = cloneRig(source);
  const pairs = [];
  pair(source, root, pairs);
  const materials = [];
  const flatOf = new Map();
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
    if (object.isSkinnedMesh && lightGeometry) object.geometry = lightGeometry;
    if (!flatOf.has(object.material)) {
      const flat = new THREE.MeshBasicMaterial({ map: object.material.map ?? null, side: object.material.side });
      flatOf.set(object.material, flat);
      materials.push(flat);
    }
    object.material = flatOf.get(object.material);
  });
  root.visible = false;
  return { root, pairs: pairs.filter(([, to]) => !to.material?.isShaderMaterial), materials, age: 0 };
}

function pair(from, to, pairs) {
  pairs.push([from, to]);
  from.children.forEach((child, i) => pair(child, to.children[i], pairs));
}

function skinnedGeometryOf(body) {
  let geometry = null;
  body.traverse((object) => { geometry ??= object.isSkinnedMesh ? object.geometry : null; });
  if (!geometry) throw new Error('The light body has no skinned mesh');
  return geometry;
}
