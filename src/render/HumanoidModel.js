import * as THREE from 'three';

const STRIDE_PER_UNIT = 2;
const LEG_SWING = 0.45;
const ROBE_SWAY = 0.06;
const STEP_BOB = 0.04;
const FLASH_SECONDS = 0.12;
// A soft self-glow keeps the figures readable against the night, like the bright ronin in the demo.
const ROBE_GLOW = 0.2;
const HAT_GLOW = 0.6;
const TRAIL_OPACITY = 0.85;
const SHOULDER = Object.freeze({ x: 0.3, y: 1.56 });
const HAND_DROP = 0.62;
const POSE = Object.freeze({
  // At rest the katana is held low in front, blade angled down toward the ground (as in the demo).
  idleArmPitch: -0.25,
  idleSwordTilt: 1.15,
  freeArmPitch: -0.1,
  raisedArmPitch: -2.9,
  chopArmPitch: -0.9,
  slashArmPitch: -Math.PI / 2 + 0.2,
  slashYawFrom: -1.9,
  slashYawTo: 1.7,
});

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * A ronin in a long flared robe and a wide flat straw hat, built from primitives.
 * The samurai and the red soldiers share this body and differ only by palette.
 * Faces +z at rotation 0. The sword is held in the right hand (the -x side).
 */
