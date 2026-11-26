import * as THREE from 'three';

// Sizes in world units: a short bow for a small archer. Its limb bows toward +z (where the archer faces).
const LIMB = Object.freeze({ halfHeight: 0.55, bulge: 0.2, thickness: 0.035, segments: 12, color: 0x5a3c24, glow: 0.35 });
const STRING = Object.freeze({ thickness: 0.012, color: 0xd8d2c4, maxPull: 0.45 });
// The nocked arrow glows from dark to the flying arrow's cyan as the draw nears loosing (the wind-up's warning).
const NOCKED = Object.freeze({ length: 0.8, thickness: 0.04, color: new THREE.Color(0x7fe8ff), maxGlow: 1.6 });

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * A bow built in code (no model exists): a curved limb, a string that pulls back with the draw, and a nocked arrow
 * that lights up as it is drawn. Stands upright facing +z; the holder places it at the bow hand.
 * Lambert materials, so FigureShade can dim it with the figure; the glow uses the emissive colour.
 */
export class Bow {
  #root = new THREE.Group();
  #strings;
  #nocked;
  #nock = new THREE.Vector3();
  #span = new THREE.Vector3();

  constructor() {
    this.#root.add(buildLimb());
    const stringMaterial = new THREE.MeshLambertMaterial({ color: STRING.color });
    const stringGeometry = new THREE.BoxGeometry(STRING.thickness, 1, STRING.thickness);
    this.#strings = [1, -1].map((side) => {
      const mesh = new THREE.Mesh(stringGeometry, stringMaterial);
      mesh.userData.tip = new THREE.Vector3(0, side * LIMB.halfHeight, 0);
      this.#root.add(mesh);
      return mesh;
    });
    this.#nocked = new THREE.Mesh(
      new THREE.BoxGeometry(NOCKED.thickness, NOCKED.thickness, NOCKED.length),
      new THREE.MeshLambertMaterial({ color: 0x000000, emissive: 0x000000, emissiveIntensity: NOCKED.maxGlow }),
    );
    this.#root.add(this.#nocked);
    this.setDraw(0);
  }

  get root() { return this.#root; }

  /** @param {number} amount 0 (string at rest, no arrow) to 1 (fully drawn, arrow glowing) */
  setDraw(amount) {
    this.#nock.set(0, 0, -STRING.maxPull * amount);
    for (const string of this.#strings) {
      const tip = string.userData.tip;
      this.#span.subVectors(this.#nock, tip);
      string.scale.y = this.#span.length();
      string.position.addVectors(tip, this.#nock).multiplyScalar(0.5);
      string.quaternion.setFromUnitVectors(UP, this.#span.normalize());
    }
    this.#nocked.visible = amount > 0;
    this.#nocked.position.copy(this.#nock).addScaledVector(FORWARD, NOCKED.length / 2);
    this.#nocked.material.emissive.copy(NOCKED.color).multiplyScalar(amount);
  }
}

function buildLimb() {
  const points = [];
  for (let i = 0; i <= LIMB.segments; i++) {
    const t = (i / LIMB.segments) * 2 - 1;
    points.push(new THREE.Vector3(0, t * LIMB.halfHeight, LIMB.bulge * (1 - t * t)));
  }
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), LIMB.segments, LIMB.thickness, 4);
  const material = new THREE.MeshLambertMaterial({ color: LIMB.color, emissive: LIMB.color, emissiveIntensity: LIMB.glow });
  return new THREE.Mesh(geometry, material);
}
