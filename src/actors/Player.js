import { Cooldown } from '../rules/Cooldown.js';
import { Dash } from '../rules/Dash.js';
import { DrawCharge } from '../rules/DrawCharge.js';
import { EchoSlash } from '../rules/EchoSlash.js';
import { angleTowards, isInSlashArc, turnTowards } from '../rules/geometry.js';
import { Health } from '../rules/Health.js';
import { SlashTracker } from '../rules/SlashTracker.js';
import { PLAYER } from '../rules/tuning.js';

const FALL_SECONDS = 1.0;
const BLINK_PER_SECOND = 12;
// Fast enough to feel instant, slow enough that the coat and hat swing through the turn.
const TURN_RADIANS_PER_SECOND = 14;
// Turning toward the aim is quicker than turning to walk: a cut must land where you point.
const AIM_TURN_RADIANS_PER_SECOND = 22;
// An aim point this close to the ninja gives no clear direction.
const MIN_AIM_DISTANCE = 0.3;
// A blink step that moves less than this share of its length has hit a wall.
const BLOCKED_STEP_SHARE = 0.5;

/**
 * The ninja: moves (or runs) by intent, dashes, and fights with three moves:
 * a quick slash (tap) and the iai draw-cut (hold, then let go).
 * Attacks point at the aim (the mouse cursor) when there is one, otherwise the way he walks;
 * he keeps turning through a swing or a stance.
 */
export class Player {
  #model;
  #tuning;
  #health;
  #dash;
  #dashX = 0;
  #dashZ = 1;
  #tracker = new SlashTracker();
  #echo;
  #echoTracker = new SlashTracker();
  #dashTracker = new SlashTracker();
  #charge;
  #drawCutCooldown;
  #facing = 0;
  // Reused for every arrow test, so flying arrows allocate nothing.
  #arrowArc = { origin: null, facingAngle: 0, target: null, reach: 0, halfAngle: 0 };
  #slashTime = null;
  #finishTime = null;
  // The swing after a draw-cut is only a follow-through: the cut itself already decided who falls.
  #slashHits = true;
  #drawCut = null;
  #fallTime = 0;
  #clock = 0;

  constructor({ model, tuning = PLAYER }) {
    this.#model = model;
    this.#health = new Health(tuning.maxHealth, tuning.invulnerableSeconds);
    this.retune(tuning);
  }

  /**
   * Takes new numbers (powers picked from cards, or base at the start of a run): new dash, stance and cooldown,
   * the new max hearts (a raised max fills the new ones), and the reach for the slash trail.
   */
  retune(tuning) {
    this.#tuning = tuning;
    this.#dash = new Dash(tuning.dash);
    this.#charge = new DrawCharge(tuning.drawCut.chargeSeconds);
    this.#drawCutCooldown = new Cooldown(tuning.drawCut.cooldownSeconds);
    this.#echo = new EchoSlash({ delaySeconds: tuning.echoDelaySeconds, slashSeconds: tuning.slashSeconds, strikeWindow: tuning.strikeWindow });
    this.#health.setMax(tuning.maxHealth);
    this.#model.setReach(tuning.reach);
    this.#model.setEchoReach(this.#echoReach);
  }

