import { ENEMY_KINDS } from '../rules/tuning.js';
import { Enemy } from './Enemy.js';

/** Reuses enemies (and their meshes) across waves and runs, so spawning never allocates scene objects. */
export class EnemyPool {
  #scene;
  #modelBuilders;
  #tuningByKind;
  #navigator;
  #enemies = [];

  constructor({ scene, factory, navigator, tuningByKind = ENEMY_KINDS }) {
    this.#scene = scene;
    this.#navigator = navigator;
    this.#tuningByKind = tuningByKind;
    this.#modelBuilders = { soldier: () => factory.createSoldier(), dog: () => factory.createDog() };
  }

  /** All enemies ever created; check `isActive` / `isAlive` before using one. */
  get all() { return this.#enemies; }

  get aliveCount() {
    let count = 0;
    for (const enemy of this.#enemies) if (enemy.isAlive) count++;
    return count;
  }

  acquire(kind) {
    const idle = this.#enemies.find((enemy) => enemy.kind === kind && !enemy.isActive);
    return idle ?? this.#create(kind);
  }

  releaseAll() {
    for (const enemy of this.#enemies) enemy.deactivate();
  }

  #create(kind) {
    const buildModel = this.#modelBuilders[kind];
    const tuning = this.#tuningByKind[kind];
    if (!buildModel || !tuning) throw new Error(`Unknown enemy kind: ${kind}`);
    const enemy = new Enemy({ kind, tuning, model: buildModel(), navigator: this.#navigator });
    this.#scene.add(enemy.model.root);
    this.#enemies.push(enemy);
    return enemy;
  }
}
