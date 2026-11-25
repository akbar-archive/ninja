import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { BladeGlow } from './BladeGlow.js';
import { FigureShade } from './FigureShade.js';
import { GaitMixer } from './GaitMixer.js';
import { greyscaleTexture } from './greyscaleTexture.js';
import { SlashTrail } from './SlashTrail.js';

// Same height as the procedural figures, so collision, camera and reach stay tuned.
const TARGET_HEIGHT = 2.1;
// Ground speeds (after scaling) at which the model's walk and run clips play at their natural rate.
const GAIT = Object.freeze({ walkSpeed: 1.8, runSpeed: 5 });
const BONES = Object.freeze({ spine: 'Spine01', arm: 'RightArm', forearm: 'RightForeArm', hand: 'RightHand' });
// The source artwork is dark cloth; a strong self-glow keeps the ronin the brightest thing on screen, as in the demo.
const GLOW = 0.9;
const COLOR = 0xffffff;
const FLASH_SECONDS = 0.12;
const FLASH_GLOW = 2.5;
const BREATH = Object.freeze({ perSecond: 1.6, pitch: 0.025 });
const MOTION = Object.freeze({ leanPerSpeed: 0.035, rollPerTurnRate: 0.025, maxRoll: 0.12 });
const LEAN_SPRING = Object.freeze({ stiffness: 45, damping: 7 });
const SWORD = Object.freeze({
  // The grip sits in the fist, a little past the wrist joint.
  palmOffset: 0.07,
  // At rest the blade follows the forearm, tipped forward so it hangs low in front (as in the demo).
  idleForwardTilt: 0.8,
});
const SLASH = Object.freeze({
  armPitch: -Math.PI / 2 + 0.2,
  yawFrom: -1.9,
  yawTo: 1.7,
  spineTwist: 0.5,
});
// The iai stance: sunk low and leaning in, the torso coiled and the sword arm drawn back to the right hip.
const STANCE = Object.freeze({ drop: 0.2, lean: 0.3, spineTwist: -0.45, armYaw: -1.3 });

