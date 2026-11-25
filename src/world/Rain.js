import * as THREE from 'three';

const DROPS = 900;
const COLOR = 0x6a7298;
const TOP = 14;
const FALL_SPEED = 17;
const STREAK_SECONDS = 0.035;
// How far the wind (roughly -1..1) pushes the rain sideways, in units per second.
const WIND_PUSH = 5;
const MARGIN = 6;

/**
 * Rain over the whole courtyard: thin streaks falling at a slant set by the wind,
 * each one wrapping back to the sky when it reaches the ground. One draw call, no allocation.
 */
export class Rain {
  #area;
  #positions = new Float32Array(DROPS * 6);
  #heads = new Float32Array(DROPS * 3);
  #geometry = new THREE.BufferGeometry();

  /** @param {{minX:number, maxX:number, minZ:number, maxZ:number}} bounds the area to cover (a margin is added) */
  constructor(scene, bounds) {
    this.#area = {
      minX: bounds.minX - MARGIN, width: bounds.maxX - bounds.minX + MARGIN * 2,
      minZ: bounds.minZ - MARGIN, depth: bounds.maxZ - bounds.minZ + MARGIN * 2,
    };
    for (let i = 0; i < DROPS; i++) this.#respawn(i, Math.random() * TOP);
    this.#geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    const streaks = new THREE.LineSegments(this.#geometry, new THREE.LineBasicMaterial({ color: COLOR }));
    streaks.frustumCulled = false;
    scene.add(streaks);
  }

  /** @param {{x:number, z:number}} wind */
  update(dt, wind) {
    const vx = wind.x * WIND_PUSH;
    const vz = wind.z * WIND_PUSH;
    for (let i = 0; i < DROPS; i++) {
      const h = i * 3;
      this.#heads[h] += vx * dt;
      this.#heads[h + 1] -= FALL_SPEED * dt;
      this.#heads[h + 2] += vz * dt;
      if (this.#heads[h + 1] < 0) this.#respawn(i, TOP);
      this.#writeStreak(i, vx, vz);
    }
    this.#geometry.attributes.position.needsUpdate = true;
  }

  #respawn(i, height) {
    const h = i * 3;
    this.#heads[h] = this.#area.minX + Math.random() * this.#area.width;
    this.#heads[h + 1] = height;
    this.#heads[h + 2] = this.#area.minZ + Math.random() * this.#area.depth;
  }

  /** The tail trails the head by where the drop was a moment ago, so the streak leans with the wind. */
  #writeStreak(i, vx, vz) {
    const h = i * 3;
    const p = i * 6;
    const x = this.#heads[h];
    const y = this.#heads[h + 1];
    const z = this.#heads[h + 2];
    this.#positions[p] = x;
    this.#positions[p + 1] = y;
    this.#positions[p + 2] = z;
    this.#positions[p + 3] = x - vx * STREAK_SECONDS;
    this.#positions[p + 4] = y + FALL_SPEED * STREAK_SECONDS;
    this.#positions[p + 5] = z - vz * STREAK_SECONDS;
  }
}
