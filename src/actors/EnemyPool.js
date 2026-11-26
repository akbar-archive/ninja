import { ENEMY_KINDS } from '../rules/tuning.js';
import { Boss } from './Boss.js';
import { Enemy } from './Enemy.js';

// Every kind is an Enemy except the boss, whose fight is its own.
const ACTOR_OF = Object.freeze({ boss: Boss });

/** Reuses enemies (and their meshes) across waves and runs, so spawning never allocates scene objects. */
export class EnemyPool {
  #scene;
  #factory;
  #tuningByKind;
  #navigators;
  #random;
  #enemies = [];

  /**
   * @param {{[kind: string]: Navigator}} navigators one per kind: a troll needs wider gaps than a goblin
   * @param {() => number} random the boss picks its attacks with it
   */
  constructor({ scene, factory, navigators, random, tuningByKind = ENEMY_KINDS }) {
    this.#scene = scene;
    this.#factory = factory;
    this.#navigators = navigators;
    this.#random = random;
    this.#tuningByKind = tuningByKind;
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
    const tuning = this.#tuningByKind[kind];
    const navigator = this.#navigators[kind];
    if (!tuning || !navigator) throw new Error(`Unknown enemy kind: ${kind}`);
    const Actor = ACTOR_OF[kind] ?? Enemy;
    const enemy = new Actor({ kind, tuning, model: this.#factory.createEnemy(kind), navigator, random: this.#random });
    this.#scene.add(enemy.model.root);
    this.#enemies.push(enemy);
    return enemy;
  }
}
