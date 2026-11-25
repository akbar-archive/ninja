import * as THREE from 'three';

const STRIDE_PER_UNIT = 2;
const LEG_SWING = 0.6;
const STEP_BOB = 0.05;
const FLASH_SECONDS = 0.12;
const TRAIL_OPACITY = 0.85;
const SHOULDER = Object.freeze({ x: 0.33, y: 1.55 });
const POSE = Object.freeze({
  idleArmPitch: -0.35,
  idleSwordTilt: 1.0,
  raisedArmPitch: -2.9,
  chopArmPitch: -0.9,
  slashArmPitch: -Math.PI / 2 + 0.2,
  slashYawFrom: -1.9,
  slashYawTo: 1.7,
});

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * A straw-hat swordsman built from primitives; the samurai and the red soldiers differ only by palette.
 * Faces +z at rotation 0. The sword is held in the right hand (the -x side).
 */
export class HumanoidModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #legs = [];
  #swordArm;
  #freeArm;
  #sword;
  #trail;
  #flashMaterial;
  #walkPhase = 0;
  #flashLeft = 0;

  /** Geometry shared by every humanoid; build once and pass to each model. */
  static createGeometry() {
    return {
      leg: new THREE.BoxGeometry(0.16, 0.75, 0.18),
      skirt: new THREE.CylinderGeometry(0.3, 0.5, 0.95, 12),
      sash: new THREE.CylinderGeometry(0.31, 0.31, 0.09, 12),
      torso: new THREE.CylinderGeometry(0.26, 0.3, 0.55, 12),
      head: new THREE.SphereGeometry(0.16, 12, 10),
      hat: new THREE.ConeGeometry(0.6, 0.3, 24),
      arm: new THREE.BoxGeometry(0.2, 0.58, 0.2),
      grip: new THREE.BoxGeometry(0.05, 0.26, 0.05),
      guard: new THREE.BoxGeometry(0.14, 0.03, 0.14),
      blade: new THREE.BoxGeometry(0.04, 1.15, 0.015),
      trail: new THREE.RingGeometry(0.8, 2.3, 24, 1, Math.PI + 0.35, Math.PI - 0.7).rotateX(-Math.PI / 2),
    };
  }

  /** Materials shared by every humanoid of one palette. */
  static createMaterials({ robe, trim, hat, blade }) {
    return {
      robe: new THREE.MeshLambertMaterial({ color: robe }),
      trim: new THREE.MeshLambertMaterial({ color: trim }),
      hat: new THREE.MeshLambertMaterial({ color: hat }),
      blade: new THREE.MeshLambertMaterial({ color: blade, emissive: blade, emissiveIntensity: 0.35 }),
      trail: new THREE.MeshBasicMaterial({ color: blade, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    };
  }

  constructor(geometry, materials) {
    // The robe gets a per-model copy so a hit flash lights up only this figure.
    this.#flashMaterial = materials.robe.clone();
    const robe = this.#flashMaterial;
    this.#root.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    for (const side of [-1, 1]) {
      const hip = this.#pivot(this.#body, side * 0.13, 0.75, 0);
      this.#mesh(hip, geometry.leg, materials.trim, 0, -0.375, 0);
      this.#legs.push(hip);
    }
    this.#mesh(this.#body, geometry.skirt, robe, 0, 0.6, 0);
    this.#mesh(this.#body, geometry.sash, materials.trim, 0, 1.06, 0);
    this.#mesh(this.#body, geometry.torso, robe, 0, 1.35, 0);
    this.#mesh(this.#body, geometry.head, materials.trim, 0, 1.75, 0);
    this.#mesh(this.#body, geometry.hat, materials.hat, 0, 1.95, 0);

    this.#swordArm = this.#arm(-SHOULDER.x, geometry.arm, robe);
    this.#freeArm = this.#arm(SHOULDER.x, geometry.arm, robe);
    this.#sword = this.#pivot(this.#swordArm, 0, -0.55, 0);
    this.#mesh(this.#sword, geometry.grip, materials.trim, 0, 0, 0);
    this.#mesh(this.#sword, geometry.guard, materials.trim, 0, -0.14, 0);
    this.#mesh(this.#sword, geometry.blade, materials.blade, 0, -0.72, 0);

    this.#trail = new THREE.Mesh(geometry.trail, materials.trail.clone());
    this.#trail.position.y = 1.2;
    this.#trail.visible = false;
    this.#root.add(this.#trail);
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
    this.#updateFlash(dt);
    const swing = this.#walk(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#trail.visible = false;
    this.#sword.rotation.x = POSE.idleSwordTilt;
    this.#swordArm.rotation.set(POSE.idleArmPitch + swing * 0.3, 0, 0);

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
    this.#freeArm.rotation.x = -swing * 0.6;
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

  #updateFlash(dt) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    this.#flashMaterial.emissive.setScalar(this.#flashLeft > 0 ? 1 : 0);
  }

  #pivot(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  #arm(x, geometry, material) {
    const shoulder = this.#pivot(this.#body, x, SHOULDER.y, 0);
    shoulder.rotation.order = 'YXZ';
    this.#mesh(shoulder, geometry, material, 0, -0.28, 0);
    return shoulder;
  }

  #mesh(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
