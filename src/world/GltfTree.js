import * as THREE from 'three';
import { Spring } from '../rules/Spring.js';

// The whole tree bends from its foot after the wind, a little behind it (a spring), so it sways, never ticks.
const BEND = 0.05;
const BEND_SPRING = Object.freeze({ stiffness: 7, damping: 1.4 });
// The models keep their daylight colours; this deepens them to the night village (trees are drawn in fine
// letters, which come out brighter).
const NIGHT_TINT = 0.55;

/**
 * A downloaded tree (assets/trees, slimmed by scripts/slim-tree-glb.mjs to height 1 with its foot at the origin),
 * sized and turned for its spot, swaying in the wind.
 * Every copy shares the geometry; each has its own materials, because SeeThrough fades trees one by one.
 */
export class GltfTree {
  #root = new THREE.Group();
  #bend = new THREE.Group();
  #bendX = new Spring(BEND_SPRING);
  #bendZ = new Spring(BEND_SPRING);

  /**
   * @param {THREE.Object3D} model a loaded tree's scene (never changed; copied)
   * @param {{x:number, z:number}} spot
   * @param {{height:number, turn:number}} look its height in world units and its yaw
   */
  constructor(scene, model, { x, z }, { height, turn }) {
    this.#root.position.set(x, 0, z);
    this.#root.add(this.#bend);
    const copy = model.clone();
    copy.scale.setScalar(height);
    copy.rotation.y = turn;
    copy.traverse((object) => {
      if (!object.isMesh) return;
      object.material = new THREE.MeshLambertMaterial({
        vertexColors: true, flatShading: true, side: THREE.DoubleSide, color: new THREE.Color().setScalar(NIGHT_TINT),
      });
      object.castShadow = true;
    });
    this.#bend.add(copy);
    scene.add(this.#root);
  }

  get root() { return this.#root; }

  /** @param {{x:number, z:number}} wind current wind push, roughly -1..1 per axis */
  update(dt, time, wind) {
    this.#bend.rotation.set(this.#bendX.update(dt, wind.z) * BEND, 0, this.#bendZ.update(dt, -wind.x) * BEND);
  }
}
