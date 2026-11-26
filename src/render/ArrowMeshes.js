import * as THREE from 'three';
import { NOCKED_ARROW_LENGTH } from './Bow.js';

// Arrows fly at the height of the archer's bow hand as it looses (the bow arm raised level at the shoulder),
// so they leave from the bow and meet the ninja at the chest.
export const ARROW_FLIGHT_HEIGHT = 1.3;
// The arrow model lit cyan from within, with a short dim streak behind so the eye catches it coming. Cyan stands
// apart from the warm village and the ninja's red. As long as the nocked one: the arrow on the bow is what flies.
const ARROW = Object.freeze({ length: NOCKED_ARROW_LENGTH, color: 0x7fe8ff, glow: 1.4 });
// Without the model, a plain glowing stick.
const STAND_IN = Object.freeze({ thickness: 0.05, glow: 1.8 });
// Faded by colour, not alpha: the figure grid keeps only opaque cells.
const STREAK = Object.freeze({ length: 0.5, thickness: 0.03, color: 0x2a8098, glow: 1.2 });

/**
 * The archers' arrows on screen: one pooled mesh group per arrow in FlyingArrows, shown where each flies and turned
 * along its flight. Draws in the figures' fine letters (`register`).
 */
export class ArrowMeshes {
  #groups;

  /**
   * @param {THREE.Scene} scene
   * @param {number} capacity as many as FlyingArrows holds
   * @param {(root: THREE.Object3D) => void} register draws a figure in fine letters
   * @param {ReturnType<import('./weaponParts.js').arrowParts>} model the arrow model made ready, or null
   */
  constructor(scene, capacity, register, model) {
    const arrow = model
      ? new THREE.MeshLambertMaterial({ map: model.map, emissive: ARROW.color, emissiveIntensity: ARROW.glow })
      : new THREE.MeshLambertMaterial({ color: 0x000000, emissive: ARROW.color, emissiveIntensity: STAND_IN.glow });
    const arrowGeometry = model?.geometry
      ?? new THREE.BoxGeometry(STAND_IN.thickness, STAND_IN.thickness, ARROW.length).translate(0, 0, ARROW.length / 2);
    const streak = new THREE.MeshLambertMaterial({ color: 0x000000, emissive: STREAK.color, emissiveIntensity: STREAK.glow });
    const streakGeometry = new THREE.BoxGeometry(STREAK.thickness, STREAK.thickness, STREAK.length);
    this.#groups = Array.from({ length: capacity }, () => {
      const group = new THREE.Group();
      // The geometry starts at the nock; the flight point is the arrow's middle.
      group.add(placed(new THREE.Mesh(arrowGeometry, arrow), -ARROW.length / 2));
      group.add(placed(new THREE.Mesh(streakGeometry, streak), -(ARROW.length + STREAK.length) / 2));
      group.visible = false;
      scene.add(group);
      register(group);
      return group;
    });
  }

  /** @param {{x:number, z:number, dirX:number, dirZ:number, isFlying:boolean}[]} arrows FlyingArrows.all */
  show(arrows) {
    arrows.forEach((arrow, i) => {
      const group = this.#groups[i];
      group.visible = arrow.isFlying;
      if (!arrow.isFlying) return;
      group.position.set(arrow.x, ARROW_FLIGHT_HEIGHT, arrow.z);
      group.rotation.y = Math.atan2(arrow.dirX, arrow.dirZ);
    });
  }

  /** No arrows in the air (the run ended). */
  hideAll() {
    for (const group of this.#groups) group.visible = false;
  }
}

function placed(mesh, z) {
  mesh.position.z = z;
  return mesh;
}