export class HumanoidModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #robe;
  #legs = [];
  #swordArm;
  #freeArm;
  #sword;
  #trail;
  #flashMaterial;
  #restingEmissive;
  #walkPhase = 0;
  #flashLeft = 0;

  /** Geometry shared by every humanoid; build once and pass to each model. */
  static createGeometry() {
    return {
      leg: new THREE.BoxGeometry(0.13, 0.55, 0.15),
      foot: new THREE.BoxGeometry(0.13, 0.08, 0.24),
      robe: new THREE.CylinderGeometry(0.26, 0.46, 1.02, 16),
      obi: new THREE.CylinderGeometry(0.275, 0.275, 0.1, 16),
      torso: new THREE.CylinderGeometry(0.25, 0.27, 0.46, 16),
      shoulders: new THREE.CylinderGeometry(0.2, 0.3, 0.14, 16),
      head: new THREE.SphereGeometry(0.12, 12, 10),
      hatBrim: new THREE.CylinderGeometry(0.5, 0.5, 0.03, 28),
      hatCrown: new THREE.ConeGeometry(0.5, 0.17, 28),
      sleeve: new THREE.CylinderGeometry(0.075, 0.15, 0.6, 10),
      hand: new THREE.SphereGeometry(0.055, 8, 6),
      grip: new THREE.BoxGeometry(0.045, 0.26, 0.045),
      guard: new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10),
      blade: new THREE.BoxGeometry(0.035, 1.05, 0.012),
      trail: new THREE.RingGeometry(0.8, 2.3, 24, 1, Math.PI + 0.35, Math.PI - 0.7).rotateX(-Math.PI / 2),
    };
  }

  /** Materials shared by every humanoid of one palette. */
  static createMaterials({ robe, trim, hat, blade }) {
    return {
      robe: new THREE.MeshLambertMaterial({ color: robe, emissive: robe, emissiveIntensity: ROBE_GLOW }),
      trim: new THREE.MeshLambertMaterial({ color: trim }),
      hat: new THREE.MeshLambertMaterial({ color: hat, emissive: hat, emissiveIntensity: HAT_GLOW }),
      blade: new THREE.MeshLambertMaterial({ color: blade, emissive: blade, emissiveIntensity: 0.35 }),
      trail: new THREE.MeshBasicMaterial({ color: blade, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    };
  }

  constructor(geometry, materials) {
    // The robe gets a per-model copy so a hit flash lights up only this figure.
    this.#flashMaterial = materials.robe.clone();
    this.#restingEmissive = this.#flashMaterial.emissive.clone();
    this.#root.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    this.#buildLegs(geometry, materials.trim);
    this.#buildTorso(geometry, materials);
    this.#swordArm = this.#buildArm(-SHOULDER.x, geometry, materials.trim);
    this.#freeArm = this.#buildArm(SHOULDER.x, geometry, materials.trim);
    this.#sword = this.#buildSword(geometry, materials);
    this.#trail = this.#buildTrail(geometry, materials);
  }

  get root() { return this.#root; }

  setFacing(angle) {
    this.#root.rotation.y = angle;
  }

  setVisible(visible) {
    this.#root.visible = visible;
  }

  flash() {
    this.#flashLeft = FLASH_SECONDS;
  }

  /** @param {'none'|'windup'|'strike'|'slash'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    if (this.#flashLeft > 0) this.#flashMaterial.emissive.setScalar(1 / ROBE_GLOW);
    else this.#flashMaterial.emissive.copy(this.#restingEmissive);

    const swing = this.#walk(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#trail.visible = false;
    this.#sword.rotation.x = POSE.idleSwordTilt;
    this.#swordArm.rotation.set(POSE.idleArmPitch + swing * 0.15, 0, 0);

    if (action === 'slash') this.#poseSlash(progress);
    else if (action === 'windup') this.#poseWindup(progress);
    else if (action === 'strike') this.#poseStrike(progress);
    else if (action === 'fall') this.#poseFall(progress);
  }

  #walk(dt, moveSpeed) {
    const moving = moveSpeed > 0;
    if (moving) this.#walkPhase += dt * moveSpeed * STRIDE_PER_UNIT;
    const swing = moving ? Math.sin(this.#walkPhase) * LEG_SWING : 0;
    this.#legs[0].rotation.x = swing;
    this.#legs[1].rotation.x = -swing;
    // The robe hem sways with the stride instead of the legs showing.
    this.#robe.rotation.z = swing * ROBE_SWAY;
    this.#freeArm.rotation.x = POSE.freeArmPitch - swing * 0.4;
    this.#body.position.y = moving ? Math.abs(Math.sin(this.#walkPhase)) * STEP_BOB : 0;
    return swing;
  }

  #poseSlash(progress) {
    const eased = easeOutCubic(progress);
    this.#swordArm.rotation.set(POSE.slashArmPitch, THREE.MathUtils.lerp(POSE.slashYawFrom, POSE.slashYawTo, eased), 0);
    this.#sword.rotation.x = 0.1;
    this.#body.rotation.y = THREE.MathUtils.lerp(-0.5, 0.5, eased);
    this.#trail.visible = true;
    this.#trail.material.opacity = Math.sin(progress * Math.PI) * TRAIL_OPACITY;
  }

  #poseWindup(progress) {
    const eased = easeOutCubic(progress);
    this.#swordArm.rotation.set(THREE.MathUtils.lerp(POSE.idleArmPitch, POSE.raisedArmPitch, eased), 0, 0);
    this.#sword.rotation.x = 0.3;
    this.#body.rotation.x = -0.12 * eased;
  }

  #poseStrike(progress) {
    const eased = easeOutCubic(progress);
    this.#swordArm.rotation.set(THREE.MathUtils.lerp(POSE.raisedArmPitch, POSE.chopArmPitch, eased), 0, 0);
    this.#sword.rotation.x = 0;
    this.#body.rotation.x = 0.15 * eased;
  }

  #poseFall(progress) {
    this.#body.rotation.x = -Math.min(1, progress * 1.6) * (Math.PI / 2);
    this.#body.position.y = -Math.max(0, progress - 0.6) * 1.5;
  }

  #buildLegs(geometry, material) {
    for (const side of [-1, 1]) {
      const hip = this.#pivot(this.#body, side * 0.12, 0.62, 0);
      this.#mesh(hip, geometry.leg, material, 0, -0.27, 0);
      this.#mesh(hip, geometry.foot, material, 0, -0.56, 0.05);
      this.#legs.push(hip);
    }
  }

  #buildTorso(geometry, materials) {
    const robe = this.#flashMaterial;
    // Pivot at the waist so the hem swings while walking.
    const waist = this.#pivot(this.#body, 0, 1.13, 0);
    this.#mesh(waist, geometry.robe, robe, 0, -0.51, 0);
    this.#robe = waist;
    this.#mesh(this.#body, geometry.obi, materials.trim, 0, 1.13, 0);
    this.#mesh(this.#body, geometry.torso, robe, 0, 1.4, 0);
    this.#mesh(this.#body, geometry.shoulders, robe, 0, 1.6, 0);
    this.#mesh(this.#body, geometry.head, materials.trim, 0, 1.78, 0.02);
    this.#mesh(this.#body, geometry.hatBrim, materials.hat, 0, 1.9, 0);
    this.#mesh(this.#body, geometry.hatCrown, materials.hat, 0, 2.0, 0);
  }

  #buildArm(x, geometry, handMaterial) {
    const shoulder = this.#pivot(this.#body, x, SHOULDER.y, 0);
    shoulder.rotation.order = 'YXZ';
    this.#mesh(shoulder, geometry.sleeve, this.#flashMaterial, 0, -0.3, 0);
    this.#mesh(shoulder, geometry.hand, handMaterial, 0, -HAND_DROP, 0);
    return shoulder;
  }

  #buildSword(geometry, materials) {
    const hand = this.#pivot(this.#swordArm, 0, -HAND_DROP, 0);
    this.#mesh(hand, geometry.grip, materials.trim, 0, 0, 0);
    this.#mesh(hand, geometry.guard, materials.trim, 0, -0.14, 0);
    this.#mesh(hand, geometry.blade, materials.blade, 0, -0.67, 0);
    return hand;
  }

  #buildTrail(geometry, materials) {
    const trail = new THREE.Mesh(geometry.trail, materials.trail.clone());
    trail.position.y = 1.2;
    trail.visible = false;
    this.#root.add(trail);
    return trail;
  }

  #pivot(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  #mesh(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
