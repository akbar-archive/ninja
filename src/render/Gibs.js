import * as THREE from 'three';
import { bodyHalves } from '../rules/bodyHalves.js';

const MAX_CHUNKS = 72;
// Each piece flies just long enough to show the cut, then crumbles into dust (Dust.js).
const CRUMBLE_AFTER = 0.3;
// Dots per unit of a piece's surface (sum of its three face areas): a troll's half breaks into hundreds.
const DOTS_PER_AREA = 350;
const MIN_DOTS = 4;
// A big body (a troll) would throw halves as large as flat boxes, so it skips them: it bursts at once into a
// denser cloud of dust, each half still flying its own way along the cut, and its scraps become puffs.
const BIG_BODY_SCALE = 1.2;
const BIG_DUST_DENSITY = 1.8;
const GRAVITY = 14;
const BOUNCE = 0.35;
const GROUND_FRICTION = 0.6;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
// One cut body: two big halves split along the blade at the waist, plus small scraps. The halves' heights come from
// the body's own (rules/bodyHalves.js), so together they cover it from the feet up: fixed sizes left a troll's legs
// with no piece, and they vanished on the kill. [width, depth] next to the ninja's build.
const CUT_SHARE = 0.5;
const UPPER_HALF = Object.freeze([0.4, 0.3]);
const LOWER_HALF = Object.freeze([0.36, 0.28]);
const SCRAPS = 6;
const SCRAP_SIZE = 0.12;
const SPEED = Object.freeze({ upperAlongCut: 4.5, upperUp: 4, lowerAlongCut: 1.2, scrap: 6, spin: 9 });

/**
 * A cut enemy breaking apart: its halves fly off along the slash, scraps scatter, and a moment later every piece
 * crumbles into dust. One instanced mesh and a fixed pool; no allocation per kill.
 */
export class Gibs {
  #mesh;
  #chunks = [];
  #next = 0;
  #matrix = new THREE.Matrix4();
  #rotation = new THREE.Quaternion();
  #spin = new THREE.Quaternion();
  #scale = new THREE.Vector3();
  #color = new THREE.Color();
  #dust;
  // A piece of a big body, handed straight to the dust: never drawn as a box.
  #piece = { position: new THREE.Vector3(), rotation: new THREE.Quaternion(), size: new THREE.Vector3(), velocity: new THREE.Vector3() };
  #pieceColor = new THREE.Color();
  #big = false;

