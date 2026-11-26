import * as THREE from 'three';

// Arrows fly at about an archer's chest height.
export const ARROW_FLIGHT_HEIGHT = 0.9;
// A bright cyan shaft and head, with a dimmer streak behind so the eye catches it coming. Cyan stands apart from the
// warm village and the ninja's red. Faded by colour, not alpha: the figure grid keeps only opaque cells.
const SHAFT = Object.freeze({ length: 0.9, thickness: 0.06, color: 0x7fe8ff, glow: 1.8 });
const HEAD = Object.freeze({ radius: 0.07, length: 0.2 });
const STREAK = Object.freeze({ length: 1.4, thickness: 0.04, color: 0x2a8098, glow: 1.2 });

/**
 * The archers' arrows on screen: one pooled mesh group per arrow in FlyingArrows, shown where each flies and turned
 * along its flight. Built in code (there is no arrow model). Draws in the figures' fine letters (`register`).
 */
export class ArrowMeshes {
  #groups;

  /**
   * @param {THREE.Scene} scene
   * @param {number} capacity as many as FlyingArrows holds
   * @param {(root: THREE.Object3D) => void} register draws a figure in fine letters
   */
  constructor(scene, capacity, register) {
    const shaft = glowing(SHAFT);
    const streak = glowing(STREAK);
    const shaftGeometry = new THREE.BoxGeometry(SHAFT.thickness, SHAFT.thickness, SHAFT.length);
    const headGeometry = new THREE.ConeGeometry(HEAD.radius, HEAD.length, 4).rotateX(Math.PI / 2);
    const streakGeometry = new THREE.BoxGeometry(STREAK.thickness, STREAK.thickness, STREAK.length);
    this.#groups = Array.from({ length: capacity }, () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(shaftGeometry, shaft));
      group.add(placed(new THREE.Mesh(headGeometry, shaft), (SHAFT.length + HEAD.length) / 2));
      group.add(placed(new THREE.Mesh(streakGeometry, streak), -(SHAFT.length + STREAK.length) / 2));
      group.visible = false;
      scene.add(group);
      register(group);
      return group;
    });
  }

  /** @param {{x:number, z:number, dirX:number, dirZ:number, isFlying:boolean}[]} arrows FlyingArrows.all */
  /** No arrows in the air (the run ended). */
  hideAll() {
    for (const group of this.#groups) group.visible = false;
  }

  show(arrows) {
    arrows.forEach((arrow, i) => {
      const group = this.#groups[i];
      group.visible = arrow.isFlying;
      if (!arrow.isFlying) return;
      group.position.set(arrow.x, ARROW_FLIGHT_HEIGHT, arrow.z);
      group.rotation.y = Math.atan2(arrow.dirX, arrow.dirZ);
    });
  }

  hideAll() {
    for (const group of this.#groups) group.visible = false;
  }
}

function glowing({ color, glow }) {
  return new THREE.MeshLambertMaterial({ color: 0x000000, emissive: color, emissiveIntensity: glow });
}

function placed(mesh, z) {
  mesh.position.z = z;
  return mesh;
}
