import { isInSlashArc, angleTowards, turnTowards } from '../rules/geometry.js';
import { Dash } from '../rules/Dash.js';
import { Health } from '../rules/Health.js';
import { SlashTracker } from '../rules/SlashTracker.js';
import { PLAYER } from '../rules/tuning.js';

const FALL_SECONDS = 1.0;
const BLINK_PER_SECOND = 12;
// Fast enough to feel instant, slow enough that the coat and hat swing through the turn.
const TURN_RADIANS_PER_SECOND = 14;

/** The samurai: moves by intent, dashes, swings one forgiving slash, blinks while invulnerable. */
export class Player {
  #model;
  #tuning;
  #health;
  #dash;
  #dashX = 0;
  #dashZ = 1;
  #tracker = new SlashTracker();
  #facing = 0;
  #slashTime = null;
  #fallTime = 0;
  #clock = 0;

  constructor({ model, tuning = PLAYER }) {
    this.#model = model;
    this.#tuning = tuning;
    this.#health = new Health(tuning.maxHealth, tuning.invulnerableSeconds);
    this.#dash = new Dash(tuning.dash);
  }

  get position() { return this.#model.root.position; }
  get health() { return this.#health; }
  /** Yaw the samurai faces; 0 is +z (toward the camera, south). */
  get facing() { return this.#facing; }
  get isAlive() { return !this.#health.isDead; }
  get isSlashing() { return this.#slashTime !== null; }
  get isDashing() { return this.#dash.isActive; }

  get isStriking() {
    if (this.#slashTime === null) return false;
    const progress = this.#slashTime / this.#tuning.slashSeconds;
    const [start, end] = this.#tuning.strikeWindow;
    return progress >= start && progress <= end;
  }

  /** Puts the samurai back on its feet at (x, z) with full health. */
  place(x, z) {
    this.position.set(x, 0, z);
    this.#facing = 0;
    this.#slashTime = null;
    this.#fallTime = 0;
    this.#health.reset();
    this.#dash.reset();
    this.#model.setFacing(0);
    this.#model.setVisible(true);
  }

  /**
   * @param {{moveX:number, moveZ:number, slash:boolean, dash:boolean, aimAt:{x:number,z:number}|null}} intent
   * @param {(point, radius) => void} constrain keeps the samurai on walkable ground
   */
  update(dt, intent, constrain) {
    this.#clock += dt;
    this.#health.update(dt);
    this.#dash.update(dt);
    if (!this.isAlive) {
      this.#fall(dt);
      return;
    }
    if (intent.dash) this.#startDash(intent);
    if (intent.slash && !this.isDashing) this.#startSlash(intent.aimAt);
    const speed = this.isDashing ? this.#dashMove(dt, constrain) : this.#move(dt, intent, constrain);
    this.#model.setFacing(this.#facing);
    this.#model.setVisible(!this.#health.isInvulnerable || Math.floor(this.#clock * BLINK_PER_SECOND) % 2 === 0);
    this.#animate(dt, speed);
  }

  /** True once per swing for each enemy caught in the arc while the blade is live. */
  tryStrike(enemy) {
    if (!this.isStriking) return false;
    const inArc = isInSlashArc({
      origin: this.position, facingAngle: this.#facing, target: enemy.position,
      reach: this.#tuning.reach, halfAngle: this.#tuning.halfAngle,
    });
    return inArc && this.#tracker.tryHit(enemy);
  }

  /** A dash slips through strikes. Returns false when the hit did not land. */
  receiveHit() {
    if (this.isDashing) return false;
    return this.#health.hit();
  }

  heal(amount) {
    this.#health.heal(amount);
  }

  #startSlash(aimAt) {
    if (this.#slashTime !== null) return;
    if (aimAt) this.#facing = angleTowards(this.position, aimAt);
    this.#slashTime = 0;
    this.#tracker.begin();
  }

  /** Dashes the way the stick points, or straight ahead when it is centred. Not mid-swing. */
  #startDash({ moveX, moveZ }) {
    if (this.isSlashing || !this.#dash.tryStart()) return;
    const moving = moveX !== 0 || moveZ !== 0;
    this.#dashX = moving ? moveX : Math.sin(this.#facing);
    this.#dashZ = moving ? moveZ : Math.cos(this.#facing);
    const length = Math.hypot(this.#dashX, this.#dashZ);
    this.#dashX /= length;
    this.#dashZ /= length;
    this.#facing = Math.atan2(this.#dashX, this.#dashZ);
  }

  #dashMove(dt, constrain) {
    const { speed } = this.#tuning.dash;
    this.position.x += this.#dashX * speed * dt;
    this.position.z += this.#dashZ * speed * dt;
    constrain(this.position, this.#tuning.radius);
    return speed;
  }

  #move(dt, { moveX, moveZ }, constrain) {
    const moving = moveX !== 0 || moveZ !== 0;
    if (!moving) return 0;
    const slashing = this.#slashTime !== null;
    const speed = this.#tuning.speed * (slashing ? this.#tuning.slashMoveFactor : 1);
    this.position.x += moveX * speed * dt;
    this.position.z += moveZ * speed * dt;
    constrain(this.position, this.#tuning.radius);
    // Keep the swing pointed where it started; only turn while walking.
    if (!slashing) this.#facing = turnTowards(this.#facing, Math.atan2(moveX, moveZ), TURN_RADIANS_PER_SECOND * dt);
    return speed;
  }

  #animate(dt, speed) {
    if (this.#slashTime === null) {
      this.#model.animate(dt, speed, 'none', 0);
      return;
    }
    this.#slashTime += dt;
    const progress = this.#slashTime / this.#tuning.slashSeconds;
    if (progress >= 1) {
      this.#slashTime = null;
      this.#model.animate(dt, speed, 'none', 0);
      return;
    }
    this.#model.animate(dt, speed, 'slash', progress);
  }

  #fall(dt) {
    this.#fallTime += dt;
    this.#model.setVisible(true);
    this.#model.animate(dt, 0, 'fall', Math.min(1, this.#fallTime / FALL_SECONDS));
  }
}