  /** @param {import('./Dust.js').Dust} dust what the pieces crumble into */
  constructor(scene, dust) {
    this.#dust = dust;
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 });
    this.#mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, MAX_CHUNKS);
    this.#mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.#mesh.castShadow = true;
    this.#mesh.frustumCulled = false;
    for (let i = 0; i < MAX_CHUNKS; i++) {
      this.#mesh.setMatrixAt(i, HIDDEN);
      this.#mesh.setColorAt(i, this.#color.set(0xffffff));
      this.#chunks.push({
        age: CRUMBLE_AFTER, size: new THREE.Vector3(), color: new THREE.Color(), position: new THREE.Vector3(),
        velocity: new THREE.Vector3(), rotation: new THREE.Quaternion(), axis: new THREE.Vector3(), spinRate: 0,
      });
    }
    scene.add(this.#mesh);
  }

  /** The mesh to register for fine-glyph drawing. */
  get root() { return this.#mesh; }

  /**
   * @param {{x:number, z:number}} at where the enemy stood
   * @param {{x:number, z:number}} cut horizontal direction of the blade's travel (unit length)
   * @param {{colors: number[], scale: number, height: number}} body its palette (main colour first), its size next
   *   to the ninja (1 = his height), so a goblin breaks into small pieces and a troll into big ones, and its height
   */
  burst(at, cut, { colors, scale, height }) {
    this.#big = scale >= BIG_BODY_SCALE;
    const [main, dark = main] = colors;
    const [uw, ud] = UPPER_HALF.map((value) => value * scale);
    const [lw, ld] = LOWER_HALF.map((value) => value * scale);
    const { upper, lower } = bodyHalves(height, CUT_SHARE);
    this.#launch(at, upper.centerY, [uw, upper.height, ud], main,
      cut.x * SPEED.upperAlongCut, SPEED.upperUp, cut.z * SPEED.upperAlongCut);
    this.#launch(at, lower.centerY, [lw, lower.height, ld], dark,
      cut.x * SPEED.lowerAlongCut, 0.5, cut.z * SPEED.lowerAlongCut);
    for (let n = 0; n < SCRAPS; n++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = SPEED.scrap * (0.4 + Math.random() * 0.6);
      const size = SCRAP_SIZE * scale * (0.6 + Math.random() * 0.8);
      this.#launch(at, (1 + Math.random()) * scale, [size, size, size], colors[n % colors.length],
        Math.cos(angle) * speed + cut.x * 2, 2 + Math.random() * 4, Math.sin(angle) * speed + cut.z * 2);
    }
    this.#mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    let changed = false;
    for (let i = 0; i < MAX_CHUNKS; i++) {
      const chunk = this.#chunks[i];
      if (chunk.age >= CRUMBLE_AFTER) continue;
      chunk.age += dt;
      changed = true;
      if (chunk.age >= CRUMBLE_AFTER) {
        this.#crumble(chunk);
        this.#mesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      this.#move(chunk, dt);
      this.#mesh.setMatrixAt(i, this.#matrixOf(chunk));
    }
    if (changed) this.#mesh.instanceMatrix.needsUpdate = true;
  }

  #launch(at, height, [w, h, d], color, vx, vy, vz) {
    if (this.#big) {
      this.#crumbleAtOnce(at, height, [w, h, d], color, [vx, vy, vz]);
      return;
    }
    const i = this.#next;
    this.#next = (this.#next + 1) % MAX_CHUNKS;
    const chunk = this.#chunks[i];
    chunk.age = 0;
    chunk.size.set(w, h, d);
    chunk.position.set(at.x, height, at.z);
    chunk.velocity.set(vx, vy, vz);
    chunk.rotation.identity();
    chunk.axis.randomDirection();
    chunk.spinRate = SPEED.spin * (0.5 + Math.random());
    chunk.color.set(color);
    this.#mesh.setColorAt(i, chunk.color);
  }

  #crumbleAtOnce(at, height, [w, h, d], color, [vx, vy, vz]) {
    const piece = this.#piece;
    piece.position.set(at.x, height, at.z);
    piece.rotation.identity();
    piece.size.set(w, h, d);
    piece.velocity.set(vx, vy, vz);
    const dots = Math.round(BIG_DUST_DENSITY * Math.max(MIN_DOTS, DOTS_PER_AREA * (w * h + h * d + w * d)));
    this.#dust.crumble(piece, this.#pieceColor.set(color), dots);
  }

  #crumble(chunk) {
    const { x, y, z } = chunk.size;
    const dots = Math.max(MIN_DOTS, Math.round(DOTS_PER_AREA * (x * y + y * z + x * z)));
    this.#dust.crumble(chunk, chunk.color, dots);
  }

  #move(chunk, dt) {
    const { position, velocity, size } = chunk;
    velocity.y -= GRAVITY * dt;
    position.addScaledVector(velocity, dt);
    const rest = size.y / 2;
    if (position.y < rest) {
      position.y = rest;
      velocity.y = Math.abs(velocity.y) * BOUNCE;
      velocity.x *= GROUND_FRICTION;
      velocity.z *= GROUND_FRICTION;
      chunk.spinRate *= GROUND_FRICTION;
    }
    chunk.rotation.premultiply(this.#spin.setFromAxisAngle(chunk.axis, chunk.spinRate * dt));
  }

  #matrixOf(chunk) {
    this.#scale.copy(chunk.size);
    return this.#matrix.compose(chunk.position, this.#rotation.copy(chunk.rotation), this.#scale);
  }
}
