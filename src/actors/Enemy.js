import { EnemyBrain } from '../rules/EnemyBrain.js';
import { angleTowards, isInSlashArc } from '../rules/geometry.js';
import { Health } from '../rules/Health.js';
import { ARROW } from '../rules/tuning.js';

const BRAIN_ACTIONS = Object.freeze({ approach: 'none', windup: 'windup', strike: 'strike', recover: 'none' });
const State = Object.freeze({ INACTIVE: 'inactive', ALIVE: 'alive' });
// Routes are re-planned a few times a second (the player keeps moving), or as soon as a waypoint is reached.
const ROUTE_SECONDS = 0.25;
const WAYPOINT_REACHED = 0.3;
// A smash lands this share of the reach in front of the body (the fists, not the tip of the arc).
const SLAM_REACH_SHARE = 0.6;

/**
 * One goblin, troll or archer. The kind's tuning decides speed, hits and attack shape (an archer shoots);
 * the shared EnemyBrain decides when to walk, wind up and strike; the Navigator finds the way round walls.
 */
export class Enemy {
  #kind;
  #tuning;
  #model;
  #brain;
  #navigator;
  #waypoint = { x: 0, z: 0 };
  #routeTimer = 0;
  #health;
  #state = State.INACTIVE;
  #facing = 0;
  #speedScale = 1;
  #landedStrikeId = 0;
  // The last strike reported as a moment (a smash or a shot), so each is reported once.
  #reportedStrikeId = 0;
  // Where an archer walks when it backs away: the point straight behind it, away from the ninja.
  #awayPoint = { x: 0, z: 0 };
  #heldFor = 0;
  // Counts spawns, so something aimed at one life of a pooled enemy never lands on the next.
  #life = 0;