  get position() { return this.#model.root.position; }
  get radius() { return this.#tuning.radius; }
  get health() { return this.#health; }
  /** Yaw the ninja faces; 0 is +z (toward the camera, south). */
  get facing() { return this.#facing; }
  get isAlive() { return !this.#health.isDead; }
  get isSlashing() { return this.#slashTime !== null; }
  /** Holding the finishing pose after a draw-cut: he does not move or act until he rises. */
  get isFinishing() { return this.#finishTime !== null; }
  get isDashing() { return this.#dash.isActive; }
  get isCharging() { return this.#charge.isCharging; }
  /** How far a draw-cut blinks (the aim stroke shows it). */
  get drawCutDistance() { return this.#tuning.drawCut.distance; }
  /** 0..1 through the draw-cut charge. */
  get chargeProgress() { return this.#charge.progress; }

  /** Puts the ninja back on its feet at (x, z) with full health. */
  place(x, z) {
    this.position.set(x, 0, z);
    this.#facing = 0;
    this.#slashTime = null;
    this.#finishTime = null;
    this.#drawCut = null;
    this.#fallTime = 0;
    this.#health.reset();
    this.#dash.reset();
    this.#charge.cancel();
    this.#drawCutCooldown.reset();
    this.#model.setFacing(0);
    this.#model.setVisible(true);
  }

  /** Dims the figure while scenery stands between it and the camera. */
  /** @param {number} amount 0..1 how far behind scenery */
  setHidden(amount) {
    this.#model.setShade(amount);
  }

  /**
   * @param {{moveX:number, moveZ:number, slash:boolean, slashHeld:boolean, dash:boolean, run:boolean,
   *          aim:{x:number, z:number}|null}} intent
   * @param {(point, radius) => void} constrain keeps the ninja on walkable ground
   */
  update(dt, intent, constrain) {
    this.#clock += dt;
    this.#health.update(dt);
    this.#dash.update(dt);
    this.#echo.update(dt);
    this.#drawCutCooldown.update(dt);
    if (!this.isAlive) {
      this.#charge.cancel();
      // An echo he fell in must not hang in the air over him.
      this.#echo.cancel();
      this.#model.showEcho(null, dt);
      this.#fall(dt);
      return;
    }
    this.#act(dt, intent, constrain);
    const speed = this.#travel(dt, intent, constrain);
    this.#model.setFacing(this.#facing);
    this.#model.setVisible(!this.#health.isInvulnerable || Math.floor(this.#clock * BLINK_PER_SECOND) % 2 === 0);
    this.#animate(dt, speed);
    this.#model.showEcho(this.#echo.progress, dt);
    this.#model.setBladeReady(this.#drawCutCooldown.isReady);
  }

  /** The line the last draw-cut travelled ({from, to}), handed over once; null when there was none. */
  takeDrawCut() {
    const cut = this.#drawCut;
    this.#drawCut = null;
    return cut;
  }

  /** True once per move for each enemy caught while the blade is live. */
  tryStrike(enemy) {
    if (!this.#isSlashLive()) return false;
    const inArc = isInSlashArc({
      origin: this.position, facingAngle: this.#facing, target: enemy.position,
      reach: this.#tuning.reach, halfAngle: this.#tuning.halfAngle,
    });
    return inArc && this.#tracker.tryHit(enemy);
  }

  /** Twin Fang: true once per echo for each enemy its arc catches (the slash's arc, at the echo's reach). */
  tryEchoStrike(enemy) {
    if (!this.isAlive || !this.#echo.isLive) return false;
    const inArc = isInSlashArc({
      origin: this.position, facingAngle: this.#facing, target: enemy.position,
      reach: this.#echoReach, halfAngle: this.#tuning.halfAngle,
    });
    return inArc && this.#echoTracker.tryHit(enemy);
  }

  /** Whether the live slash (or Twin Fang's echo) catches an arrow at `point`: it is cut out of the air. */
  cutsArrow(point) {
    if (this.#isSlashLive() && this.#arcCatches(point, this.#tuning.reach)) return true;
    return this.isAlive && this.#echo.isLive && this.#arcCatches(point, this.#echoReach);
  }

  #arcCatches(target, reach) {
    const arc = this.#arrowArc;
    arc.origin = this.position;
    arc.facingAngle = this.#facing;
    arc.target = target;
    arc.reach = reach;
    arc.halfAngle = this.#tuning.halfAngle;
    return isInSlashArc(arc);
  }

  /**
   * Phantom Dash: true once per dash for each enemy his body touches while dashing.
   * @param {boolean} cuts whether the power cuts this enemy's kind (Powers.dashCuts)
   */
  tryDashCut(enemy, cuts) {
    if (!cuts || !this.isAlive || !this.isDashing) return false;
    const reach = this.#tuning.radius + enemy.radius + this.#tuning.dashCutMargin;
    const touching = Math.hypot(enemy.position.x - this.position.x, enemy.position.z - this.position.z) <= reach;
    return touching && this.#dashTracker.tryHit(enemy);
  }

  /** Phantom Dash III: a dash kill gives the dash back. */
  refundDash() {
    this.#dash.refund();
  }

  /** A dash slips through strikes. Returns false when the hit did not land. */
  receiveHit() {
    if (this.isDashing) return false;
    const landed = this.#health.hit();
    // Getting struck breaks the stance.
    if (landed) this.#charge.cancel();
    return landed;
  }

  heal(amount) {
    this.#health.heal(amount);
  }

  #act(dt, intent, constrain) {
    if (intent.dash) this.#startDash(intent);
    if (intent.slash && !this.isCharging && !this.isFinishing) this.#startSlash(true, intent.aim);

    const canCharge = !this.isSlashing && !this.isDashing && !this.isFinishing && this.#drawCutCooldown.isReady;
    if (this.#charge.update(dt, intent.slashHeld, canCharge)) this.#releaseDrawCut(constrain);
  }

  #travel(dt, intent, constrain) {
    if (this.isFinishing) return 0;
    if (this.isDashing) return this.#dashMove(dt, constrain);
    const attacking = this.isSlashing || this.isCharging;
    const speed = this.#move(dt, intent, constrain);
    const aimAngle = attacking ? this.#aimAngle(intent.aim) : null;
    if (aimAngle !== null) this.#facing = turnTowards(this.#facing, aimAngle, AIM_TURN_RADIANS_PER_SECOND * dt);
    else this.#turnToward(dt, intent);
    return speed;
  }

  /** Yaw toward the aim point, or null without a usable one. */
  #aimAngle(aim) {
    if (!aim || Math.hypot(aim.x - this.position.x, aim.z - this.position.z) < MIN_AIM_DISTANCE) return null;
    return angleTowards(this.position, aim);
  }

  get #echoReach() { return this.#tuning.reach * this.#tuning.echoReachShare; }

  #isSlashLive() {
    // A swing he fell in stays frozen mid-arc: it must not go on cutting.
    if (!this.isAlive || this.#slashTime === null || !this.#slashHits) return false;
    const progress = this.#slashTime / this.#tuning.slashSeconds;
    const [start, end] = this.#tuning.strikeWindow;
    return progress >= start && progress <= end;
  }

  #startSlash(hits, aim = null) {
    if (this.#slashTime !== null) return;
    // A fresh cut snaps to the aim at once; it keeps tracking it during the swing.
    this.#facing = this.#aimAngle(aim) ?? this.#facing;
    this.#slashTime = 0;
    this.#slashHits = hits;
    this.#tracker.begin();
    // Twin Fang: a real cut (not the draw-cut's follow-through) is echoed.
    if (hits && this.#echoReach > 0) {
      this.#echo.start();
      this.#echoTracker.begin();
    }
  }

  /** The iai: one blink along the facing, stopped by walls, then a follow-through swing. */
  #releaseDrawCut(constrain) {
    if (!this.#drawCutCooldown.tryUse()) return;
    const { distance, step } = this.#tuning.drawCut;
    const from = { x: this.position.x, z: this.position.z };
    const stepX = Math.sin(this.#facing) * step;
    const stepZ = Math.cos(this.#facing) * step;
    for (let travelled = 0; travelled < distance; travelled += step) {
      const beforeX = this.position.x;
      const beforeZ = this.position.z;
      this.position.x += stepX;
      this.position.z += stepZ;
      constrain(this.position, this.#tuning.radius);
      if (Math.hypot(this.position.x - beforeX, this.position.z - beforeZ) < step * BLOCKED_STEP_SHARE) break;
    }
    this.#drawCut = { from, to: { x: this.position.x, z: this.position.z } };
    this.#finishTime = 0;
  }

  /** Dashes the way the stick points, or straight ahead when it is centred. Not mid-swing. */
  #startDash({ moveX, moveZ }) {
    if (this.isSlashing || this.isFinishing || !this.#dash.tryStart()) return;
    this.#charge.cancel();
    const moving = moveX !== 0 || moveZ !== 0;
    this.#dashX = moving ? moveX : Math.sin(this.#facing);
    this.#dashZ = moving ? moveZ : Math.cos(this.#facing);
    const length = Math.hypot(this.#dashX, this.#dashZ);
    this.#dashX /= length;
    this.#dashZ /= length;
    this.#facing = Math.atan2(this.#dashX, this.#dashZ);
    this.#dashTracker.begin();
  }

  #dashMove(dt, constrain) {
    const { speed } = this.#tuning.dash;
    this.position.x += this.#dashX * speed * dt;
    this.position.z += this.#dashZ * speed * dt;
    constrain(this.position, this.#tuning.radius);
    return speed;
  }

  #move(dt, { moveX, moveZ, run }, constrain) {
    if (moveX === 0 && moveZ === 0) return 0;
    const tuning = this.#tuning;
    let speed = run ? tuning.runSpeed : tuning.speed;
    if (this.isCharging) speed *= tuning.stanceMoveFactor;
    else if (this.isSlashing) speed *= tuning.slashMoveFactor;
    this.position.x += moveX * speed * dt;
    this.position.z += moveZ * speed * dt;
    constrain(this.position, tuning.radius);
    return speed;
  }

  #turnToward(dt, { moveX, moveZ }) {
    if (moveX === 0 && moveZ === 0) return;
    this.#facing = turnTowards(this.#facing, Math.atan2(moveX, moveZ), TURN_RADIANS_PER_SECOND * dt);
  }

  #animate(dt, speed) {
    if (this.#finishTime !== null) {
      this.#finishTime += dt;
      const progress = this.#finishTime / this.#tuning.drawCut.finishSeconds;
      if (progress < 1) {
        this.#model.animate(dt, 0, 'finish', progress);
        return;
      }
      this.#finishTime = null;
    }
    if (this.isCharging) {
      this.#model.animate(dt, 0, 'stance', this.#charge.progress);
      return;
    }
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
