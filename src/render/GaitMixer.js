import * as THREE from 'three';
import { gaitWeights } from '../rules/gait.js';

// Weights ease toward their targets, so starting, stopping and speeding up never snap.
const BLEND_PER_SECOND = 8;
// The model's clips have no idle; a frame where both feet are under the body stands in for one.
const IDLE_FRAME = 6;
const CLIP_FPS = 24;

/**
 * Plays the model's walk and run clips, blended by ground speed, and holds a still stance at rest.
 * Each clip's playback rate follows the speed so the feet do not slide on the ground.
 */
export class GaitMixer {
  #mixer;
  #actions;
  #gait;
  #weights = { idle: 1, walk: 0, run: 0 };

  /**
   * @param {THREE.Object3D} rig the loaded scene holding the skeleton
   * @param {THREE.AnimationClip[]} clips must include 'walk' and 'run'
   * @param {{walkSpeed:number, runSpeed:number}} gait ground speeds at which each clip plays at its natural rate
   */
  constructor(rig, clips, gait) {
    const walk = findClip(clips, 'walk');
    const run = findClip(clips, 'run');
    const idle = THREE.AnimationUtils.subclip(walk, 'idle', IDLE_FRAME, IDLE_FRAME + 1, CLIP_FPS);
    this.#gait = gait;
    this.#mixer = new THREE.AnimationMixer(rig);
    this.#actions = {
      idle: this.#mixer.clipAction(idle),
      walk: this.#mixer.clipAction(walk),
      run: this.#mixer.clipAction(run),
    };
    for (const [name, action] of Object.entries(this.#actions)) {
      action.setEffectiveWeight(this.#weights[name]);
      action.play();
    }
  }

  update(dt, speed) {
    const target = gaitWeights(speed, this.#gait);
    const blend = 1 - Math.exp(-BLEND_PER_SECOND * dt);
    for (const [name, action] of Object.entries(this.#actions)) {
      this.#weights[name] += (target[name] - this.#weights[name]) * blend;
      action.setEffectiveWeight(this.#weights[name]);
    }
    this.#actions.walk.timeScale = Math.max(speed, this.#gait.walkSpeed * 0.5) / this.#gait.walkSpeed;
    this.#actions.run.timeScale = Math.max(speed, this.#gait.walkSpeed) / this.#gait.runSpeed;
    this.#mixer.update(dt);
  }
}

function findClip(clips, name) {
  const clip = clips.find((candidate) => candidate.name === name);
  if (!clip) throw new Error(`Model has no '${name}' animation (found: ${clips.map((c) => c.name).join(', ')})`);
  return clip;
}
