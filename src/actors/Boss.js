import { BossBrain } from '../rules/BossBrain.js';
import { angleTowards, isInSlashArc } from '../rules/geometry.js';
import { Health } from '../rules/Health.js';
import { PLAYER } from '../rules/tuning.js';

const State = Object.freeze({ INACTIVE: 'inactive', ALIVE: 'alive' });
// Routes are re-planned a few times a second, or as soon as a waypoint is reached (as Enemy).
const ROUTE_SECONDS = 0.25;
const WAYPOINT_REACHED = 0.5;
// What the model shows for each attack in each phase; the charge leaves it dazed.
const ACTIONS = Object.freeze({
  swipe: Object.freeze({ windup: 'swipeWindup', attack: 'swipe', recover: 'none' }),
  smash: Object.freeze({ windup: 'smashWindup', attack: 'smash', recover: 'none' }),
  charge: Object.freeze({ windup: 'chargeWindup', attack: 'charge', recover: 'dazed' }),
  summon: Object.freeze({ windup: 'summonWindup', attack: 'summon', recover: 'none' }),
});
// Moments wait here until Battle takes them; a step never has more than a few.
const MOMENT_SLOTS = 4;

/**
 * The boss: a huge walker with four telegraphed attacks (BossBrain picks them). It speaks Enemy's interface, so the
 * pool, the strikes and the draw-cut treat it like any enemy, and reports what it does through `takeMoment`:
 * 'roar' (arrival), 'step', 'chargeAim' (x/z to toX/toZ), 'charge', 'smashAim' (x/z where it will land), 'shockwave'
 * (x/z), 'summon' (x/z, count).
 */
export class Boss {
  #kind;
  #tuning;
  #model;
  #navigator;
  #brain;
  #health;
  #state = State.INACTIVE;
  #facing = 0;
  #speedScale = 1;
  #heldFor = 0;
  #life = 0;
  #waypoint = { x: 0, z: 0 };
  #routeTimer = 0;
  #strideLeft = 0;
  #lastPhase = 'walk';
  #landedAttackId = 0;
  #chargeDirection = { x: 0, z: 0 };
  #chargeTravelled = 0;
  #smashPoint = { x: 0, z: 0 };
  #moments = Array.from({ length: MOMENT_SLOTS }, () => ({ name: null, x: 0, z: 0, toX: 0, toZ: 0, count: 0 }));
  #firstMoment = 0;
  #pendingMoments = 0;

  /** @param {{kind: string, tuning: typeof import('../rules/tuning.js').BOSS, model, navigator, random: () => number}} deps */
  constructor({ kind, tuning, model, navigator, random }) {
    this.#kind = kind;
    this.#tuning = tuning;
    this.#model = model;
    this.#navigator = navigator;
    this.#brain = new BossBrain(tuning, random);
    this.#health = new Health(tuning.hits.first, 0);
    model.setVisible(false);
  }

