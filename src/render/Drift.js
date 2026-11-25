import * as THREE from 'three';

const HIDDEN_Y = -100;

/**
 * A fixed pool of small particles that are born at emitters, drift on the wind, flutter
 * side to side and fade out: falling leaves under the trees, embers above the lanterns.
 * Everything lives in one buffer and one draw call; nothing is allocated per frame.
 */
export class Drift {
  #config;
  #positions;
  #velocities;
  #ages;
  #lifetimes;
  #phases;
  #geometry = new THREE.BufferGeometry();
  #emitTimer = 0;
  #nextEmitter = 0;
  #next = 0;
  #clock = 0;

  /**
   * @param {THREE.Scene} scene
   * @param {{count:number, color:number, size:number, lifetime:number, emitters:{x:number,y:number,z:number}[],
   *   spread:number, rise:number, flutter:number, wind:number}} config rise > 0 floats up, < 0 falls
   */
  constructor(scene, config) {
    if (config.emitters.length === 0) throw new Error('Drift needs at least one emitter');
    this.#config = config;
    const { count } = config;
    this.#positions = new Float32Array(count * 3);
    this.#velocities = new Float32Array(count * 3);
    this.#ages = new Float32Array(count);
    this.#lifetimes = new Float32Array(count);
    this.#phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.#positions[i * 3 + 1] = HIDDEN_Y;
      this.#ages[i] = this.#lifetimes[i] = 1;
    }
    this.#geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    const material = new THREE.PointsMaterial({ color: config.color, size: config.size, depthWrite: false });
    const points = new THREE.Points(this.#geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  update(dt) {
    this.#clock += dt;
    this.#emit(dt);
    const { flutter, wind } = this.#config;
    const gust = wind * (0.6 + 0.4 * Math.sin(this.#clock * 0.7));
    for (let i = 0; i < this.#config.count; i++) {
      if (this.#ages[i] >= this.#lifetimes[i]) continue;
      this.#ages[i] += dt;
      const p = i * 3;
      const sway = Math.sin(this.#clock * 3 + this.#phases[i]) * flutter;
      this.#positions[p] += (this.#velocities[p] + gust + sway) * dt;
      this.#positions[p + 1] += this.#velocities[p + 1] * dt;
      this.#positions[p + 2] += (this.#velocities[p + 2] + Math.cos(this.#clock * 2.3 + this.#phases[i]) * flutter * 0.5) * dt;
      if (this.#ages[i] >= this.#lifetimes[i] || this.#positions[p + 1] < 0) {
        this.#ages[i] = this.#lifetimes[i];
        this.#positions[p + 1] = HIDDEN_Y;
      }
    }
    this.#geometry.attributes.position.needsUpdate = true;
  }

  /** Births are spread evenly over time so the pool never empties or bunches up. */
  #emit(dt) {
    const { count, lifetime } = this.#config;
    const interval = lifetime / count;
    this.#emitTimer += dt;
    while (this.#emitTimer >= interval) {
      this.#emitTimer -= interval;
      this.#spawn();
    }
  }

  #spawn() {
    const { emitters, spread, rise, lifetime } = this.#config;
    const emitter = emitters[this.#nextEmitter];
    this.#nextEmitter = (this.#nextEmitter + 1) % emitters.length;
    const i = this.#next;
    this.#next = (this.#next + 1) % this.#config.count;
    const p = i * 3;
    this.#positions[p] = emitter.x + (Math.random() - 0.5) * spread;
    this.#positions[p + 1] = emitter.y + (Math.random() - 0.5) * spread * 0.5;
    this.#positions[p + 2] = emitter.z + (Math.random() - 0.5) * spread;
    this.#velocities[p] = (Math.random() - 0.5) * 0.3;
    this.#velocities[p + 1] = rise * (0.6 + Math.random() * 0.8);
    this.#velocities[p + 2] = (Math.random() - 0.5) * 0.3;
    this.#phases[i] = Math.random() * Math.PI * 2;
    this.#ages[i] = 0;
    this.#lifetimes[i] = lifetime * (0.6 + Math.random() * 0.4);
  }
}
