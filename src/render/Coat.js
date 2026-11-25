import * as THREE from 'three';
import { Spring } from '../rules/Spring.js';

const PANEL_COUNT = 8;
const PANEL_OVERLAP = 1.2;
const REST_FLARE = 0.17;
// Moving pushes the leading panels against the legs and lets the trailing ones billow out.
const DRAG_PER_SPEED = 0.09;
const MAX_DRAG = 0.55;
// Spinning on the spot throws the hem outward.
const SPIN_FLARE = 0.06;
const MAX_SPIN_FLARE = 0.35;
// Each stride kicks the side panels.
const STRIDE_KICK = 0.22;
const PANEL_SPRING = Object.freeze({ stiffness: 90, damping: 6.5 });

/**
 * A long coat skirt made of panels hinged at the waist. Each panel is a spring,
 * so the hem lags, billows and settles instead of moving as one rigid tube.
 */
export class Coat {
  #panels = [];

  /** Panel geometry for a skirt of `radius` and `length`; build once and share. */
  static createGeometry(radius, length) {
    const width = 2 * radius * Math.sin(Math.PI / PANEL_COUNT) * PANEL_OVERLAP;
    return new THREE.BoxGeometry(width, length, 0.035).translate(0, -length / 2, radius);
  }

  /** @param {THREE.Object3D} waist pivot the panels hang from */
  constructor(waist, geometry, material) {
    for (let i = 0; i < PANEL_COUNT; i++) {
      // Offset by half a panel so a seam, not a panel, sits at the front: the coat reads as open.
      const angle = ((i + 0.5) / PANEL_COUNT) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = angle;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      pivot.add(mesh);
      waist.add(pivot);

      const spring = new Spring(PANEL_SPRING);
      spring.reset(REST_FLARE);
      this.#panels.push({ pivot, spring, front: Math.cos(angle), side: Math.sin(angle) });
    }
  }

  /**
   * @param {{forward:number, sideways:number, turnRate:number}} motion local velocity (units/s) and yaw rate (rad/s)
   * @param {number} stride -1..1 leg swing
   */
  update(dt, motion, stride) {
    const spin = Math.min(MAX_SPIN_FLARE, Math.abs(motion.turnRate) * SPIN_FLARE);
    for (const { pivot, spring, front, side } of this.#panels) {
      const headwind = motion.forward * front + motion.sideways * side;
      const drag = THREE.MathUtils.clamp(-headwind * DRAG_PER_SPEED, -REST_FLARE, MAX_DRAG);
      const target = REST_FLARE + drag + spin + stride * side * STRIDE_KICK;
      // A negative pitch swings the hanging panel outward, away from the body.
      pivot.rotation.x = -spring.update(dt, target);
    }
  }
}
