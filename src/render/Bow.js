import * as THREE from 'three';

// Sizes in world units: a short bow for a small archer. Its limb bows toward +z (where the archer faces).
// LIMB builds the stand-in bow when the model failed to load.
const LIMB = Object.freeze({ halfHeight: 0.55, bulge: 0.2, thickness: 0.035, segments: 12, color: 0x5a3c24 });
const GLOW = 0.35;
const STRING = Object.freeze({ thickness: 0.012, color: 0xd8d2c4, maxPull: 0.45 });
// The nocked arrow glows from dark to the flying arrow's cyan as the draw nears loosing (the wind-up's warning).
const NOCKED = Object.freeze({ thickness: 0.04, color: new THREE.Color(0x7fe8ff), maxGlow: 1.6 });
// As long as the model arrow (weaponParts), so the stand-in matches it.
export const NOCKED_ARROW_LENGTH = 0.69;

const UP = new THREE.Vector3(0, 1, 0);

/**
 * The archer's bow: the bow model's limbs (or a code-built limb without it), a string drawn in code that pulls
 * back with the draw, and a nocked arrow that lights up as it is drawn. Stands upright facing +z, its grip at the
 * origin; the holder places it at the bow hand.
 * Lambert materials, so FigureShade can dim it with the figure; the glow uses the emissive colour.
 */
export class Bow {
  #root = new THREE.Group();
  #strings;
  #nocked;
  #restZ;
  #nock = new THREE.Vector3();
  #span = new THREE.Vector3();

  /**
   * @param {{bow: ReturnType<import('./weaponParts.js').bowParts>, arrow: ReturnType<import('./weaponParts.js').arrowParts>}} parts
   *   the loaded models made ready (weaponParts.js); either may be null
   */
  constructor({ bow, arrow }) {
    const limb = bow ? new THREE.Mesh(bow.geometry, textured(bow.map, GLOW)) : buildLimb();
    this.#root.add(limb);
    const halfHeight = bow?.tipHalfHeight ?? LIMB.halfHeight;
    this.#restZ = bow?.stringZ ?? 0;
    const stringMaterial = new THREE.MeshLambertMaterial({ color: STRING.color });
    const stringGeometry = new THREE.BoxGeometry(STRING.thickness, 1, STRING.thickness);
    this.#strings = [1, -1].map((side) => {
      const mesh = new THREE.Mesh(stringGeometry, stringMaterial);
      mesh.userData.tip = new THREE.Vector3(0, side * halfHeight, this.#restZ);
      this.#root.add(mesh);
      return mesh;
    });
    const nockedMaterial = new THREE.MeshLambertMaterial({
      map: arrow?.map ?? null, color: arrow ? 0xffffff : 0x000000, emissiveIntensity: NOCKED.maxGlow,
    });
    this.#nocked = new THREE.Mesh(arrow?.geometry ?? standInArrow(), nockedMaterial);
    this.#root.add(this.#nocked);
    this.setDraw(0);
  }

  get root() { return this.#root; }

  /** @param {number} amount 0 (string at rest, no arrow) to 1 (fully drawn, arrow glowing) */
  setDraw(amount) {
    this.#nock.set(0, 0, this.#restZ - STRING.maxPull * amount);
    for (const string of this.#strings) {
      const tip = string.userData.tip;
      this.#span.subVectors(this.#nock, tip);
      string.scale.y = this.#span.length();
      string.position.addVectors(tip, this.#nock).multiplyScalar(0.5);
      string.quaternion.setFromUnitVectors(UP, this.#span.normalize());
    }
    this.#nocked.visible = amount > 0;
    this.#nocked.position.copy(this.#nock);
    this.#nocked.material.emissive.copy(NOCKED.color).multiplyScalar(amount);
  }
}

/** The model's own colours, lit faintly from within so it reads in the dark like the figure holding it. */
function textured(map, glow) {
  return new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow });
}

function buildLimb() {
  const points = [];
  for (let i = 0; i <= LIMB.segments; i++) {
    const t = (i / LIMB.segments) * 2 - 1;
    points.push(new THREE.Vector3(0, t * LIMB.halfHeight, LIMB.bulge * (1 - t * t)));
  }
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), LIMB.segments, LIMB.thickness, 4);
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: LIMB.color, emissive: LIMB.color, emissiveIntensity: GLOW }));
}

/** A plain stick from the nock (the origin) along +z, when the arrow model failed to load. */
function standInArrow() {
  return new THREE.BoxGeometry(NOCKED.thickness, NOCKED.thickness, NOCKED_ARROW_LENGTH).translate(0, 0, NOCKED_ARROW_LENGTH / 2);
}
