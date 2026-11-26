import * as THREE from 'three';
import { BonePoser, findBones } from './BonePoser.js';
import { Bow } from './Bow.js';
import { OniGear } from './OniGear.js';

// How each kind of creature poses its attacks on top of the walk and run. Each pose finds the bones it turns, owns
// the BonePoser for them (GltfCreatureModel calls its before/after around the mixer) and any gear it holds.
// Turns are about the body's own axes; pitching about x mirrors itself, so both arms share it.

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const lerp = THREE.MathUtils.lerp;

/** Goblin and troll: the arm (both arms, two-handed) rises overhead with the torso drawn back, then chops down. */
class ChopPose {
  static #ATTACK = Object.freeze({ raisedArmPitch: -2.7, chopArmPitch: -0.5, windupLean: -0.18, strikeLean: 0.3 });
  #bones;
  #arms;
  poser;

  constructor({ rig, body, name, twoHanded }) {
    const names = twoHanded ? { spine: 'Spine01', arm: 'RightArm', otherArm: 'LeftArm' } : { spine: 'Spine01', arm: 'RightArm' };
    this.#bones = findBones(rig, names, name);
    this.#arms = twoHanded ? [this.#bones.arm, this.#bones.otherArm] : [this.#bones.arm];
    this.poser = new BonePoser(body, Object.values(this.#bones));
  }

  /** @param {'none'|'windup'|'strike'} action */
  pose(action, progress) {
    const attack = ChopPose.#ATTACK;
    const eased = easeOutCubic(progress);
    if (action === 'windup') this.#set(attack.raisedArmPitch * eased, attack.windupLean * eased);
    else if (action === 'strike') {
      this.#set(lerp(attack.raisedArmPitch, attack.chopArmPitch, eased), lerp(attack.windupLean, attack.strikeLean, eased));
    }
  }

  #set(armPitch, lean) {
    for (const arm of this.#arms) this.poser.turn(arm, X_AXIS, armPitch);
    this.poser.turn(this.#bones.spine, X_AXIS, lean);
  }
}

/**
 * The archer: the bow arm (left) rises straight at the target, the string arm (right) comes up beside it and the torso
 * turns side-on while the string draws; the loose holds the pose as the string snaps back. The bow is upright in
 * the left hand.
 */
class ArcherPose {
  static #DRAW = Object.freeze({ bowArmPitch: -1.5, stringArmPitch: -1.3, spineTurn: 0.35 });
  #bones;
  #body;
  #bow = new Bow();
  #handAt = new THREE.Vector3();
  poser;

  constructor({ rig, body, name }) {
    this.#bones = findBones(rig, { spine: 'Spine01', arm: 'RightArm', otherArm: 'LeftArm', bowHand: 'LeftHand' }, name);
    this.#body = body;
    this.poser = new BonePoser(body, Object.values(this.#bones));
    body.add(this.#bow.root);
  }

  /** @param {'none'|'windup'|'strike'} action */
  pose(action, progress) {
    const draw = ArcherPose.#DRAW;
    const aiming = action === 'windup' ? easeOutCubic(progress) : action === 'strike' ? 1 : 0;
    if (aiming > 0) {
      this.poser.turn(this.#bones.otherArm, X_AXIS, draw.bowArmPitch * aiming);
      this.poser.turn(this.#bones.arm, X_AXIS, draw.stringArmPitch * aiming);
      this.poser.turn(this.#bones.spine, Y_AXIS, draw.spineTurn * aiming);
    }
    this.#bow.root.position.copy(bodyPointOf(this.#bones.bowHand, this.#body, this.#handAt));
    this.#bow.setDraw(action === 'windup' ? aiming : 0);
  }
}

/**
 * The boss, one readable pose per attack so the player learns them: the swipe draws the club back to the side and
 * sweeps it across; the smash lifts it overhead with both arms and drives it down; the charge crouches and leans in;
 * the summon throws both arms up in a roar; after a charge it slumps, dazed. Horns on the head, the club in the fist.
 */
class BossPose {
  static #POSE = Object.freeze({
    swipeArmPitch: -1.6, swipeFrom: 1.3, swipeTo: -1.3, swipeSpineTurn: 0.5,
    raisedArmPitch: -2.8, smashArmPitch: -0.3, windupLean: -0.25, smashLean: 0.5,
    chargeLean: 0.45, chargeArmPitch: 0.7,
    roarArmPitch: -2.5, roarLean: -0.35,
    dazedLean: 0.4,
  });
  #bones;
  #body;
  #gear;
  #headAt = new THREE.Vector3();
  #fistAt = new THREE.Vector3();
  #elbowAt = new THREE.Vector3();
  #along = new THREE.Vector3();
  poser;

  constructor({ rig, body, name }) {
    this.#bones = findBones(rig, {
      spine: 'Spine01', arm: 'RightArm', otherArm: 'LeftArm', forearm: 'RightForeArm', hand: 'RightHand', head: 'Head',
    }, name);
    this.#body = body;
    this.#gear = new OniGear(body);
    this.poser = new BonePoser(body, [this.#bones.spine, this.#bones.arm, this.#bones.otherArm]);
  }

  /** @param {string} action one of Boss ACTIONS ('swipeWindup', 'swipe', ... 'dazed', 'none') */
  pose(action, progress) {
    const p = BossPose.#POSE;
    const eased = easeOutCubic(progress);
    switch (action) {
      case 'swipeWindup': this.#swing(p.swipeArmPitch * eased, p.swipeFrom * eased, p.swipeSpineTurn * eased); break;
      case 'swipe': this.#swing(p.swipeArmPitch, lerp(p.swipeFrom, p.swipeTo, eased), lerp(p.swipeSpineTurn, -p.swipeSpineTurn, eased)); break;
      case 'smashWindup': this.#bothArms(p.raisedArmPitch * eased, p.windupLean * eased); break;
      case 'smash': this.#bothArms(lerp(p.raisedArmPitch, p.smashArmPitch, eased), lerp(p.windupLean, p.smashLean, eased)); break;
      case 'chargeWindup': this.#bothArms(p.chargeArmPitch * eased, p.chargeLean * eased); break;
      case 'charge': this.#bothArms(p.chargeArmPitch, p.chargeLean); break;
      case 'summonWindup': this.#bothArms(p.roarArmPitch * eased, p.roarLean * eased); break;
      case 'summon': this.#bothArms(p.roarArmPitch, p.roarLean); break;
      case 'dazed': this.poser.turn(this.#bones.spine, X_AXIS, p.dazedLean * (1 - progress)); break;
      default: break;
    }
    this.#placeGear();
  }

  #swing(armPitch, armYaw, spineTurn) {
    this.poser.turn(this.#bones.arm, Y_AXIS, armYaw, X_AXIS, armPitch);
    this.poser.turn(this.#bones.spine, Y_AXIS, spineTurn);
  }

  #bothArms(armPitch, lean) {
    this.poser.turn(this.#bones.arm, X_AXIS, armPitch);
    this.poser.turn(this.#bones.otherArm, X_AXIS, armPitch);
    this.poser.turn(this.#bones.spine, X_AXIS, lean);
  }

  #placeGear() {
    this.#gear.placeHorns(bodyPointOf(this.#bones.head, this.#body, this.#headAt));
    const fist = bodyPointOf(this.#bones.hand, this.#body, this.#fistAt);
    const elbow = bodyPointOf(this.#bones.forearm, this.#body, this.#elbowAt);
    this.#gear.placeClub(fist, this.#along.subVectors(fist, elbow).normalize());
  }
}

const POSES = Object.freeze({ chop: ChopPose, archer: ArcherPose, boss: BossPose });

/**
 * @param {'chop'|'archer'|'boss'} kind
 * @param {{rig: THREE.Object3D, body: THREE.Object3D, name: string, twoHanded?: boolean}} figure
 */
export function createPose(kind, figure) {
  const Pose = POSES[kind];
  if (!Pose) throw new Error(`Unknown creature pose: ${kind}`);
  return new Pose(figure);
}

/** Where a bone is, in the body's frame (after this frame's turns). */
function bodyPointOf(bone, body, out) {
  bone.updateWorldMatrix(true, false);
  return body.worldToLocal(bone.getWorldPosition(out));
}
