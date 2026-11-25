import { EnemyBrain } from '../rules/EnemyBrain.js';
import { angleTowards, isInSlashArc } from '../rules/geometry.js';
import { Health } from '../rules/Health.js';

const DEATH_SECONDS = 0.9;
const BRAIN_ACTIONS = Object.freeze({ approach: 'none', windup: 'windup', strike: 'strike', recover: 'none' });
const State = Object.freeze({ INACTIVE: 'inactive', ALIVE: 'alive', DYING: 'dying' });

/**
 * One soldier or dog. The kind's tuning decides speed, hits and attack shape;
 * the shared EnemyBrain decides when to walk, wind up and strike.
 */
export class Enemy {
  #kind;
  #tuning;
  #model;
  #brain;
  #health;
  #state = State.INACTIVE;
  #facing = 0;
  #fallTime = 0;
  #landedStrikeId = 0;

  constructor({ kind, tuning, model }) {
    this.#kind = kind;
    this.#tuning = tuning;
    this.#model = model;
    this.#brain = new EnemyBrain(tuning);
    this.#health = new Health(tuning.hits, 0);
    model.setVisible(false);
  }

  get kind() { return this.#kind; }
  get model() { return this.#model; }
  get position() { return this.#model.root.position; }
  get radius() { return this.#tuning.radius; }
  get isAlive() { return this.#state === State.ALIVE; }
  get isActive() { return this.#state !== State.INACTIVE; }

  spawn(point) {
    this.position.set(point.x, 0, point.z);
    this.#brain.reset();
    this.#health.reset();
    this.#state = State.ALIVE;
    this.#fallTime = 0;
    this.#landedStrikeId = this.#brain.strikeId;
    this.#model.setVisible(true);
  }

  deactivate() {
    this.#state = State.INACTIVE;
    this.#model.setVisible(false);
  }

  /** @returns {'hurt'|'killed'|'ignored'} */
  takeHit() {
    if (!this.isAlive || !this.#health.hit()) return 'ignored';
    this.#model.flash();
    if (!this.#health.isDead) return 'hurt';
    this.#state = State.DYING;
    return 'killed';
  }

  /** Advances one step. Returns true when this enemy's strike landed on the player. */
  update(dt, player, constrain) {
    if (this.#state === State.INACTIVE) return false;
    if (this.#state === State.DYING) {
      this.#fall(dt);
      return false;
    }

    const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    this.#brain.update(dt, player.isAlive ? distance : Infinity);
    // Track the player until the strike starts; a committed strike can be side-stepped.
    if (!this.#brain.isStriking) this.#facing = angleTowards(this.position, player.position);
    this.#model.setFacing(this.#facing);

    const speed = this.#move(dt, player.isAlive);
    constrain(this.position, this.#tuning.radius);
    this.#model.animate(dt, speed, BRAIN_ACTIONS[this.#brain.state], this.#brain.progress);
    return this.#tryLandStrike(player);
  }

  #move(dt, playerIsAlive) {
    let speed = 0;
    if (this.#brain.wantsToMove && playerIsAlive) speed = this.#tuning.speed;
    else if (this.#brain.isStriking) speed = this.#tuning.lungeSpeed;
    if (speed === 0) return 0;
    this.position.x += Math.sin(this.#facing) * speed * dt;
    this.position.z += Math.cos(this.#facing) * speed * dt;
    return speed;
  }

  #tryLandStrike(player) {
    const brain = this.#brain;
    if (!brain.isStriking || brain.strikeId === this.#landedStrikeId || !player.isAlive) return false;
    const inArc = isInSlashArc({
      origin: this.position, facingAngle: this.#facing, target: player.position,
      reach: this.#tuning.reach, halfAngle: this.#tuning.halfAngle,
    });
    if (!inArc) return false;
    this.#landedStrikeId = brain.strikeId;
    return player.receiveHit();
  }

  #fall(dt) {
    this.#fallTime += dt;
    const progress = Math.min(1, this.#fallTime / DEATH_SECONDS);
    this.#model.animate(dt, 0, 'fall', progress);
    if (progress >= 1) this.deactivate();
  }
}