  constructor({ kind, tuning, model, navigator }) {
    this.#kind = kind;
    this.#navigator = navigator;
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
  get life() { return this.#life; }

  /** @param {{speedScale:number, attackTimeScale:number}} pace from the wave's difficulty */
  spawn(point, { speedScale, attackTimeScale }) {
    this.position.set(point.x, 0, point.z);
    this.#speedScale = speedScale;
    this.#brain.setTempo(attackTimeScale);
    this.#brain.reset();
    this.#routeTimer = 0;
    this.#health.reset();
    this.#state = State.ALIVE;
    this.#landedStrikeId = this.#brain.strikeId;
    this.#reportedStrikeId = this.#brain.strikeId;
    this.#heldFor = 0;
    this.#life++;
    this.#model.setShade(0);
    this.#model.setWarning(0);
    this.#model.setVisible(true);
  }

  /** Dims the figure while scenery stands between it and the camera. */
  /** @param {number} amount 0..1 how far behind scenery */
  setHidden(amount) {
    this.#model.setShade(amount);
  }

  /** Freezes the enemy where it stands (caught by a draw-cut). */
  hold(seconds) {
    this.#heldFor = Math.max(this.#heldFor, seconds);
  }

  /** A blow no body survives, whatever its hits left. */
  cutDown() {
    if (!this.isAlive) return 'ignored';
    this.deactivate();
    return 'killed';
  }

  deactivate() {
    this.#state = State.INACTIVE;
    this.#model.setVisible(false);
  }

  /**
   * A killing blow removes the body at once; the presentation breaks it into flying chunks.
   * @returns {'hurt'|'killed'|'ignored'}
   */
  takeHit() {
    if (!this.isAlive || !this.#health.hit()) return 'ignored';
    this.#model.flash();
    if (!this.#health.isDead) return 'hurt';
    this.deactivate();
    return 'killed';
  }

  /**
   * What just happened that others must hear of, once each (the Boss speaks the same way):
   * 'slam' as a troll's smash comes down (`out` x/z: where it hits the ground, a little short of its reach), or
   * 'shot' as an archer looses (`out` x/z where the arrow leaves the bow, dirX/dirZ the way it flies). Else null.
   */
  takeMoment(out) {
    const brain = this.#brain;
    const { slams, shoots } = this.#tuning;
    if (!(slams || shoots) || !this.isAlive || !brain.isStriking || brain.strikeId === this.#reportedStrikeId) return null;
    this.#reportedStrikeId = brain.strikeId;
    out.dirX = Math.sin(this.#facing);
    out.dirZ = Math.cos(this.#facing);
    const ahead = shoots ? ARROW.muzzle : this.#tuning.reach * SLAM_REACH_SHARE;
    out.x = this.position.x + out.dirX * ahead;
    out.z = this.position.z + out.dirZ * ahead;
    return shoots ? 'shot' : 'slam';
  }

  /** Advances one step. Returns true when this enemy's strike landed on the player. */
  update(dt, player, constrain) {
    if (this.#state === State.INACTIVE) return false;
    if (this.#heldFor > 0) {
      this.#heldFor -= dt;
      constrain(this.position, this.#tuning.radius);
      this.#model.setWarning(0);
      this.#model.animate(dt, 0, 'none', 0);
      return false;
    }

    const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    this.#brain.update(dt, this.#sensedDistance(distance, player));
    // Walk the route (or, an archer he came too close to, back away); once in range, track the player until the
    // strike starts (a committed strike can be side-stepped).
    const target = this.#brain.wantsToMove ? this.#walkTarget(dt, player.position, distance) : player.position;
    if (!this.#brain.isStriking) this.#facing = angleTowards(this.position, target);
    this.#model.setFacing(this.#facing);

    const speed = this.#move(dt, player.isAlive);
    constrain(this.position, this.#tuning.radius);
    // Every attack is telegraphed alike: the glow turns red through the wind-up (goblins had none).
    this.#model.setWarning(this.#brain.state === 'windup' ? this.#brain.progress : 0);
    this.#model.animate(dt, speed, BRAIN_ACTIONS[this.#brain.state], this.#brain.progress);
    return this.#tryLandStrike(player);
  }

  /** How far the brain thinks he is: out of reach when he is dead, or when an archer cannot see him past a wall. */
  #sensedDistance(distance, player) {
    if (!player.isAlive) return Infinity;
    if (this.#tuning.shoots && this.#brain.wantsToMove && !this.#navigator.canSee(this.position, player.position)) return Infinity;
    return distance;
  }

  #walkTarget(dt, goal, distance) {
    if (!this.#tuning.shoots || distance >= this.#tuning.minRange) return this.#nextWaypoint(dt, goal);
    this.#awayPoint.x = 2 * this.position.x - goal.x;
    this.#awayPoint.z = 2 * this.position.z - goal.z;
    return this.#awayPoint;
  }

  #nextWaypoint(dt, goal) {
    this.#routeTimer -= dt;
    const reached = Math.hypot(this.#waypoint.x - this.position.x, this.#waypoint.z - this.position.z) < WAYPOINT_REACHED;
    if (this.#routeTimer <= 0 || reached) {
      this.#navigator.nextStep(this.position, goal, this.#waypoint);
      this.#routeTimer = ROUTE_SECONDS;
    }
    return this.#waypoint;
  }

  #move(dt, playerIsAlive) {
    let speed = 0;
    if (this.#brain.wantsToMove && playerIsAlive) speed = this.#tuning.speed * this.#speedScale;
    else if (this.#brain.isStriking) speed = this.#tuning.lungeSpeed * this.#speedScale;
    if (speed === 0) return 0;
    this.position.x += Math.sin(this.#facing) * speed * dt;
    this.position.z += Math.cos(this.#facing) * speed * dt;
    return speed;
  }

  #tryLandStrike(player) {
    const brain = this.#brain;
    if (this.#tuning.shoots || !brain.isStriking || brain.strikeId === this.#landedStrikeId || !player.isAlive) return false;
    const inArc = isInSlashArc({
      origin: this.position, facingAngle: this.#facing, target: player.position,
      reach: this.#tuning.reach, halfAngle: this.#tuning.halfAngle,
    });
    if (!inArc) return false;
    this.#landedStrikeId = brain.strikeId;
    return player.receiveHit();
  }
}
