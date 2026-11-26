import * as THREE from 'three';
import { createRandom } from '../rules/random.js';

// While charging, a red brush stroke reaches out along the ground from the ninja, growing with the stance and
// throbbing once it is armed: where the cut will go.
const AIM = Object.freeze({ height: 0.06, width: 0.45, minLevel: 0.35, maxLevel: 1, pulsePerSecond: 2.2, pulse: 0.25 });
// After the cut a wide crimson stroke hangs at blade height along the path, around a white-hot core that
// burns out first, then the red dims away.
const STREAK = Object.freeze({ height: 1.1, width: 1.0, coreWidth: 0.2, seconds: 0.7, coreSeconds: 0.22, level: 1.7 });
const RED = Object.freeze(new THREE.Color(1, 0.12, 0.08));
const HOT_RED = Object.freeze(new THREE.Color(1, 0.35, 0.2));
// Brush strokes: many segments, ragged edges (each side its own jitter), thick in the middle, sharp at the ends.
const BRUSH = Object.freeze({ segments: 40, ragged: 0.45, seed: 77 });

/** The iai's line, painted like a brush stroke in red: where the cut will go while charging, and the slash it leaves. */
export class DrawCutLine {
  #root = new THREE.Group();
  #aim;
  #streak;
  #core;
  #streakLeft = 0;
  #clock = 0;

  constructor(scene) {
    const random = createRandom(BRUSH.seed);
    // Thick at the ninja's feet, tapering to a point at the far end.
    this.#aim = this.#stroke(createBrushGeometry(random, (t) => (1 - t) ** 0.6));
    // A guide, not scenery: drawn over the ground, bridges and walls it crosses (it lies almost flat, so
    // a bridge deck used to cover it), but first, so enemies standing on it still show above it.
    this.#aim.material.depthTest = false;
    this.#aim.material.depthWrite = false;
    this.#aim.renderOrder = -1;
    // Swelling from a point to full width and back: a slash mark.
    const slash = (t) => Math.sin(Math.PI * t) ** 0.7;
    this.#streak = this.#stroke(createBrushGeometry(random, slash));
    this.#core = this.#stroke(createBrushGeometry(random, slash));
    scene.add(this.#root);
  }

  get root() { return this.#root; }

  /** @param {{x: number, z: number}} from  @param {number} facing  @param {number} progress 0..1 of the charge */
  aim(from, facing, length, progress) {
    const grown = length * (1 - (1 - progress) ** 3);
    place(this.#aim, from, facing, grown, AIM.height, AIM.width);
    const armed = progress >= 1 ? 1 : 0;
    const throb = 1 - AIM.pulse * armed * (0.5 + 0.5 * Math.sin(this.#clock * AIM.pulsePerSecond * Math.PI * 2));
    const level = THREE.MathUtils.lerp(AIM.minLevel, AIM.maxLevel, progress) * throb;
    this.#aim.material.color.copy(RED).multiplyScalar(level);
    this.#aim.visible = true;
  }

  /** @param {{from: {x, z}, to: {x, z}}} cut */
  streak({ from, to }) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const facing = Math.atan2(to.x - from.x, to.z - from.z);
    place(this.#streak, from, facing, length, STREAK.height, STREAK.width);
    place(this.#core, from, facing, length, STREAK.height + 0.01, STREAK.coreWidth);
    this.#streakLeft = STREAK.seconds;
    this.#aim.visible = false;
  }

  update(dt, aiming) {
    this.#clock += dt;
    if (!aiming) this.#aim.visible = false;
    if (this.#streakLeft <= 0) return;
    this.#streakLeft = Math.max(0, this.#streakLeft - dt);
    const age = STREAK.seconds - this.#streakLeft;
    const left = this.#streakLeft / STREAK.seconds;
    // Opaque, dimmed by colour: the figure grid keeps only solid cells.
    this.#streak.material.color.copy(HOT_RED).lerp(RED, 1 - left).multiplyScalar(STREAK.level * left * left);
    this.#streak.visible = this.#streakLeft > 0;
    const coreLeft = Math.max(0, 1 - age / STREAK.coreSeconds);
    this.#core.material.color.setScalar(STREAK.level * coreLeft);
    this.#core.visible = coreLeft > 0;
  }

  #stroke(geometry) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.#root.add(mesh);
    return mesh;
  }
}

function place(mesh, from, facing, length, height, width) {
  mesh.position.set(from.x, height, from.z);
  mesh.rotation.y = facing;
  mesh.scale.set(width, 1, Math.max(length, 0.01));
  mesh.visible = true;
}

/**
 * A flat strip from z = 0 to 1 (unit width at its widest), its half-width given by `profile(t)` and
 * roughened on each edge separately, like a stroke of a dry brush.
 */
function createBrushGeometry(random, profile) {
  const { segments, ragged } = BRUSH;
  const positions = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const half = 0.5 * profile(t);
    const left = half * (1 - ragged * random());
    const right = half * (1 - ragged * random());
    positions.push(-left, 0, t, right, 0, t);
  }
  const indices = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}
