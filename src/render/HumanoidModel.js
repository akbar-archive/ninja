import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { BladeGlow } from './BladeGlow.js';
import { Coat } from './Coat.js';
import { FigureShade, ownMaterials } from './FigureShade.js';
import { SlashTrail } from './SlashTrail.js';

const STRIDE_PER_UNIT = 2;
const LEG_SWING = 0.45;
const STEP_BOB = 0.04;
const FLASH_SECONDS = 0.12;
// A soft self-glow keeps the figures readable against the night, like the bright ronin in the demo.
const ROBE_GLOW = 0.25;
const HAT_GLOW = 0.45;
const RIM_GLOW = 1.0;
const SHOULDER = Object.freeze({ x: 0.3, y: 1.56 });
const HAND_DROP = 0.62;
const WAIST_Y = 1.18;
const COAT = Object.freeze({ radius: 0.27, length: 1.02 });
const ROBE_BANDS = 7;
const MOTION = Object.freeze({
  leanPerSpeed: 0.035,
  rollPerTurnRate: 0.025,
  maxRoll: 0.12,
  hatLag: 0.9,
  sleeveHang: 0.85,
  sleeveDragPerSpeed: 0.05,
});
const SPRINGS = Object.freeze({
  lean: { stiffness: 45, damping: 7 },
  hat: { stiffness: 70, damping: 5 },
  sleeve: { stiffness: 60, damping: 5 },
});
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
  // The iai stance: low, leaning in, sword arm drawn back to the right hip.
  stanceDrop: 0.18,
  stanceLean: 0.3,
  stanceArmPitch: 0.45,
  stanceArmYaw: -1.2,
});

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * A ronin in a long open coat and a wide straw hat, built from primitives.
 * The samurai and the red soldiers share this body and differ only by palette.
 * Coat panels, sleeves, hat and lean are springs driven by how the figure actually moves.
 * Faces +z at rotation 0. The sword is held in the right hand (the -x side).
 */
