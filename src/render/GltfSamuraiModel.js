import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { GaitMixer } from './GaitMixer.js';
import { greyscaleTexture } from './greyscaleTexture.js';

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
const TRAIL_OPACITY = 0.85;
const TRAIL_HEIGHT = 1.2;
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

const DOWN = new THREE.Vector3(0, -1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * The ronin as a rigged, animated mesh (assets/samurai.glb): walk and run clips blended by speed,
 * a breathing stance at rest, and the slash posed on top by turning the spine and sword arm.
 * Same interface as HumanoidModel. Faces +z at rotation 0; the sword is in the right hand (-x side).
 * Uses the loaded scene directly, so build one model per load.
 */
export class GltfSamuraiModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #gait;
  #bones;
  #material;
  #sword;
  #trail;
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
   */
  constructor(asset, geometry, materials) {
    this.#root.rotation.order = 'YXZ';
    this.#body.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    const rig = asset.scene;
    this.#material = this.#dress(rig);
    this.#fitHeight(rig);
    this.#body.add(rig);
    this.#bones = findBones(rig);
    this.#gait = new GaitMixer(rig, asset.animations, GAIT);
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

  /** @param {'none'|'slash'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#clock += dt;
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    this.#material.emissiveIntensity = this.#flashLeft > 0 ? FLASH_GLOW : GLOW;

    const motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    this.#gait.update(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#body.position.y = 0;
    this.#trail.visible = false;

    this.#breathe(moveSpeed);
    if (action === 'slash') this.#poseSlash(progress);
    if (action === 'fall') this.#poseFall(progress);
    else this.#sway(dt, motion);
    this.#holdSword(action === 'slash');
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
    this.#trail.visible = true;
    this.#trail.material.opacity = Math.sin(progress * Math.PI) * TRAIL_OPACITY;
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
    this.#body.add(sword);
    return sword;
  }

  #buildTrail(geometry, materials) {
    const trail = new THREE.Mesh(geometry.trail, materials.trail.clone());
    trail.position.y = TRAIL_HEIGHT;
    trail.visible = false;
    this.#root.add(trail);
    return trail;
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
