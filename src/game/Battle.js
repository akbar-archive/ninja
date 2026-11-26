import { constrainCircle, isBlocked, pushApart } from '../rules/collision.js';
import { Combo } from '../rules/Combo.js';
import { CrimsonWave } from '../rules/CrimsonWave.js';
import { FlyingArrows } from '../rules/FlyingArrows.js';
import { GhostTrail } from '../rules/GhostTrail.js';
import { comboEarnsHeart, drawCutEarnsHeart, killEarnsHeart } from '../rules/heartRewards.js';
import { distanceToSegment } from '../rules/geometry.js';
import { RunStats, summaryLines } from '../rules/RunStats.js';
import { pickSpawnPoint } from '../rules/spawn.js';
import { ARROW, COMBO_WINDOW_SECONDS, CRIMSON_WAVE, GHOST_TRAIL, PLAYER, SPAWN } from '../rules/tuning.js';
import { WaveDirector } from '../rules/WaveDirector.js';
import { BOUNDS, OBSTACLES } from '../world/layout.js';

// Enemies share an overlap equally. Against the ninja they hold their ground: he stops against a body
// instead of shoving it (walking or dashing into a troll used to send it sliding back).
const ENEMY_SHARE = Object.freeze({ withEnemy: 0.5, withNinja: 0 });
// Caught by a draw-cut: frozen until the split (with margin), never acting in between.
const DOOMED_HOLD_MARGIN_SECONDS = 1;

const constrainToCourtyard = (point, radius) => constrainCircle(point, radius, BOUNDS, OBSTACLES);
const arrowBlocked = (point) => isBlocked(point, BOUNDS, OBSTACLES);
// An arrow strikes him when it comes this close to his centre.
const ARROW_HITS_WITHIN = PLAYER.radius + ARROW.radius;

/**
 * One run of the game: the waves, the ninja's intent, and who hits whom.
 * Presentation (sparks, chunks, sound, shake, banners) is left to `events`.
 */
