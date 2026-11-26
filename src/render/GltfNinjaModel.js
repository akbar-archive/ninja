import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { BladeGlow } from './BladeGlow.js';
import { BonePoser, findBones } from './BonePoser.js';
import { drawCutFinishPose } from '../rules/drawCutFinish.js';
import { FigureShade, HIDDEN_LEVEL } from './FigureShade.js';
import { GaitMixer } from './GaitMixer.js';
import { greyscaleTexture } from './greyscaleTexture.js';
import { SlashTrail } from './SlashTrail.js';

// Same height as the procedural figures, so collision, camera and reach stay tuned.
// Twin Fang's echo slash glows red, so it reads apart from the white blade trail.
const ECHO_TRAIL_COLOR = 0xff2a1a;
const TARGET_HEIGHT = 2.1;
// Ground speeds (after scaling) at which the model's walk and run clips play at their natural rate.
const GAIT = Object.freeze({ walkSpeed: 1.8, runSpeed: 5 });
const BONES = Object.freeze({
  spine: 'Spine01', arm: 'RightArm', forearm: 'RightForeArm', hand: 'RightHand', otherArm: 'LeftArm',
});
// The source artwork is dark cloth; a strong self-glow keeps the ninja the brightest thing on screen, as in the demo.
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
// The iai stance (iai-goshi): sunk deep and leaning in, torso coiled away, the sword arm drawn back low to the
// hip and the off hand across the body on the scabbard. Once armed he trembles faintly, like a held breath.
const STANCE = Object.freeze({
  drop: 0.34, lean: 0.42, spineTwist: -0.7, armYaw: -1.7, armPitch: 0.35, otherArmYaw: 1.1, otherArmPitch: -0.5,
  tremble: 0.012, tremblePerSecond: 34,
});
// The finish (zanshin): low, torso turned through, the blade held out level at the end of its sweep.
const FINISH = Object.freeze({ drop: 0.38, lean: 0.2, spineTwist: 0.65, armPitch: -Math.PI / 2 + 0.05, otherArmYaw: -0.9 });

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
export class GltfNinjaModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #gait;
  #bones;
  #poser;
  #material;
  #sword;
  #trail;
  #echoTrail;
  #shade;
  #bladeGlow;
  #flashLeft = 0;
  #clock = 0;
  #sensor = new MotionSensor();
  #lean = new Spring(LEAN_SPRING);
  // Scratch objects, reused every frame.
  #handAt = new THREE.Vector3();
  #elbowAt = new THREE.Vector3();
  #bladeDirection = new THREE.Vector3();

  /**
   * @param {{scene: THREE.Object3D, animations: THREE.AnimationClip[]}} asset a loaded glTF
   * @param {object} geometry HumanoidModel.createGeometry() (the sword and trail are shared)
   * @param {object} materials HumanoidModel.createMaterials() of the ninja palette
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
    this.#bones = findBones(rig, BONES, 'Ninja');
    this.#poser = new BonePoser(this.#body, [this.#bones.spine, this.#bones.arm, this.#bones.otherArm]);
    this.#gait = new GaitMixer(rig, asset.animations, GAIT);
    this.#sword = katana ?? this.#buildSword(geometry, materials);
    this.#body.add(this.#sword);
    this.#trail = new SlashTrail(this.#root, geometry.trail, materials.trailColor);
    // Twin Fang's echo: the same arc in red, at the echo's reach.
    this.#echoTrail = new SlashTrail(this.#root, geometry.trail, ECHO_TRAIL_COLOR);
    this.#shade = new FigureShade(this.#root, HIDDEN_LEVEL.player);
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

  /** @param {number} amount 0..1 how far behind scenery (FigureShade) */
  setShade(amount) {
    this.#shade.setHidden(amount);
  }

  /** The slash trail matches the slash's reach. */
  setReach(reach) {
    this.#trail.setReach(reach);
  }

  setEchoReach(reach) {
    this.#echoTrail.setReach(reach);
  }

  /** @param {number|null} progress 0..1 through the echo's swing, or null when there is none */
  showEcho(progress, dt) {
    this.#echoTrail.show(progress, dt);
  }

  setBladeReady(ready) {
    this.#bladeGlow.setReady(ready);
  }

  /** @param {'none'|'slash'|'stance'|'finish'|'fall'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#clock += dt;
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    // The flash brightens the glow colour; the intensity belongs to FigureShade (dim behind walls).
    this.#material.emissive.setScalar(this.#flashLeft > 0 ? FLASH_GLOW / GLOW : 1);

    const motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    this.#animatePose(dt, action === 'fall' ? 0 : moveSpeed);
    this.#body.rotation.set(0, 0, 0);
    this.#body.position.y = 0;
    this.#trail.show(this.#trailProgress(action, progress), dt);
    this.#bladeGlow.update(dt);

    this.#breathe(moveSpeed);
    if (action === 'slash') this.#poseSlash(progress);
    if (action === 'fall') this.#poseFall(progress);
    else this.#sway(dt, motion);
    if (action === 'stance') this.#poseStance(progress);
    if (action === 'finish') this.#poseFinish(progress);
    this.#holdSword(action === 'slash' || action === 'finish');
  }

  #poseStance(progress) {
    const eased = easeOutCubic(progress);
    const armed = progress >= 1 ? 1 : 0;
    this.#body.position.y = -STANCE.drop * eased;
    this.#body.rotation.x += STANCE.lean * eased;
    this.#body.rotation.z += Math.sin(this.#clock * STANCE.tremblePerSecond) * STANCE.tremble * armed;
    this.#poser.turn(this.#bones.spine, Y_AXIS, STANCE.spineTwist * eased);
    this.#poser.turn(this.#bones.arm, Y_AXIS, STANCE.armYaw * eased, X_AXIS, STANCE.armPitch * eased);
    this.#poser.turn(this.#bones.otherArm, Y_AXIS, STANCE.otherArmYaw * eased, X_AXIS, STANCE.otherArmPitch * eased);
  }

  /** The blade sweeps through as in a slash (so the trail matches), then he holds it out, low, and rises. */
  #poseFinish(progress) {
    const { sweep, low } = drawCutFinishPose(progress);
    this.#body.position.y = -FINISH.drop * low;
    this.#body.rotation.x += FINISH.lean * low;
    this.#poser.turn(this.#bones.spine, Y_AXIS, THREE.MathUtils.lerp(STANCE.spineTwist, FINISH.spineTwist, sweep) * low);
    const yaw = THREE.MathUtils.lerp(SLASH.yawFrom, SLASH.yawTo, sweep);
    this.#poser.turn(this.#bones.arm, Y_AXIS, yaw * low, X_AXIS, FINISH.armPitch * low);
    this.#poser.turn(this.#bones.otherArm, Y_AXIS, FINISH.otherArmYaw * low);
  }

  /** The slash trail follows a slash, and the sweep at the start of the finish. */
  #trailProgress(action, progress) {
    if (action === 'slash') return progress;
    if (action !== 'finish') return null;
    const { sweep } = drawCutFinishPose(progress);
    return sweep < 1 ? sweep : null;
  }


  #animatePose(dt, speed) {
    this.#poser.beforeAnimation();
    this.#gait.update(dt, speed);
    this.#poser.afterAnimation();
  }

  /** A slow rise and fall of the chest, fading out once the figure moves. */
  #breathe(moveSpeed) {
    if (moveSpeed > 0) return;
    const pitch = Math.sin(this.#clock * BREATH.perSecond * Math.PI * 2) * BREATH.pitch;
    this.#poser.turn(this.#bones.spine, X_AXIS, pitch);
  }

  #poseSlash(progress) {
    const eased = easeOutCubic(progress);
    this.#poser.turn(this.#bones.spine, Y_AXIS, THREE.MathUtils.lerp(-SLASH.spineTwist, SLASH.spineTwist, eased));
    // Raise the arm forward, then sweep it across the body: yaw applied after pitch, both in body space.
    this.#poser.turn(this.#bones.arm, Y_AXIS, THREE.MathUtils.lerp(SLASH.yawFrom, SLASH.yawTo, eased), X_AXIS, SLASH.armPitch);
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
    if (!material) throw new Error('Ninja model contains no mesh');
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
