import * as THREE from 'three';

/**
 * Poses chosen bones by hand on top of a playing animation (a twist of the spine, a raised arm).
 * Turns are about axes of the figure's own frame, not the bones' arbitrary local axes.
 *
 * three.js writes a bone only when its animated value changes, so at rest (a constant pose) last frame's turns
 * would stay and pile up. Call `beforeAnimation()` and `afterAnimation()` around the mixer update: they put back
 * the remembered animated pose first and remember the new one after, so every turn stays relative to the animation.
 */
export class BonePoser {
  #frame;
  #animatedPose = new Map();
  #turn = new THREE.Quaternion();
  #innerTurn = new THREE.Quaternion();
  #parentRotation = new THREE.Quaternion();
  #frameRotation = new THREE.Quaternion();

  /** @param {THREE.Object3D} frame the figure's body, whose axes turns are given in  @param {THREE.Bone[]} bones */
  constructor(frame, bones) {
    this.#frame = frame;
    for (const bone of bones) this.#animatedPose.set(bone, bone.quaternion.clone());
  }

  beforeAnimation() {
    for (const [bone, pose] of this.#animatedPose) bone.quaternion.copy(pose);
  }

  afterAnimation() {
    for (const [bone, pose] of this.#animatedPose) pose.copy(bone.quaternion);
  }

  /** Rotates `bone` about `axis` of the body frame. With two axis/angle pairs the second applies first. */
  turn(bone, axis, angle, innerAxis = null, innerAngle = 0) {
    if (!this.#animatedPose.has(bone)) throw new Error(`Bone '${bone.name}' was not given to this BonePoser`);
    const turn = this.#turn.setFromAxisAngle(axis, angle);
    if (innerAxis) turn.multiply(this.#innerTurn.setFromAxisAngle(innerAxis, innerAngle));
    // Express the body-frame turn in the bone's parent frame: local' = P⁻¹ · R · P · local.
    bone.parent.updateWorldMatrix(true, false);
    const parent = bone.parent.getWorldQuaternion(this.#parentRotation)
      .premultiply(this.#frame.getWorldQuaternion(this.#frameRotation).invert());
    bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert());
  }
}

/** Looks up bones by name: `names` maps a role (spine, arm…) to the bone's name in the model. */
export function findBones(rig, names, modelName) {
  const bones = {};
  for (const [role, name] of Object.entries(names)) {
    bones[role] = rig.getObjectByName(name);
    if (!bones[role]?.isBone) throw new Error(`${modelName} model has no '${name}' bone`);
  }
  return bones;
}
