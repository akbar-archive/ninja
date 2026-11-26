import * as THREE from 'three';
import { DETAIL_LAYER, FADED_FINE_LAYER, SEE_THROUGH_LAYER } from './AsciiRenderer.js';
import { OccluderShape } from './OccluderShape.js';
import { LeafFade } from './LeafFade.js';

// Faded scenery keeps a little more than half its strength: you see through it, yet it is still there.
const FADED_OPACITY = 0.28;
// Slow enough to read as a soft fade (about a second to settle), not a sudden drop.
const FADE_RATE = 3;
const SETTLED = 0.01;
const WORLD_LAYER = 0;
// Aim at the chest, not the feet, so a low wall in front does not count as hiding someone.
const AIM_HEIGHT = 1;
// Scenery counts as in front only if the line of sight enters it at least this far before the figure. Shape cells
// overhang the real surfaces a little, so without it a trunk just behind the ninja dimmed him as if he stood behind it.
const IN_FRONT_BY = 0.8;

/**
 * Fades any building, tree or gate standing between the camera and the ninja or an enemy,
 * and lets figures behind it show through, dimmed, so it reads that they are behind something. Each faded object gets its own copies of its materials,
 * so fading one house never fades the others.
 */
export class SeeThrough {
  #camera;
  #entries;
  #leaves = new LeafFade();
  #ray = new THREE.Ray();
  #target = new THREE.Vector3();

  /**
   * @param {THREE.Object3D[]} occluders static scenery, already placed in the scene
   * @param {THREE.Object3D[]} leafy the occluders (trees, bamboo) that fade leaf by leaf, only where in front of someone
   */
  constructor(camera, occluders, leafy) {
    this.#camera = camera;
    this.#entries = occluders.map((root) => this.#entryFor(root, leafy.includes(root)));
  }

  #entryFor(root, leafy) {
    const entry = { root, leafy, shape: new OccluderShape(root), materials: ownMaterials(root), opacity: 1, hiding: false };
    if (leafy) {
      this.#leaves.preparePieces(root);
      entry.amount = { value: 0 };
      for (const material of entry.materials) {
        this.#leaves.fade(material, entry.amount, { fadedOpacity: FADED_OPACITY, inFrontBy: IN_FRONT_BY });
      }
    }
    return entry;
  }

  /**
   * @param {{position, setHidden(amount: number)}} player
   * @param {Iterable<{isAlive: boolean, position, setHidden(amount: number)}>} enemies
   */
  update(dt, player, enemies) {
    for (const entry of this.#entries) entry.hiding = false;
    this.#leaves.clear();
    player.setHidden(this.#markHiding(player.position));
    for (const enemy of enemies) if (enemy.isAlive) enemy.setHidden(this.#markHiding(enemy.position));
    this.#leaves.finish();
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
    this.#leaves.add(target);
    const distance = eye.distanceTo(target);
    this.#ray.set(eye, target.sub(eye).normalize());
    let hidden = 0;
    for (const entry of this.#entries) {
      if (!entry.shape.isEnteredBefore(this.#ray, distance - IN_FRONT_BY)) continue;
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
    if (entry.leafy) entry.amount.value = (1 - entry.opacity) / (1 - FADED_OPACITY);
    else for (const material of entry.materials) material.blendAlpha = entry.opacity;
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

// World materials write the glyph style into alpha unblended (alpha carries the style code, not opacity).
const WORLD_FADE_BLENDING = Object.freeze({
  blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
});

// Leafy scenery (trees, bamboo) is drawn in the fine pass, where alpha means presence, and its alpha is its pieces'
// fade (LeafFade): over an empty cell it leaves alpha = the hole's opacity, over a figure drawn there alpha stays 1
// and the colours mix.
const LEAFY_FADE_BLENDING = Object.freeze({
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
});

function setSeeThrough({ root, materials, leafy }, seeThrough) {
  const blending = leafy ? LEAFY_FADE_BLENDING : WORLD_FADE_BLENDING;
  for (const material of materials) {
    material.transparent = seeThrough;
    material.blending = seeThrough ? THREE.CustomBlending : THREE.NormalBlending;
    Object.assign(material, blending);
    // Changing transparency switches shader programs.
    material.needsUpdate = true;
  }
  root.traverse((object) => {
    // Leaves the world layer (so the depth pass skips it) but keeps any other.
    // Faded fine scenery moves from DETAIL_LAYER to FADED_FINE_LAYER so its canopy blends once (front-most surface only).
    if (seeThrough) {
      object.userData.solidLayers = object.layers.mask;
      object.layers.disable(WORLD_LAYER);
      object.layers.enable(SEE_THROUGH_LAYER);
      if (leafy) {
        object.layers.disable(DETAIL_LAYER);
        object.layers.enable(FADED_FINE_LAYER);
      }
    } else {
      object.layers.mask = object.userData.solidLayers;
    }
  });
}
