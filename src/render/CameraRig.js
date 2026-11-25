import * as THREE from 'three';

const VIEW_DIRECTION = new THREE.Vector3(0.85, 1.25, 1.35).normalize();
const MIN_DISTANCE = 7;
const MAX_DISTANCE = 32;
const INTRO_DISTANCE = 40;
const DEFAULT_DISTANCE = 17;
const ZOOM_STEP = 2.5;
const FOLLOW_RATE = 6;
const ZOOM_RATE = 2.5;
const SHAKE_DECAY = 3;
const FOCUS_HEIGHT = 1;

/** Follows a target from a fixed high three-quarter angle, with zoom and hit shake. */
export class CameraRig {
  #camera;
  #focus = new THREE.Vector3();
  #distance = INTRO_DISTANCE;
  #targetDistance = DEFAULT_DISTANCE;
  #shake = 0;

  constructor(camera) {
    this.#camera = camera;
  }

  zoom(steps) {
    this.#targetDistance = THREE.MathUtils.clamp(
      this.#targetDistance + steps * ZOOM_STEP, MIN_DISTANCE, MAX_DISTANCE);
  }

  shake(amount) {
    this.#shake = Math.max(this.#shake, amount);
  }

  /** Ground-plane directions matching "up" and "right" on screen. */
  groundBasis() {
    const forward = new THREE.Vector3(-VIEW_DIRECTION.x, 0, -VIEW_DIRECTION.z).normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    return { forward, right };
  }

  update(dt, target) {
    const followBlend = 1 - Math.exp(-FOLLOW_RATE * dt);
    const zoomBlend = 1 - Math.exp(-ZOOM_RATE * dt);
    this.#focus.lerp(new THREE.Vector3(target.x, FOCUS_HEIGHT, target.z), followBlend);
    this.#distance += (this.#targetDistance - this.#distance) * zoomBlend;
    this.#shake = Math.max(0, this.#shake - SHAKE_DECAY * dt);

    this.#camera.position.copy(this.#focus).addScaledVector(VIEW_DIRECTION, this.#distance);
    this.#camera.position.x += (Math.random() - 0.5) * this.#shake;
    this.#camera.position.y += (Math.random() - 0.5) * this.#shake;
    this.#camera.lookAt(this.#focus);
  }
}
