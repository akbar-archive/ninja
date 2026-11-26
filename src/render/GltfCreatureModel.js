import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { BonePoser, findBones } from './BonePoser.js';
import { Bow } from './Bow.js';
import { cloneRig } from './cloneRig.js';
import { FigureShade, HIDDEN_LEVEL } from './FigureShade.js';
import { GaitMixer } from './GaitMixer.js';

// The ninja is 2.1 tall; his walk and run clips play at their natural rate at these ground speeds.
// A creature's stride scales with its height, so a troll's slow steps still cover a lot of ground.
const NINJA_HEIGHT = 2.1;
const NINJA_GAIT = Object.freeze({ walkSpeed: 1.8, runSpeed: 5 });
const BONES = Object.freeze({ spine: 'Spine01', arm: 'RightArm' });
const TWO_HANDED_BONES = Object.freeze({ ...BONES, otherArm: 'LeftArm' });
const ARCHER_BONES = Object.freeze({ ...TWO_HANDED_BONES, bowHand: 'LeftHand' });
const FLASH_SECONDS = 0.12;
// Emissive colour scale during a hit flash (FigureShade owns the intensity).
const FLASH_LEVEL = 4;
const MOTION = Object.freeze({ leanPerSpeed: 0.03, rollPerTurnRate: 0.02, maxRoll: 0.1 });
const LEAN_SPRING = Object.freeze({ stiffness: 40, damping: 7 });
// The attack: the right arm (both arms, two-handed) rises overhead with the torso drawn back,
// then chops down as the body follows. Pitching about the body's x axis mirrors itself, so both arms share it.
const ATTACK = Object.freeze({ raisedArmPitch: -2.7, chopArmPitch: -0.5, windupLean: -0.18, strikeLean: 0.3 });

// An archer's draw: the bow arm (left) rises straight at the target, the string arm (right) comes up beside it, and
// the torso turns side-on. The loose holds the pose while the string snaps back.
const DRAW = Object.freeze({ bowArmPitch: -1.5, stringArmPitch: -1.3, spineTurn: 0.35 });

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * An enemy as a rigged, animated mesh (goblin, troll): walk and run blended by speed, leaning and banking,
 * and a two-beat overhead attack (wind-up, chop) posed on the arm (or both arms) and spine; an archer instead draws
 * and looses a code-built bow held in its left hand. Faces +z at rotation 0.
 * Many can share one loaded asset: each gets its own copy of the bones and its own material.
 */