export class HumanoidModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #coat;
  #hat;
  #legs = [];
  #sleeves = [];
  #swordArm;
  #freeArm;
  #sword;
  #trail;
  #whirlTrail;
  #shade;
  #bladeGlow;
  #flashMaterial;
  #restingEmissive;
  #walkPhase = 0;
  #flashLeft = 0;
  #sensor = new MotionSensor();
  #motion;
  #lean = new Spring(SPRINGS.lean);
  #hatPitch = new Spring(SPRINGS.hat);
  #hatRoll = new Spring(SPRINGS.hat);

  /** Geometry shared by every humanoid; build once and pass to each model. */
  static createGeometry() {
    return {
      leg: new THREE.BoxGeometry(0.13, 0.55, 0.15),
      foot: new THREE.BoxGeometry(0.13, 0.08, 0.24),
      coatPanel: Coat.createGeometry(COAT.radius, COAT.length),
      underRobe: new THREE.CylinderGeometry(0.24, 0.24, 0.6, 12),
      obi: new THREE.CylinderGeometry(0.285, 0.285, 0.1, 16),
      torso: new THREE.CylinderGeometry(0.25, 0.27, 0.46, 16),
      shoulders: new THREE.CylinderGeometry(0.2, 0.3, 0.14, 16),
      head: new THREE.SphereGeometry(0.12, 12, 10),
      hatCrown: new THREE.ConeGeometry(0.56, 0.2, 28, 1, true),
      hatRim: new THREE.TorusGeometry(0.56, 0.025, 6, 32).rotateX(Math.PI / 2),
      sleeve: new THREE.CylinderGeometry(0.075, 0.13, 0.6, 10),
      sleeveFlap: new THREE.BoxGeometry(0.2, 0.42, 0.04).translate(0, -0.21, 0),
      hand: new THREE.SphereGeometry(0.055, 8, 6),
      grip: new THREE.BoxGeometry(0.045, 0.26, 0.045),
      guard: new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10),
      blade: new THREE.BoxGeometry(0.035, 1.05, 0.012),
      trail: SlashTrail.createGeometry(),
      whirl: SlashTrail.createWhirlGeometry(),
    };
  }

  /** Materials shared by every humanoid of one palette. */
  static createMaterials({ robe, trim, hat, blade }) {
    const bands = createBandTexture();
    return {
      robe: new THREE.MeshLambertMaterial({ color: robe, emissive: robe, emissiveIntensity: ROBE_GLOW, map: bands }),
      trim: new THREE.MeshLambertMaterial({ color: trim }),
      hat: new THREE.MeshLambertMaterial({
        color: hat, emissive: hat, emissiveIntensity: HAT_GLOW, map: bands, side: THREE.DoubleSide,
      }),
      rim: new THREE.MeshLambertMaterial({ color: hat, emissive: hat, emissiveIntensity: RIM_GLOW }),
      blade: new THREE.MeshLambertMaterial({ color: blade, emissive: blade, emissiveIntensity: 0.35 }),
      trailColor: blade,
    };
  }

  constructor(geometry, palette) {
    // Every figure gets its own copies, so a hit flash or a dim behind a wall touches only this one.
    const materials = ownMaterials(palette);
    this.#flashMaterial = materials.robe;
    this.#restingEmissive = this.#flashMaterial.emissive.clone();
    this.#root.rotation.order = 'YXZ';
    this.#body.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    this.#buildLegs(geometry, materials.trim);
    this.#buildTorso(geometry, materials);
    this.#hat = this.#buildHat(geometry, materials);
    this.#swordArm = this.#buildArm(-SHOULDER.x, geometry, materials.trim);
    this.#freeArm = this.#buildArm(SHOULDER.x, geometry, materials.trim);
    this.#sword = this.#buildSword(geometry, materials);
    this.#trail = new SlashTrail(this.#root, geometry.trail, materials.trailColor);
    this.#whirlTrail = new SlashTrail(this.#root, geometry.whirl, materials.trailColor);
    this.#shade = new FigureShade(this.#root);
    this.#bladeGlow = new BladeGlow(this.#sword);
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

  setShade(hidden) {
    this.#shade.setHidden(hidden);
  }

  setBladeReady(ready) {
    this.#bladeGlow.setReady(ready);
  }

  /** @param {'none'|'windup'|'strike'|'slash'|'stance'|'whirl'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    if (this.#flashLeft > 0) this.#flashMaterial.emissive.setScalar(1 / ROBE_GLOW);
    else this.#flashMaterial.emissive.copy(this.#restingEmissive);

    this.#motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    const swing = this.#walk(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#trail.show(action === 'slash' ? progress : null, dt);
    this.#whirlTrail.show(action === 'whirl' ? progress : null, dt);
    this.#bladeGlow.update(dt);
    this.#sword.rotation.x = POSE.idleSwordTilt;
    this.#swordArm.rotation.set(POSE.idleArmPitch + swing * 0.15, 0, 0);

    if (action === 'slash') this.#poseSlash(progress);
    else if (action === 'windup') this.#poseWindup(progress);
    else if (action === 'strike') this.#poseStrike(progress);
    else if (action === 'stance') this.#poseStance(progress);
    else if (action === 'whirl') this.#poseWhirl(progress);

    if (action === 'fall') this.#poseFall(progress);
    else this.#sway(dt);
    this.#coat.update(dt, this.#motion, swing / LEG_SWING);
    this.#hangSleeves(dt);
  }

  #walk(dt, moveSpeed) {
    const moving = moveSpeed > 0;
    if (moving) this.#walkPhase += dt * moveSpeed * STRIDE_PER_UNIT;
    const swing = moving ? Math.sin(this.#walkPhase) * LEG_SWING : 0;
    this.#legs[0].rotation.x = swing;
    this.#legs[1].rotation.x = -swing;
    this.#freeArm.rotation.x = POSE.freeArmPitch - swing * 0.4;
    this.#body.position.y = moving ? Math.abs(Math.sin(this.#walkPhase)) * STEP_BOB : 0;
    return swing;
  }

  /** Leans into the stride, rocks back on stopping, banks into turns; the hat follows late. */
  #sway(dt) {
    const { forward, turnRate } = this.#motion;
    const lean = this.#lean.update(dt, forward * MOTION.leanPerSpeed);
    const roll = THREE.MathUtils.clamp(turnRate * MOTION.rollPerTurnRate, -MOTION.maxRoll, MOTION.maxRoll);
    this.#body.rotation.x += lean;
    this.#body.rotation.z = roll;
    this.#hat.rotation.x = this.#hatPitch.update(dt, -lean * MOTION.hatLag);
    this.#hat.rotation.z = this.#hatRoll.update(dt, -roll * MOTION.hatLag);
  }

  /** Wide sleeves hang toward the ground whatever the arm does, swinging behind it. */
  #hangSleeves(dt) {
    const drag = this.#motion.forward * MOTION.sleeveDragPerSpeed;
    for (const { flap, arm, spring } of this.#sleeves) {
      const hangTarget = -(arm.rotation.x + this.#body.rotation.x) * MOTION.sleeveHang - drag;
      flap.rotation.x = spring.update(dt, hangTarget);
    }
  }

  #poseSlash(progress) {
    const eased = easeOutCubic(progress);
    this.#swordArm.rotation.set(POSE.slashArmPitch, THREE.MathUtils.lerp(POSE.slashYawFrom, POSE.slashYawTo, eased), 0);
    this.#sword.rotation.x = 0.1;
    this.#body.rotation.y = THREE.MathUtils.lerp(-0.5, 0.5, eased);
  }

  #poseStance(progress) {
    const eased = easeOutCubic(progress);
    this.#body.position.y -= POSE.stanceDrop * eased;
    this.#body.rotation.x = POSE.stanceLean * eased;
    this.#swordArm.rotation.set(
      THREE.MathUtils.lerp(POSE.idleArmPitch, POSE.stanceArmPitch, eased), POSE.stanceArmYaw * eased, 0);
  }

  /** One full turn with the blade held straight out. */
  #poseWhirl(progress) {
    this.#body.rotation.y = Math.PI * 2 * easeOutCubic(progress);
    this.#swordArm.rotation.set(POSE.slashArmPitch, 0, 0);
    this.#sword.rotation.x = 0.1;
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
    const waist = this.#pivot(this.#body, 0, WAIST_Y, 0);
    this.#coat = new Coat(waist, geometry.coatPanel, robe);
    // A dark under-robe shows through the open front and the gaps between swinging panels.
    this.#mesh(this.#body, geometry.underRobe, materials.trim, 0, WAIST_Y - 0.3, 0);
    this.#mesh(this.#body, geometry.obi, materials.trim, 0, WAIST_Y, 0);
    this.#mesh(this.#body, geometry.torso, robe, 0, 1.42, 0);
    this.#mesh(this.#body, geometry.shoulders, robe, 0, 1.6, 0);
    this.#mesh(this.#body, geometry.head, materials.trim, 0, 1.78, 0.02);
  }

  #buildHat(geometry, materials) {
    const hat = this.#pivot(this.#body, 0, 1.9, 0);
    hat.rotation.order = 'YXZ';
    this.#mesh(hat, geometry.hatCrown, materials.hat, 0, 0.1, 0);
    this.#mesh(hat, geometry.hatRim, materials.rim, 0, 0, 0);
    return hat;
  }

  #buildArm(x, geometry, handMaterial) {
    const shoulder = this.#pivot(this.#body, x, SHOULDER.y, 0);
    shoulder.rotation.order = 'YXZ';
    this.#mesh(shoulder, geometry.sleeve, this.#flashMaterial, 0, -0.3, 0);
    this.#mesh(shoulder, geometry.hand, handMaterial, 0, -HAND_DROP, 0);
    const flap = this.#pivot(shoulder, 0, -0.32, -0.06);
    this.#mesh(flap, geometry.sleeveFlap, this.#flashMaterial, 0, 0, 0);
    this.#sleeves.push({ flap, arm: shoulder, spring: new Spring(SPRINGS.sleeve) });
    return shoulder;
  }

  #buildSword(geometry, materials) {
    const hand = this.#pivot(this.#swordArm, 0, -HAND_DROP, 0);
    this.#mesh(hand, geometry.grip, materials.trim, 0, 0, 0);
    this.#mesh(hand, geometry.guard, materials.trim, 0, -0.14, 0);
    this.#mesh(hand, geometry.blade, materials.blade, 0, -0.67, 0);
    return hand;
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

/** Soft horizontal bands: gives the cloth the stacked fold lines the demo's coat shows in glyphs. */
function createBandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = ROBE_BANDS * 4;
  const context = canvas.getContext('2d');
  for (let y = 0; y < canvas.height; y++) {
    const shade = y % 4 === 3 ? 150 : 255;
    context.fillStyle = `rgb(${shade},${shade},${shade})`;
    context.fillRect(0, y, 1, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
