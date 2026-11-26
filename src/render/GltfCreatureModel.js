import * as THREE from 'three';
import { MotionSensor } from '../rules/MotionSensor.js';
import { Spring } from '../rules/Spring.js';
import { cloneRig } from './cloneRig.js';
import { createPose } from './creaturePoses.js';
import { FigureShade, HIDDEN_LEVEL } from './FigureShade.js';
import { GaitMixer } from './GaitMixer.js';

// The ninja is 2.1 tall; his walk and run clips play at their natural rate at these ground speeds.
// A creature's stride scales with its height, so a troll's slow steps still cover a lot of ground.
const NINJA_HEIGHT = 2.1;
const NINJA_GAIT = Object.freeze({ walkSpeed: 1.8, runSpeed: 5 });
const FLASH_SECONDS = 0.12;
// Emissive colour scale during a hit flash (FigureShade owns the intensity).
const FLASH_LEVEL = 4;
// A wind-up's warning: the glow turns hot red as the blow nears (emissive colour per channel at full warning).
const WARNING = Object.freeze({ r: 4, g: 0.35, b: 0.25 });
const MOTION = Object.freeze({ leanPerSpeed: 0.03, rollPerTurnRate: 0.02, maxRoll: 0.1 });
const LEAN_SPRING = Object.freeze({ stiffness: 40, damping: 7 });

/**
 * An enemy as a rigged, animated mesh (goblin, troll, archer, boss): walk and run blended by speed, leaning and
 * banking, with its attacks posed on top by its kind of pose (creaturePoses.js: an overhead chop, a bow draw, the
 * boss's four). Faces +z at rotation 0. Many can share one loaded asset: each gets its own bones and material.
 */
export class GltfCreatureModel {
  #root = new THREE.Group();
  #body = new THREE.Group();
  #gait;
  #pose;
  #material;
  #shade;
  #flashLeft = 0;
  #warning = 0;
  #sensor = new MotionSensor();
  #lean = new Spring(LEAN_SPRING);

  /**
   * @param {{scene: THREE.Object3D, animations: THREE.AnimationClip[]}} asset a loaded glTF (left untouched)
   * @param {{name: string, height: number, glow: number, pose: 'chop'|'archer'|'boss', twoHanded?: boolean,
   *          tint?: number}} look how tall it stands, how much it glows in the dark, how it attacks (two-handed: a
   *   chop with both arms) and the colour its texture is tinted by
   */
  constructor(asset, { name, height, glow, pose, twoHanded = false, tint = 0xffffff }, gear) {
    this.#root.rotation.order = 'YXZ';
    this.#body.rotation.order = 'YXZ';
    this.#root.add(this.#body);

    const rig = cloneRig(asset.scene);
    this.#material = dress(rig, glow, name, tint);
    // Measured on the loaded original: a fresh copy's skeleton has not been posed yet, so its skinned bounds
    // would collapse to a point and the scale would explode.
    rig.scale.multiplyScalar(height / heightOf(asset.scene));
    this.#body.add(rig);
    this.#pose = createPose(pose, { rig, body: this.#body, name, twoHanded, gear });
    const stride = height / NINJA_HEIGHT;
    this.#gait = new GaitMixer(rig, asset.animations, {
      walkSpeed: NINJA_GAIT.walkSpeed * stride, runSpeed: NINJA_GAIT.runSpeed * stride,
    });
    // Last, so it dims the pose's gear (a bow, a club) too.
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

  /** @param {number} amount 0..1 how close a telegraphed blow is: the glow turns red */
  setWarning(amount) {
    this.#warning = amount;
  }

  /** @param {number} amount 0..1 how far behind scenery (FigureShade) */
  setShade(amount) {
    this.#shade.setHidden(amount);
  }

  /** @param {string} action what its pose shows ('none', or the pose's own actions)  @param {number} progress 0..1 */
  animate(dt, moveSpeed, action, progress) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    this.#glow();

    const motion = this.#sensor.update(dt, this.#root.position, this.#root.rotation.y);
    this.#pose.poser.beforeAnimation();
    this.#gait.update(dt, moveSpeed);
    this.#pose.poser.afterAnimation();
    this.#sway(dt, motion);
    this.#pose.pose(action, progress, dt);
  }

  #glow() {
    const emissive = this.#material.emissive;
    if (this.#flashLeft > 0) emissive.setScalar(FLASH_LEVEL);
    else {
      const w = this.#warning;
      emissive.setRGB(1 + (WARNING.r - 1) * w, 1 + (WARNING.g - 1) * w, 1 + (WARNING.b - 1) * w);
    }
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
