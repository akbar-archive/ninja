import * as THREE from 'three';

// An iron-studded club (kanabo) built in code: a tapered shaft with studs round its head.
const CLUB = Object.freeze({
  length: 2.4, gripRadius: 0.09, headRadius: 0.22, studs: 14, studRadius: 0.06, studLength: 0.16,
  color: 0x3a2a26, studColor: 0x9a9aa0, glow: 0.35,
});

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * The boss's club. Not parented to a bone (the bones' own axes are arbitrary and the rig is scaled): the pose places
 * it in the fist along the forearm each frame. It hangs down -y from the grip at its origin.
 */
export class Club {
  #root = new THREE.Group();

  /** @param {THREE.Object3D} body the figure's body frame, which it is added to */
  constructor(body) {
    const shaft = new THREE.CylinderGeometry(CLUB.gripRadius, CLUB.headRadius, CLUB.length, 8)
      .translate(0, -CLUB.length / 2, 0);
    this.#root.add(new THREE.Mesh(shaft, lit(CLUB.color)));
    const stud = new THREE.ConeGeometry(CLUB.studRadius, CLUB.studLength, 4);
    const studMaterial = lit(CLUB.studColor);
    for (let i = 0; i < CLUB.studs; i++) {
      const along = 0.45 + 0.5 * (i / CLUB.studs);
      const angle = i * 2.4;
      const radius = THREE.MathUtils.lerp(CLUB.gripRadius, CLUB.headRadius, along);
      const mesh = new THREE.Mesh(stud, studMaterial);
      mesh.position.set(Math.cos(angle) * radius, -CLUB.length * along, Math.sin(angle) * radius);
      mesh.rotation.set(0, -angle, -Math.PI / 2);
      this.#root.add(mesh);
    }
    body.add(this.#root);
  }

  /** @param {THREE.Vector3} fistAt body-frame point of the hand  @param {THREE.Vector3} along unit forearm direction */
  place(fistAt, along) {
    this.#root.position.copy(fistAt);
    this.#root.quaternion.setFromUnitVectors(DOWN, along);
  }
}

function lit(color) {
  return new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: CLUB.glow });
}