const DOWN = new THREE.Vector3(0, -1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * The hero as a rigged, animated mesh (assets/ninja.glb): walk and run clips blended by speed,
 * a breathing stance at rest, and the slash posed on top by turning the spine and sword arm.
 * Same interface as HumanoidModel. Faces +z at rotation 0; the sword is in the right hand (-x side).
 * Uses the loaded scene directly, so build one model per load.
 */
export class GltfSamuraiModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #gait;
  #bones;
  // The animated pose of each bone we turn by hand, kept so the hand-made turns never pile up (see #animatePose).
  #animatedPose = new Map();
  #material;
  #sword;
  #trail;
  #whirlTrail;
  #shade;
  #bladeGlow;
  #flashLeft = 0;
  #clock = 0;
  #sensor = new MotionSensor();
  #lean = new Spring(LEAN_SPRING);
  // Scratch objects, reused every frame.
  #turn = new THREE.Quaternion();
  #innerTurn = new THREE.Quaternion();
  #parentRotation = new THREE.Quaternion();
  #bodyRotation = new THREE.Quaternion();
  #handAt = new THREE.Vector3();
  #elbowAt = new THREE.Vector3();
  #bladeDirection = new THREE.Vector3();

  /**
   * @param {{scene: THREE.Object3D, animations: THREE.AnimationClip[]}} asset a loaded glTF
   * @param {object} geometry HumanoidModel.createGeometry() (the sword and trail are shared)
   * @param {object} materials HumanoidModel.createMaterials() of the samurai palette
   * @param {THREE.Object3D | null} [katana] a sword with its grip at the origin and blade down -y (katana.js),
   *   or null for the built-in boxes
   */
  constructor(asset, geometry, materials, katana = null) {
    this.#root.rotation.order = 'YXZ';
    this.#body.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    const rig = asset.scene;
    this.#material = this.#dress(rig);
    this.#fitHeight(rig);
    this.#body.add(rig);
    this.#bones = findBones(rig);
    for (const bone of [this.#bones.spine, this.#bones.arm]) this.#animatedPose.set(bone, bone.quaternion.clone());
    this.#gait = new GaitMixer(rig, asset.animations, GAIT);
    this.#sword = katana ?? this.#buildSword(geometry, materials);
    this.#body.add(this.#sword);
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

  /** @param {'none'|'slash'|'stance'|'whirl'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#clock += dt;
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    // The flash brightens the glow colour; the intensity belongs to FigureShade (dim behind walls).
    this.#material.emissive.setScalar(this.#flashLeft > 0 ? FLASH_GLOW / GLOW : 1);

    const motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    this.#animatePose(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#body.position.y = 0;
    this.#trail.show(action === 'slash' ? progress : null, dt);
    this.#whirlTrail.show(action === 'whirl' ? progress : null, dt);
    this.#bladeGlow.update(dt);

    this.#breathe(moveSpeed);
    if (action === 'slash') this.#poseSlash(progress);
    if (action === 'fall') this.#poseFall(progress);
    else this.#sway(dt, motion);
    if (action === 'stance') this.#poseStance(progress);
    if (action === 'whirl') this.#poseWhirl(progress);
    this.#holdSword(action === 'slash' || action === 'whirl');
  }

  #poseStance(progress) {
    const eased = easeOutCubic(progress);
    this.#body.position.y = -STANCE.drop * eased;
    this.#body.rotation.x += STANCE.lean * eased;
    this.#turnBone(this.#bones.spine, Y_AXIS, STANCE.spineTwist * eased);
    this.#turnBone(this.#bones.arm, Y_AXIS, STANCE.armYaw * eased);
  }

  /** One full turn with the arm held straight out, so the blade sweeps the whole circle. */
  #poseWhirl(progress) {
    this.#body.rotation.y = Math.PI * 2 * easeOutCubic(progress);
    this.#turnBone(this.#bones.arm, Y_AXIS, 0, X_AXIS, SLASH.armPitch);
  }

  /**
   * Plays the gait, then remembers the animated pose of the hand-turned bones. three.js writes a bone only when
   * its animated value changes, so at rest (a constant pose) last frame's turns would stay and pile up;
   * restoring the remembered pose first keeps every turn relative to the animation.
   */
  #animatePose(dt, speed) {
    for (const [bone, pose] of this.#animatedPose) bone.quaternion.copy(pose);
    this.#gait.update(dt, speed);
    for (const [bone, pose] of this.#animatedPose) pose.copy(bone.quaternion);
  }

  /** A slow rise and fall of the chest, fading out once the figure moves. */
  #breathe(moveSpeed) {
    if (moveSpeed > 0) return;
    const pitch = Math.sin(this.#clock * BREATH.perSecond * Math.PI * 2) * BREATH.pitch;
    this.#turnBone(this.#bones.spine, X_AXIS, pitch);
  }

  #poseSlash(progress) {
    const eased = easeOutCubic(progress);
    this.#turnBone(this.#bones.spine, Y_AXIS, THREE.MathUtils.lerp(-SLASH.spineTwist, SLASH.spineTwist, eased));
    // Raise the arm forward, then sweep it across the body: yaw applied after pitch, both in body space.
    this.#turnBone(this.#bones.arm, Y_AXIS, THREE.MathUtils.lerp(SLASH.yawFrom, SLASH.yawTo, eased), X_AXIS, SLASH.armPitch);
  }

  #poseFall(progress) {
    this.#body.rotation.x = -Math.min(1, progress * 1.6) * (Math.PI / 2);
    this.#body.position.y = -Math.max(0, progress - 0.6) * 1.5;
  }

  /** Leans into the stride, rocks back on stopping and banks into turns. */
  #sway(dt, { forward, turnRate }) {
    this.#body.rotation.x = this.#lean.update(dt, forward * MOTION.leanPerSpeed);
    this.#body.rotation.z = THREE.MathUtils.clamp(turnRate * MOTION.rollPerTurnRate, -MOTION.maxRoll, MOTION.maxRoll);
  }

  /**
   * Rotates a bone about axes of the figure's own frame (not the bone's arbitrary local axes),
   * on top of whatever the animation posed. With two axis/angle pairs the second applies first.
   */
  #turnBone(bone, axis, angle, innerAxis = null, innerAngle = 0) {
    const turn = this.#turn.setFromAxisAngle(axis, angle);
    if (innerAxis) turn.multiply(this.#innerTurn.setFromAxisAngle(innerAxis, innerAngle));
    // Express the body-frame turn in the bone's parent frame: local' = P⁻¹ · R · P · local.
    bone.parent.updateWorldMatrix(true, false);
    const parent = bone.parent.getWorldQuaternion(this.#parentRotation)
      .premultiply(this.#body.getWorldQuaternion(this.#bodyRotation).invert());
    bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert());
  }

  /** The katana follows the fist; the blade extends along the forearm, as if it were part of the arm. */
  #holdSword(slashing) {
    const { hand, forearm } = this.#bones;
    hand.updateWorldMatrix(true, false);
    this.#body.worldToLocal(hand.getWorldPosition(this.#handAt));
    this.#body.worldToLocal(forearm.getWorldPosition(this.#elbowAt));
    const direction = this.#bladeDirection.subVectors(this.#handAt, this.#elbowAt).normalize();
    if (!slashing) direction.z += SWORD.idleForwardTilt;
    direction.normalize();
    this.#sword.position.copy(this.#handAt).addScaledVector(direction, SWORD.palmOffset);
    this.#sword.quaternion.setFromUnitVectors(DOWN, direction);
  }

  /** Swaps the source material for a lit, colourless one that can glow and flash like the other figures. */
  #dress(rig) {
    let material = null;
    rig.traverse((object) => {
      if (!object.isMesh) return;
      const source = object.material;
      material ??= new THREE.MeshLambertMaterial({
        color: COLOR,
        map: source.map && greyscaleTexture(source.map),
        normalMap: source.normalMap,
        emissive: 0xffffff,
        emissiveIntensity: GLOW,
        side: THREE.DoubleSide,
      });
      material.emissiveMap = material.map;
      object.material = material;
      object.castShadow = true;
      // Skinned bounds follow the bind pose, not the animation; never cull the player.
      object.frustumCulled = false;
    });
    if (!material) throw new Error('Samurai model contains no mesh');
    return material;
  }

  #fitHeight(rig) {
    const height = new THREE.Box3().setFromObject(rig).getSize(new THREE.Vector3()).y;
    rig.scale.multiplyScalar(TARGET_HEIGHT / height);
  }

  #buildSword(geometry, materials) {
    const sword = new THREE.Group();
    for (const [part, material, y] of [
      [geometry.grip, materials.trim, 0], [geometry.guard, materials.trim, -0.14], [geometry.blade, materials.blade, -0.67],
    ]) {
      const mesh = new THREE.Mesh(part, material);
      mesh.position.y = y;
      mesh.castShadow = true;
      sword.add(mesh);
    }
    return sword;
  }
}

function findBones(rig) {
  const bones = {};
  for (const [role, name] of Object.entries(BONES)) {
    bones[role] = rig.getObjectByName(name);
    if (!bones[role]?.isBone) throw new Error(`Samurai model has no '${name}' bone`);
  }
  return bones;
}