export class GltfCreatureModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #gait;
  #bones;
  #arms;
  #poser;
  #material;
  #shade;
  #flashLeft = 0;
  #sensor = new MotionSensor();
  #lean = new Spring(LEAN_SPRING);
  #bow = null;
  #bowAt = new THREE.Vector3();

  /**
   * @param {{scene: THREE.Object3D, animations: THREE.AnimationClip[]}} asset a loaded glTF (left untouched)
   * @param {{name: string, height: number, glow: number, twoHanded?: boolean, tint?: number, bow?: boolean}} look how
   *   tall it stands, how much it glows in the dark, whether it attacks with both arms, the colour its texture is
   *   tinted by, and whether it shoots a bow
   */
  constructor(asset, { name, height, glow, twoHanded = false, tint = 0xffffff, bow = false }) {
    this.#root.rotation.order = 'YXZ';
    this.#body.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    const rig = cloneRig(asset.scene);
    this.#material = dress(rig, glow, name, tint);
    // Measured on the loaded original: a fresh copy's skeleton has not been posed yet, so its skinned bounds
    // would collapse to a point and the scale would explode.
    rig.scale.multiplyScalar(height / heightOf(asset.scene));
    this.#body.add(rig);
    this.#bones = findBones(rig, bow ? ARCHER_BONES : twoHanded ? TWO_HANDED_BONES : BONES, name);
    this.#arms = twoHanded ? [this.#bones.arm, this.#bones.otherArm] : [this.#bones.arm];
    this.#poser = new BonePoser(this.#body, Object.values(this.#bones));
    const stride = height / NINJA_HEIGHT;
    this.#gait = new GaitMixer(rig, asset.animations, {
      walkSpeed: NINJA_GAIT.walkSpeed * stride, runSpeed: NINJA_GAIT.runSpeed * stride,
    });
    if (bow) {
      this.#bow = new Bow();
      this.#body.add(this.#bow.root);
    }
    // Last, so it dims the bow too.
    this.#shade = new FigureShade(this.#root, HIDDEN_LEVEL.enemy);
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

  /** @param {'none'|'windup'|'strike'} action  @param {number} progress 0..1 within the action */
  animate(dt, moveSpeed, action, progress) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    this.#material.emissive.setScalar(this.#flashLeft > 0 ? FLASH_LEVEL : 1);

    const motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    this.#poser.beforeAnimation();
    this.#gait.update(dt, moveSpeed);
    this.#poser.afterAnimation();
    this.#sway(dt, motion);
    if (this.#bow) this.#poseArcher(action, progress);
    else if (action === 'windup') this.#poseWindup(progress);
    else if (action === 'strike') this.#poseStrike(progress);
  }

  /** Draw (wind-up) and loose (strike), then the bow held in the hand, upright and facing forward. */
  #poseArcher(action, progress) {
    const aiming = action === 'windup' ? easeOutCubic(progress) : action === 'strike' ? 1 : 0;
    if (aiming > 0) {
      this.#poser.turn(this.#bones.otherArm, X_AXIS, DRAW.bowArmPitch * aiming);
      this.#poser.turn(this.#bones.arm, X_AXIS, DRAW.stringArmPitch * aiming);
      this.#poser.turn(this.#bones.spine, Y_AXIS, DRAW.spineTurn * aiming);
    }
    const hand = this.#bones.bowHand;
    hand.updateWorldMatrix(true, false);
    this.#bow.root.position.copy(this.#body.worldToLocal(hand.getWorldPosition(this.#bowAt)));
    this.#bow.setDraw(action === 'windup' ? aiming : 0);
  }

  #poseWindup(progress) {
    const eased = easeOutCubic(progress);
    for (const arm of this.#arms) this.#poser.turn(arm, X_AXIS, ATTACK.raisedArmPitch * eased);
    this.#poser.turn(this.#bones.spine, X_AXIS, ATTACK.windupLean * eased);
  }

  #poseStrike(progress) {
    const eased = easeOutCubic(progress);
    const armPitch = THREE.MathUtils.lerp(ATTACK.raisedArmPitch, ATTACK.chopArmPitch, eased);
    for (const arm of this.#arms) this.#poser.turn(arm, X_AXIS, armPitch);
    this.#poser.turn(this.#bones.spine, X_AXIS, THREE.MathUtils.lerp(ATTACK.windupLean, ATTACK.strikeLean, eased));
  }

  /** Leans into the stride, rocks back on stopping and banks into turns. */
  #sway(dt, { forward, turnRate }) {
    this.#body.rotation.x = this.#lean.update(dt, forward * MOTION.leanPerSpeed);
    this.#body.rotation.z = THREE.MathUtils.clamp(turnRate * MOTION.rollPerTurnRate, -MOTION.maxRoll, MOTION.maxRoll);
  }
}

/** One lit material of its own (so a hit flash or a dim behind a wall touches only this figure), keeping the texture. */
function dress(rig, glow, name, tint) {
  let material = null;
  rig.traverse((object) => {
    if (!object.isMesh) return;
    material ??= new THREE.MeshLambertMaterial({
      map: object.material.map,
      color: tint,
      // A faint self-glow of its own colours keeps it readable at night, without outshining the ninja.
      emissive: 0xffffff,
      emissiveMap: object.material.map,
      emissiveIntensity: glow,
      side: THREE.DoubleSide,
    });
    object.material = material;
    object.castShadow = true;
    // Skinned bounds follow the bind pose, not the animation.
    object.frustumCulled = false;
  });
  if (!material) throw new Error(`${name} model contains no mesh`);
  return material;
}

function heightOf(scene) {
  // Skinned bounds follow the bones' world matrices, so bring them up to date first.
  scene.updateMatrixWorld(true);
  const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
  if (!(height > 0)) throw new Error('Creature model has no height to scale from');
  return height;
}