export class Battle {
  #player;
  #pool;
  #input;
  #cameraRig;
  #random;
  #powers;
  #events;
  #director;
  #defeated = 0;
  #defeatReported = false;
  #alive = [];
  #slamPoint = { x: 0, y: 0, z: 0 };
  // Filled by each enemy's takeMoment.
  #moment = { x: 0, z: 0, toX: 0, toZ: 0, dirX: 0, dirZ: 0, count: 0 };
  #arrows = new FlyingArrows(ARROW);
  #combo = new Combo(COMBO_WINDOW_SECONDS);
  #runStats = new RunStats();
  #ghostTrail = new GhostTrail(GHOST_TRAIL);
  #crimsonWave = new CrimsonWave(CRIMSON_WAVE);
  // Who the running Crimson Wave already cut (and who the draw-cut itself doomed), so each is cut once.
  #waveStruck = new Set();
  #waveDirection = { x: 0, z: 0 };
  #intent = {
    moveX: 0, moveZ: 0, slash: false, slashHeld: false, dash: false, run: false, aim: null,
  };
  #aimPoint = { x: 0, z: 0 };
  // Enemies a draw-cut passed through, waiting to fall apart together: [{enemy, life}].
  #doomed = [];
  #splitIn = 0;

  /**
   * @param {import('../rules/Powers.js').Powers} powers the run's powers (Blood Edge heals on kills)
   * @param {{onWaveStart(wave:number), onWaveCleared(wave:number), onSlash(), onDash(), onDrawCut(cut:{from, to}),
   *          onDrawCutSplit(count:number), onGhostBurst(at, radius:number), onCrimsonWave(from, to), onEnemyHit(enemy, killed:boolean), onCombo(count:number), onHeartEarned(),
   *          onPlayerHit(position), onEnemySlam(at),
   *          onArrowLoosed(at), onArrowCut(at), onArrowBroke(at),
   *          onPlayerDefeated(stats:{wave:number, defeated:number, summary:string[]})}} events
   */
  constructor({ player, pool, input, cameraRig, random, powers, events }) {
    this.#player = player;
    this.#pool = pool;
    this.#input = input;
    this.#cameraRig = cameraRig;
    this.#random = random;
    this.#powers = powers;
    this.#events = events;
    this.#director = new WaveDirector({
      random,
      events: {
        onWaveStart: (wave) => events.onWaveStart(wave),
        // Clearing a wave no longer heals (hearts are earned, heartRewards.js): it offers a power instead.
        onWaveCleared: (wave) => events.onWaveCleared(wave),
        onSpawn: (kind, difficulty) => this.#spawn(kind, difficulty),
      },
    });
  }

  get wave() { return this.#director.wave; }
  get defeated() { return this.#defeated; }
  /** The archers' arrows (FlyingArrows), for drawing. */
  get arrows() { return this.#arrows; }

  update(dt) {
    this.#collectAlive();
    this.#director.update(dt, this.#alive.length);
    this.#combo.update(dt);
    if (this.#player.isAlive) this.#runStats.update(dt);
    this.#updatePlayer(dt);
    this.#resolvePlayerStrikes();
    this.#resolveGhosts(dt);
    this.#resolveWave(dt);
    this.#resolveSplit(dt);

    for (const enemy of this.#pool.all) {
      if (enemy.update(dt, this.#player, constrainToCourtyard)) this.#events.onPlayerHit(this.#player.position);
      const moment = this.#moment;
      for (let name = enemy.takeMoment(moment); name; name = enemy.takeMoment(moment)) this.#onMoment(name, moment);
    }
    this.#resolveArrows(dt);
    this.#separateBodies();

    if (!this.#player.isAlive && !this.#defeatReported) {
      this.#defeatReported = true;
      this.#events.onPlayerDefeated({
        wave: this.wave, defeated: this.#defeated, summary: summaryLines(this.#runStats.best, this.#powers.taken),
      });
    }
  }

  /** Reports the moments a move begins, for sound and effects. */
  #updatePlayer(dt) {
    const player = this.#player;
    const wasSlashing = player.isSlashing;
    const wasDashing = player.isDashing;
    player.update(dt, this.#readIntent(), constrainToCourtyard);
    const cut = player.takeDrawCut();
    if (cut) this.#doom(cut);
    else if (player.isSlashing && !wasSlashing) this.#events.onSlash();
    if (player.isDashing && !wasDashing) this.#events.onDash();
  }

  /** Everyone the draw-cut passed through freezes; they fall apart together a moment later. */
  #doom(cut) {
    const { halfWidth, splitDelaySeconds } = PLAYER.drawCut;
    this.#collectAlive();
    for (const enemy of this.#alive) {
      if (distanceToSegment(enemy.position, cut.from, cut.to) > halfWidth + enemy.radius) continue;
      enemy.hold(splitDelaySeconds + DOOMED_HOLD_MARGIN_SECONDS);
      this.#doomed.push({ enemy, life: enemy.life });
    }
    this.#splitIn = splitDelaySeconds;
    this.#events.onDrawCut(cut);
    this.#startWave(cut);
  }

  /** Crimson Wave: runs on from where he landed, the way he cut, past everyone the cut itself doomed. */
  #startWave({ from, to }) {
    const length = this.#powers.waveLength;
    if (length === 0) return;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const distance = Math.hypot(dx, dz);
    // A blink stopped at once by a wall has no direction of its own: the wave goes the way he faces.
    this.#waveDirection.x = distance > 0 ? dx / distance : Math.sin(this.#player.facing);
    this.#waveDirection.z = distance > 0 ? dz / distance : Math.cos(this.#player.facing);
    this.#waveStruck.clear();
    for (const { enemy } of this.#doomed) this.#waveStruck.add(enemy);
    this.#crimsonWave.start(to, this.#waveDirection, length);
  }

  #resolveWave(dt) {
    const segment = this.#crimsonWave.update(dt);
    if (!segment || !this.#player.isAlive) return;
    const reach = PLAYER.drawCut.halfWidth;
    for (const enemy of this.#alive) {
      if (this.#waveStruck.has(enemy) || distanceToSegment(enemy.position, segment.from, segment.to) > reach + enemy.radius) continue;
      this.#waveStruck.add(enemy);
      this.#hit(enemy);
    }
    this.#events.onCrimsonWave(segment.from, segment.to);
  }

  /** Ghost Trail: each ghost the dash left bursts into a ring that cuts whoever stands in it. */
  #resolveGhosts(dt) {
    const radius = this.#powers.ghostRadius;
    if (radius === 0) return;
    const player = this.#player;
    // Ghosts still waiting when he falls fade away uncut.
    if (!player.isAlive) {
      this.#ghostTrail.reset();
      return;
    }
    for (const burst of this.#ghostTrail.update(dt, player.position, player.isDashing)) {
      for (const enemy of this.#alive) {
        if (Math.hypot(enemy.position.x - burst.x, enemy.position.z - burst.z) <= radius + enemy.radius) this.#hit(enemy);
      }
      this.#events.onGhostBurst(burst, radius);
    }
  }

  /** Something an enemy did that the battle or the presentation must answer. */
  #onMoment(name, moment) {
    if (name === 'shot') this.#loose(moment);
    else if (name === 'slam') this.#events.onEnemySlam(this.#groundPoint(moment));
  }

  #groundPoint({ x, z }) {
    this.#slamPoint.x = x;
    this.#slamPoint.z = z;
    return this.#slamPoint;
  }

  #loose(shot) {
    this.#arrows.fire(shot);
    this.#events.onArrowLoosed(shot);
  }

  /** Arrows fly on: a wall breaks them, his slash cuts them, his body takes them (a dash lets them through). */
  #resolveArrows(dt) {
    for (const broken of this.#arrows.update(dt, arrowBlocked)) this.#events.onArrowBroke(broken);
    const player = this.#player;
    if (!player.isAlive) return;
    for (const arrow of this.#arrows.all) {
      if (!arrow.isFlying) continue;
      if (player.cutsArrow(arrow)) {
        this.#arrows.breakArrow(arrow);
        this.#events.onArrowCut(arrow);
      } else if (Math.hypot(arrow.x - player.position.x, arrow.z - player.position.z) <= ARROW_HITS_WITHIN && player.receiveHit()) {
        this.#arrows.breakArrow(arrow);
        this.#events.onPlayerHit(player.position);
      }
    }
  }

  #resolveSplit(dt) {
    if (this.#splitIn <= 0) return;
    this.#splitIn -= dt;
    if (this.#splitIn > 0) return;
    let fallen = 0;
    for (const { enemy, life } of this.#doomed) {
      if (enemy.life !== life || enemy.cutDown() !== 'killed') continue;
      fallen++;
      this.#reportKill(enemy);
    }
    this.#doomed.length = 0;
    this.#events.onDrawCutSplit(fallen);
    this.#runStats.recordDrawCut(fallen);
    if (drawCutEarnsHeart(fallen)) this.#earnHeart();
  }

  #spawn(kind, difficulty) {
    const point = pickSpawnPoint({ random: this.#random, bounds: BOUNDS, avoid: this.#player.position, ...SPAWN });
    this.#pool.acquire(kind).spawn(point, difficulty);
  }

  #collectAlive() {
    this.#alive.length = 0;
    for (const enemy of this.#pool.all) if (enemy.isAlive) this.#alive.push(enemy);
  }

  #readIntent() {
    const axis = this.#input.moveAxis();
    const { forward, right } = this.#cameraRig.groundBasis();
    const intent = this.#intent;
    intent.moveX = forward.x * axis.y + right.x * axis.x;
    intent.moveZ = forward.z * axis.y + right.z * axis.x;
    intent.slash = this.#input.consumeSlash();
    intent.slashHeld = this.#input.isSlashHeld();
    // No aim assist: the slash goes where the ninja faces, so turning to meet a threat is the player's job.
    intent.dash = this.#input.consumeDash();
    intent.run = this.#input.isRunHeld();
    const screen = this.#input.aimScreen();
    intent.aim = screen ? this.#cameraRig.groundPointAt(screen, this.#aimPoint) : null;
    return intent;
  }

  /** The slash, plus the powers that cut on their own: Twin Fang's echo and Phantom Dash. */
  #resolvePlayerStrikes() {
    const player = this.#player;
    for (const enemy of this.#alive) {
      if (player.tryStrike(enemy) || player.tryEchoStrike(enemy)) this.#hit(enemy);
      if (!player.tryDashCut(enemy, this.#powers.dashCuts(enemy.kind))) continue;
      if (this.#hit(enemy) && this.#powers.dashKillRefunds) player.refundDash();
    }
  }

  /** One ordinary hit. @returns {boolean} whether it killed */
  #hit(enemy) {
    const result = enemy.takeHit();
    if (result === 'killed') this.#reportKill(enemy);
    else if (result === 'hurt') this.#events.onEnemyHit(enemy, false);
    return result === 'killed';
  }

  #reportKill(enemy) {
    this.#events.onEnemyHit(enemy, true);
    this.#defeated++;
    const chain = this.#combo.registerKill();
    this.#runStats.recordCombo(chain);
    this.#events.onCombo(chain);
    if (comboEarnsHeart(chain) || killEarnsHeart(this.#random(), this.#powers.healChance)) this.#earnHeart();
  }

  #earnHeart() {
    const health = this.#player.health;
    if (health.isDead || health.current === health.max) return;
    this.#player.heal(1);
    this.#events.onHeartEarned();
  }

  /** Nudges overlapping enemies apart so crowds spread instead of stacking, and keeps the ninja out of their bodies. */
  #separateBodies() {
    const alive = this.#alive;
    for (let i = 0; i < alive.length; i++) {
      if (!alive[i].isAlive) continue;
      for (let j = i + 1; j < alive.length; j++) {
        if (alive[j].isAlive) pushApart(alive[i].position, alive[j].position, alive[i].radius + alive[j].radius, ENEMY_SHARE.withEnemy);
      }
      pushApart(this.#player.position, alive[i].position, PLAYER.radius + alive[i].radius, ENEMY_SHARE.withNinja);
    }
    // Giving way must not put him inside a wall.
    constrainToCourtyard(this.#player.position, PLAYER.radius);
  }
}
