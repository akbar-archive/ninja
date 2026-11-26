import * as THREE from 'three';

// Enough for two trolls cut in one draw-cut (about 2,300 dots each, now that the halves cover the whole body) and a
// few smaller kills at once; the oldest dots are reused beyond that.
const MAX_DOTS = 6000;
const SIZE = 0.07;
const LIFETIME = Object.freeze({ min: 0.7, range: 0.6 });
// How much of the piece's flight the dots keep, how fast they spread on their own, and how they drift.
const INHERIT = 0.35;
const SPREAD = 1.6;
const RISE = 0.9;
const DRAG = 2.8;
// A dot flares toward white as it breaks off, then dims to black: the fine grid keeps only opaque cells,
// so dots fade by colour, not alpha.
const FLARE_SECONDS = 0.08;
const FLARE = 0.6;
const WHITE = new THREE.Color(0xffffff);
const NOWHERE = 1e5;
// The sheet a draw-cut leaves: about as wide as its reach, and from the knees to above the head.
const MIST = Object.freeze({ width: 0.6, height: 1.6 });

/**
 * A body crumbling into dust: hundreds of tiny dots, each its own colour, drifting apart and fading out.
 * One Points mesh and a fixed pool (the oldest dots are reused), no allocation per kill.
 */
export class Dust {
  #points;
  #positions = new Float32Array(MAX_DOTS * 3);
  #colors = new Float32Array(MAX_DOTS * 3);
  #dots = [];
  #next = 0;
  #live = 0;
  #point = new THREE.Vector3();
  #line = { position: new THREE.Vector3(), rotation: new THREE.Quaternion(), size: new THREE.Vector3(), velocity: new THREE.Vector3() };
  #lineColor = new THREE.Color();
  #shown = new THREE.Color();

  constructor(scene) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.#colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.#points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: SIZE, vertexColors: true }));
    this.#points.frustumCulled = false;
    for (let i = 0; i < MAX_DOTS; i++) {
      this.#positions[i * 3 + 1] = NOWHERE;
      this.#dots.push({ age: 0, life: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3(), color: new THREE.Color() });
    }
    scene.add(this.#points);
  }

  /** The mesh to register for fine-glyph drawing. */
  get root() { return this.#points; }

  /**
   * Breaks a box-shaped piece into dots that fill it.
   * @param {{position: THREE.Vector3, rotation: THREE.Quaternion, size: THREE.Vector3, velocity: THREE.Vector3}} piece
   * @param {THREE.Color} color the piece's colour
   * @param {number} count how many dots
   */
  crumble({ position, rotation, size, velocity }, color, count) {
    for (let n = 0; n < count; n++) {
      const dot = this.#dots[this.#next];
      this.#next = (this.#next + 1) % MAX_DOTS;
      const local = this.#point.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      dot.position.copy(local.multiply(size).applyQuaternion(rotation)).add(position);
      // Out from the piece's middle, plus some of its own flight, plus a little scatter.
      dot.velocity.copy(local).normalize().multiplyScalar(SPREAD * (0.4 + Math.random() * 0.6))
        .addScaledVector(velocity, INHERIT);
      dot.velocity.y += RISE * Math.random();
      // Neighbouring dots differ a little in shade, so the cloud has texture.
      dot.color.copy(color).multiplyScalar(0.75 + Math.random() * 0.5);
      dot.age = 0;
      dot.life = LIFETIME.min + Math.random() * LIFETIME.range;
    }
    this.#live = MAX_DOTS;
  }

  /**
   * A thin sheet of dots hanging along a straight path (the draw-cut's), then drifting apart.
   * @param {{x, z}} from  @param {{x, z}} to  @param {number} height of the sheet's middle
   */
  mistAlong(from, to, height, color, count) {
    const line = this.#line;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    line.position.set((from.x + to.x) / 2, height, (from.z + to.z) / 2);
    line.rotation.setFromAxisAngle(this.#point.set(0, 1, 0), Math.atan2(dx, dz));
    line.size.set(MIST.width, MIST.height, Math.hypot(dx, dz));
    this.crumble(line, this.#lineColor.set(color), count);
  }

  update(dt) {
    if (this.#live === 0) return;
    let live = 0;
    const slow = Math.exp(-DRAG * dt);
    for (let i = 0; i < MAX_DOTS; i++) {
      const dot = this.#dots[i];
      if (dot.age >= dot.life) continue;
      dot.age += dt;
      if (dot.age >= dot.life) {
        this.#positions[i * 3 + 1] = NOWHERE;
        continue;
      }
      live++;
      dot.velocity.multiplyScalar(slow);
      dot.velocity.y += RISE * dt;
      dot.position.addScaledVector(dot.velocity, dt);
      dot.position.toArray(this.#positions, i * 3);
      this.#shownColor(dot).toArray(this.#colors, i * 3);
    }
    this.#live = live;
    const { attributes } = this.#points.geometry;
    attributes.position.needsUpdate = true;
    attributes.color.needsUpdate = true;
  }

  /** Flares bright as it breaks off, then dims smoothly to nothing. */
  #shownColor(dot) {
    const left = 1 - dot.age / dot.life;
    const flare = Math.max(0, 1 - dot.age / FLARE_SECONDS) * FLARE;
    return this.#shown.copy(dot.color).lerp(WHITE, flare).multiplyScalar(left * left);
  }
}
