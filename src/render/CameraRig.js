import * as THREE from 'three';
import { distanceToFit } from './cameraMath.js';

export { distanceToFit };

// High three-quarter view, looking toward -z with a slight sideways angle, as in the demo.
const VIEW_DIRECTION = Object.freeze(new THREE.Vector3(0.45, 0.95, 1.4).normalize());
// Always keep this much ground around the ninja on screen (well beyond any enemy's reach).
const KEEP_VISIBLE_RADIUS = 3.6;
const ABSOLUTE_MIN_DISTANCE = 6;
// Where play starts: far enough to see the houses around the plaza; the wheel zooms from here.
const START_DISTANCE = 15;
const MAX_DISTANCE = 32;
const INTRO_DISTANCE = 42;
const ZOOM_STEP = 2.5;
const FOLLOW_RATE = 6;
const ZOOM_RATE = 1.6;
const SHAKE_DECAY = 3;
// Shake is a smooth wobble, not a new random spot every frame: per-frame jitter strobed and tired players' eyes.
const SHAKE_SWAY = 0.35;
const SHAKE_RATE_X = 2 * Math.PI * 9;
const SHAKE_RATE_Y = 2 * Math.PI * 7;
// A kill snaps the camera in by a share of its distance, then it eases back out.
const PUNCH_RECOVER_RATE = 7;
const MAX_PUNCH = 0.2;
const FOCUS_HEIGHT = 1;
// Paused, the camera eases back a little to show more of the village, and returns on resume.
const PAUSE_PULL_BACK = 1.3;
const PAUSE_EASE_RATE = 2.5;
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** Follows the ninja from a fixed angle, with an intro glide, wheel zoom and hit shake. */
export class CameraRig {
  #camera;
  #focus = new THREE.Vector3();
  #desiredFocus = new THREE.Vector3();
  #minDistance = ABSOLUTE_MIN_DISTANCE;
  #distance = INTRO_DISTANCE;
  #targetDistance = 0;
  #shake = 0;
  #shakeClock = 0;
  #raycaster = new THREE.Raycaster();
  #screenPoint = new THREE.Vector2();
  #groundHit = new THREE.Vector3();
  #punch = 0;
  #pullBack = 1;
  #pausedTarget = 1;
  #basis = {
    forward: new THREE.Vector3(-VIEW_DIRECTION.x, 0, -VIEW_DIRECTION.z).normalize(),
    right: new THREE.Vector3(),
  };

  constructor(camera) {
    this.#camera = camera;
    const { forward, right } = this.#basis;
    right.set(-forward.z, 0, forward.x);
    this.setAspect(camera.aspect);
    this.#targetDistance = this.#clampDistance(START_DISTANCE);
  }

  /** Ground-plane directions matching "up" and "right" on screen (cached; do not mutate). */
  groundBasis() {
    return this.#basis;
  }

  /**
   * The ground point under a screen position (normalized device coordinates), written into `out`.
   * Returns null when that ray never meets the ground (above the horizon).
   */
  groundPointAt(screen, out) {
    this.#raycaster.setFromCamera(this.#screenPoint.set(screen.x, screen.y), this.#camera);
    const hit = this.#raycaster.ray.intersectPlane(GROUND, this.#groundHit);
    if (!hit) return null;
    out.x = hit.x;
    out.z = hit.z;
    return out;
  }

  setAspect(aspect) {
    this.#camera.aspect = aspect;
    this.#camera.updateProjectionMatrix();
    const fovRadians = THREE.MathUtils.degToRad(this.#camera.fov);
    this.#minDistance = Math.max(ABSOLUTE_MIN_DISTANCE, distanceToFit(KEEP_VISIBLE_RADIUS, fovRadians, aspect));
    this.#targetDistance = this.#clampDistance(this.#targetDistance);
  }

  startIntro() {
    this.#distance = INTRO_DISTANCE;
  }

  zoom(steps) {
    this.#targetDistance = this.#clampDistance(this.#targetDistance + steps * ZOOM_STEP);
  }

  shake(amount) {
    this.#shake = Math.max(this.#shake, amount);
  }

  /** Eases the camera back while paused and in again on resume. */
  setPaused(paused) {
    this.#pausedTarget = paused ? PAUSE_PULL_BACK : 1;
  }

  /** @param {number} amount share of the camera distance to jump in by (0.1 = 10% closer) */
  punch(amount) {
    this.#punch = Math.min(MAX_PUNCH, Math.max(this.#punch, amount));
  }

  update(dt, target) {
    this.#desiredFocus.set(target.x, FOCUS_HEIGHT, target.z);
    this.#focus.lerp(this.#desiredFocus, 1 - Math.exp(-FOLLOW_RATE * dt));
    this.#distance += (this.#targetDistance - this.#distance) * (1 - Math.exp(-ZOOM_RATE * dt));
    this.#shake = Math.max(0, this.#shake - SHAKE_DECAY * dt);
    this.#shakeClock += dt;
    this.#punch *= Math.exp(-PUNCH_RECOVER_RATE * dt);
    this.#pullBack += (this.#pausedTarget - this.#pullBack) * (1 - Math.exp(-PAUSE_EASE_RATE * dt));

    const distance = this.#distance * (1 - this.#punch) * this.#pullBack;
    const position = this.#camera.position.copy(this.#focus).addScaledVector(VIEW_DIRECTION, distance);
    position.x += Math.sin(this.#shakeClock * SHAKE_RATE_X) * SHAKE_SWAY * this.#shake;
    position.y += Math.cos(this.#shakeClock * SHAKE_RATE_Y) * SHAKE_SWAY * this.#shake;
    this.#camera.lookAt(this.#focus);
  }

  #clampDistance(distance) {
    return THREE.MathUtils.clamp(distance, this.#minDistance, Math.max(MAX_DISTANCE, this.#minDistance));
  }
}