  get kind() { return this.#kind; }
  get model() { return this.#model; }
  get position() { return this.#model.root.position; }
  get radius() { return this.#tuning.radius; }
  get isAlive() { return this.#state === State.ALIVE; }
  get isActive() { return this.#state !== State.INACTIVE; }
  get life() { return this.#life; }
  /** 0..1 of its health left, for the bar. */
  get healthShare() { return this.#health.current / this.#health.max; }
  get #isEnraged() { return this.healthShare <= this.#tuning.enragedBelow; }

  /** @param {{speedScale:number, attackTimeScale:number, bossHits?:number}} pace bossHits: how tough this wave's boss is */
  spawn(point, { speedScale, attackTimeScale, bossHits = this.#tuning.hits.first }) {
    this.position.set(point.x, 0, point.z);
    this.#speedScale = speedScale;
    this.#brain.reset();
    this.#brain.setTempo(attackTimeScale);
    this.#health.setMax(bossHits);
    this.#health.reset();
    this.#state = State.ALIVE;
    this.#heldFor = 0;
    this.#routeTimer = 0;
    this.#strideLeft = this.#tuning.strideLength;
    this.#lastPhase = 'walk';
    this.#landedAttackId = this.#brain.attackId;
    this.#pendingMoments = 0;
    this.#life++;
    this.#model.setShade(0);
    this.#model.setWarning(0);
    this.#model.setVisible(true);
    this.#report('roar', point);
  }

  setHidden(amount) {
    this.#model.setShade(amount);
  }

  hold(seconds) {
    this.#heldFor = Math.max(this.#heldFor, seconds);
  }

  /** A draw-cut: a big bite (it fells only a boss already low), and it moves again at once. */
  cutDown() {
    this.#heldFor = 0;
    return this.#damage(this.#tuning.drawCutDamage);
  }

  /** @returns {'hurt'|'killed'|'ignored'} */
  takeHit() {
    return this.#damage(1);
  }

  deactivate() {
    this.#state = State.INACTIVE;
    this.#model.setVisible(false);
  }

  /** The oldest moment not yet taken, copied into `out`; null when none is left. */
  takeMoment(out) {
    if (this.#pendingMoments === 0) return null;
    const moment = this.#moments[this.#firstMoment];
    this.#firstMoment = (this.#firstMoment + 1) % MOMENT_SLOTS;
    this.#pendingMoments--;
    out.x = moment.x;
    out.z = moment.z;
    out.toX = moment.toX;
    out.toZ = moment.toZ;
    out.count = moment.count;
    return moment.name;
  }

  /** Advances one step. Returns true when one of its blows landed on the player. */
  update(dt, player, constrain) {
    if (!this.isAlive) return false;
    if (this.#heldFor > 0) {
      this.#heldFor -= dt;
      this.#model.animate(dt, 0, 'none', 0);
      return false;
    }
    const brain = this.#brain;
    const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    brain.setEnraged(this.#isEnraged);
    brain.update(dt, player.isAlive ? distance : Infinity);
    if (brain.state !== this.#lastPhase) this.#enterPhase(brain.state, player);
    this.#lastPhase = brain.state;

    const speed = this.#move(dt, player, constrain);
    this.#model.setFacing(this.#facing);
    this.#model.setWarning(brain.state === 'windup' ? brain.progress : 0);
    this.#model.animate(dt, speed, brain.attack ? ACTIONS[brain.attack][brain.state] : 'none', brain.progress);
    return this.#tryLandBlow(player, distance);
  }

  #damage(amount) {
    if (!this.isAlive || !this.#health.hit(amount)) return 'ignored';
    this.#model.flash();
    if (!this.#health.isDead) return 'hurt';
    this.deactivate();
    return 'killed';
  }

  /** The start of a wind-up or an attack: aim the charge, or let the blow out into the world. */
  #enterPhase(phase, player) {
    const attack = this.#brain.attack;
    if (phase === 'windup' && attack === 'charge') this.#aimCharge(player);
    if (phase === 'windup' && attack === 'smash') this.#aimSmash(player);
    if (phase !== 'attack') return;
    if (attack === 'smash') {
      this.#report('shockwave', this.#smashPoint);
    } else if (attack === 'charge') {
      this.#chargeTravelled = 0;
      this.#report('charge', this.position);
    } else if (attack === 'summon') {
      this.#report('summon', this.position).count = this.#tuning.summon.count;
    }
  }

  /** Fixed when the wind-up starts, so the ring it shows is where the shockwave will reach. */
  #aimSmash(player) {
    this.#facing = angleTowards(this.position, player.position);
    const { ahead } = this.#tuning.smash;
    this.#smashPoint.x = this.position.x + Math.sin(this.#facing) * ahead;
    this.#smashPoint.z = this.position.z + Math.cos(this.#facing) * ahead;
    this.#report('smashAim', this.#smashPoint);
  }

  /** Fixed when the wind-up starts, so the line it shows is the path it takes: stepping off it dodges the rush. */
  #aimCharge(player) {
    this.#facing = angleTowards(this.position, player.position);
    this.#chargeDirection.x = Math.sin(this.#facing);
    this.#chargeDirection.z = Math.cos(this.#facing);
    const { length } = this.#tuning.charge;
    const moment = this.#report('chargeAim', this.position);
    moment.toX = this.position.x + this.#chargeDirection.x * length;
    moment.toZ = this.position.z + this.#chargeDirection.z * length;
  }

  /** @returns {number} its ground speed this step */
  #move(dt, player, constrain) {
    const brain = this.#brain;
    if (brain.attack === 'charge' && brain.state !== 'recover') return this.#rush(dt, constrain);
    // The smash and the charge are aimed once (their warnings show where they land); the others track him.
    if (brain.state === 'windup' && brain.attack !== 'smash') this.#facing = angleTowards(this.position, player.position);
    if (!brain.wantsToWalk || !player.isAlive) return 0;

    this.#facing = angleTowards(this.position, this.#nextWaypoint(dt, player.position));
    const speed = (this.#isEnraged ? this.#tuning.enragedSpeed : this.#tuning.speed) * this.#speedScale;
    const fromX = this.position.x;
    const fromZ = this.position.z;
    this.position.x += Math.sin(this.#facing) * speed * dt;
    this.position.z += Math.cos(this.#facing) * speed * dt;
    constrain(this.position, this.#tuning.radius);
    this.#stride(Math.hypot(this.position.x - fromX, this.position.z - fromZ));
    return speed;
  }

  /** The charge: rushes along its aimed line; a wall (moving less than it should) ends it early. */
  #rush(dt, constrain) {
    if (this.#brain.state !== 'attack') return 0;
    const { speed, length, blockedShare } = this.#tuning.charge;
    const step = speed * dt;
    const fromX = this.position.x;
    const fromZ = this.position.z;
    this.position.x += this.#chargeDirection.x * step;
    this.position.z += this.#chargeDirection.z * step;
    constrain(this.position, this.#tuning.radius);
    const moved = Math.hypot(this.position.x - fromX, this.position.z - fromZ);
    this.#chargeTravelled += moved;
    if (moved < step * blockedShare || this.#chargeTravelled >= length) this.#brain.finishAttack();
    return speed;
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

  #stride(distance) {
    this.#strideLeft -= distance;
    if (this.#strideLeft > 0) return;
    this.#strideLeft += this.#tuning.strideLength;
    this.#report('step', this.position);
  }

  /** The swipe lands as it starts if he is in its arc; the charge lands when its body meets his. Once per attack. */
  #tryLandBlow(player, distance) {
    const brain = this.#brain;
    if (brain.state !== 'attack' || brain.attackId === this.#landedAttackId || !player.isAlive) return false;
    let lands = false;
    if (brain.attack === 'swipe') {
      const { reach, halfAngle } = this.#tuning.swipe;
      lands = isInSlashArc({ origin: this.position, facingAngle: this.#facing, target: player.position, reach, halfAngle });
      // The sweep is one moment: missed now, it has missed.
      this.#landedAttackId = brain.attackId;
    } else if (brain.attack === 'charge') {
      lands = distance <= this.#tuning.radius + this.#tuning.charge.contactMargin + PLAYER.radius;
      if (lands) this.#landedAttackId = brain.attackId;
    }
    return lands && player.receiveHit();
  }

  /** Queues a moment at `at`; the oldest is dropped if Battle has not taken them. */
  #report(name, { x, z }) {
    if (this.#pendingMoments === MOMENT_SLOTS) {
      this.#firstMoment = (this.#firstMoment + 1) % MOMENT_SLOTS;
      this.#pendingMoments--;
    }
    const moment = this.#moments[(this.#firstMoment + this.#pendingMoments) % MOMENT_SLOTS];
    this.#pendingMoments++;
    Object.assign(moment, { name, x, z, toX: x, toZ: z, count: 0 });
    return moment;
  }
}
