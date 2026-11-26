import * as THREE from 'three';
import { SEE_THROUGH_LAYER } from './AsciiRenderer.js';

// Faded scenery keeps a little more than half its strength: you see through it, yet it is still there.
const FADED_OPACITY = 0.28;
// Slow enough to read as a soft fade (about a second to settle), not a sudden drop.
const FADE_RATE = 3;
const SETTLED = 0.01;
const WORLD_LAYER = 0;
// Aim at the chest, not the feet, so a low wall in front does not count as hiding someone.
const AIM_HEIGHT = 1;

/**
 * Fades any building, tree or gate standing between the camera and the ninja or an enemy,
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
   * @param {{position, setHidden(amount: number)}} player
   * @param {Iterable<{isAlive: boolean, position, setHidden(amount: number)}>} enemies
   */
  update(dt, player, enemies) {
    for (const entry of this.#entries) entry.hiding = false;
    player.setHidden(this.#markHiding(player.position));
    for (const enemy of enemies) if (enemy.isAlive) enemy.setHidden(this.#markHiding(enemy.position));
    const blend = 1 - Math.exp(-FADE_RATE * dt);
    for (const entry of this.#entries) this.#fade(entry, blend);
  }

  /**
   * Marks every occluder in front of `position`. Returns how hidden it is, 0..1: how far the most faded of them
   * has faded, so a figure dims as smoothly as the scenery in front of it turns see-through.
   */
  #markHiding(position) {
    const eye = this.#camera.position;
    const target = this.#target.set(position.x, AIM_HEIGHT, position.z);
    const distance = eye.distanceTo(target);
    this.#ray.set(eye, target.sub(eye).normalize());
    let hidden = 0;
    for (const entry of this.#entries) {
      const hit = this.#ray.intersectBox(entry.box, this.#hit);
      if (hit === null || eye.distanceTo(hit) >= distance) continue;
      entry.hiding = true;
      hidden = Math.max(hidden, (1 - entry.opacity) / (1 - FADED_OPACITY));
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
    for (const material of entry.materials) material.blendAlpha = entry.opacity;
  }
}

/** Gives every mesh under `root` its own material copies (shared within the root) and returns them. */
function ownMaterials(root) {
  const copies = new Map();
  root.traverse((object) => {
    if (!object.isMesh) return;
    if (!copies.has(object.material)) copies.set(object.material, copyMaterial(object.material));
    object.material = copies.get(object.material);
  });
  return [...copies.values()];
}

/** clone() drops shader patches (the glyph style, glyphStyles.js), so they are carried over by hand. */
function copyMaterial(material) {
  const copy = material.clone();
  copy.onBeforeCompile = material.onBeforeCompile;
  copy.customProgramCacheKey = material.customProgramCacheKey;
  return copy;
}

// Alpha carries the glyph style, not opacity, so faded scenery blends by a constant (material.blendAlpha)
// and writes its style into alpha unblended.
const FADE_BLENDING = Object.freeze({
  blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
});

function setSeeThrough({ root, materials }, seeThrough) {
  for (const material of materials) {
    material.transparent = seeThrough;
    material.blending = seeThrough ? THREE.CustomBlending : THREE.NormalBlending;
    Object.assign(material, FADE_BLENDING);
    // Changing transparency switches shader programs.
    material.needsUpdate = true;
  }
  root.traverse((object) => {
    // Leaves the world layer (so the depth pass skips it) but keeps any other: faded trees stay in fine letters.
    if (seeThrough) {
      object.userData.solidLayers = object.layers.mask;
      object.layers.disable(WORLD_LAYER);
      object.layers.enable(SEE_THROUGH_LAYER);
    } else {
      object.layers.mask = object.userData.solidLayers;
    }
  });
}
