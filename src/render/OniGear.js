import * as THREE from 'three';

// Built in code until the rigged Azure Oni arrives: two curved bone-white horns and an iron-studded club (kanabo).
const HORN = Object.freeze({ radius: 0.13, length: 0.75, spread: 0.22, tilt: 0.45, rise: 0.2, color: 0xe8dcc0, glow: 0.5 });
const CLUB = Object.freeze({
  length: 2.4, gripRadius: 0.09, headRadius: 0.22, studs: 14, studRadius: 0.06, studLength: 0.16,
  color: 0x3a2a26, studColor: 0x9a9aa0, glow: 0.35,
});

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * The boss's horns and club. Neither is parented to a bone (the bones' own axes are arbitrary and the rig is scaled):
 * the pose places them each frame, the horns on the head and the club in the fist along the forearm.
 */
export class OniGear {
  #horns = new THREE.Group();
  #club = new THREE.Group();

  /** @param {THREE.Object3D} body the figure's body frame, which both are added to */
  constructor(body) {
    const horn = new THREE.ConeGeometry(HORN.radius, HORN.length, 6).translate(0, HORN.length / 2, 0);
    const hornMaterial = lit(HORN.color, HORN.glow);
    for (const side of [-1, 1]) {
      const mesh = new THREE.Mesh(horn, hornMaterial);
      mesh.position.set(side * HORN.spread, 0, 0);
      mesh.rotation.z = -side * HORN.tilt;
      this.#horns.add(mesh);
    }
    this.#club.add(buildClub());
    body.add(this.#horns, this.#club);
  }

  /** @param {THREE.Vector3} headAt body-frame point of the head bone */
  placeHorns(headAt) {
    this.#horns.position.copy(headAt);
    this.#horns.position.y += HORN.rise;
  }

  /** @param {THREE.Vector3} fistAt body-frame point of the hand  @param {THREE.Vector3} along unit forearm direction */
  placeClub(fistAt, along) {
    this.#club.position.copy(fistAt);
    this.#club.quaternion.setFromUnitVectors(DOWN, along);
  }
}

/** The club hangs down -y from the grip at the origin: a tapered shaft with studs round its head. */
function buildClub() {
  const group = new THREE.Group();
  const shaft = new THREE.CylinderGeometry(CLUB.gripRadius, CLUB.headRadius, CLUB.length, 8)
    .translate(0, -CLUB.length / 2, 0);
  group.add(new THREE.Mesh(shaft, lit(CLUB.color, CLUB.glow)));
  const stud = new THREE.ConeGeometry(CLUB.studRadius, CLUB.studLength, 4);
  const studMaterial = lit(CLUB.studColor, CLUB.glow);
  for (let i = 0; i < CLUB.studs; i++) {
    const along = 0.45 + 0.5 * (i / CLUB.studs);
    const angle = i * 2.4;
    const radius = THREE.MathUtils.lerp(CLUB.gripRadius, CLUB.headRadius, along);
    const mesh = new THREE.Mesh(stud, studMaterial);
    mesh.position.set(Math.cos(angle) * radius, -CLUB.length * along, Math.sin(angle) * radius);
    mesh.rotation.set(0, -angle, -Math.PI / 2);
    group.add(mesh);
  }
  return group;
}

function lit(color, glow) {
  return new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
}
