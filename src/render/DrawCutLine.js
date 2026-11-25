import * as THREE from 'three';

const WIDTH = 0.12;
// While charging the line lies on the ground ahead, brightening as the stance builds.
const AIM = Object.freeze({ height: 0.06, minLevel: 0.15, maxLevel: 0.7 });
// After the cut a bright streak hangs at blade height along the path, then fades.
const STREAK = Object.freeze({ height: 1.1, width: 0.22, seconds: 0.45, level: 1.6 });

/** The thin line of light of the iai: where the cut will go while charging, and the streak it leaves. */
export class DrawCutLine {
  #mesh;
  #streakLeft = 0;

  constructor(scene) {
    // A unit strip running from the origin along +z, stretched and turned to fit.
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    // Opaque and dimmed by colour: the figure grid keeps only solid cells.
    this.#mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.#mesh.visible = false;
    this.#mesh.frustumCulled = false;
    scene.add(this.#mesh);
  }

  get root() { return this.#mesh; }

  /** @param {{x: number, z: number}} from  @param {number} facing  @param {number} progress 0..1 of the charge */
  aim(from, facing, length, progress) {
    if (this.#streakLeft > 0) return;
    this.#place(from, facing, length, AIM.height, WIDTH);
    this.#mesh.material.color.setScalar(THREE.MathUtils.lerp(AIM.minLevel, AIM.maxLevel, progress));
    this.#mesh.visible = true;
  }

  /** @param {{from: {x, z}, to: {x, z}}} cut */
  streak({ from, to }) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    this.#place(from, Math.atan2(to.x - from.x, to.z - from.z), length, STREAK.height, STREAK.width);
    this.#streakLeft = STREAK.seconds;
    this.#mesh.visible = true;
  }

  /** Hides the aim; a streak still plays out. */
  update(dt, aiming) {
    if (this.#streakLeft > 0) {
      this.#streakLeft = Math.max(0, this.#streakLeft - dt);
      this.#mesh.material.color.setScalar(STREAK.level * (this.#streakLeft / STREAK.seconds));
      this.#mesh.visible = this.#streakLeft > 0;
      return;
    }
    if (!aiming) this.#mesh.visible = false;
  }

  #place(from, facing, length, height, width) {
    this.#mesh.position.set(from.x, height, from.z);
    this.#mesh.rotation.y = facing;
    this.#mesh.scale.set(width, 1, Math.max(length, 0.01));
  }
}
