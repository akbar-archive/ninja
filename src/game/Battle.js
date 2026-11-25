import { constrainCircle } from '../rules/collision.js';
import { Combo } from '../rules/Combo.js';
import { distanceToSegment } from '../rules/geometry.js';
import { pickSpawnPoint } from '../rules/spawn.js';
import { COMBO_WINDOW_SECONDS, PLAYER, SPAWN } from '../rules/tuning.js';
import { WaveDirector } from '../rules/WaveDirector.js';
import { BOUNDS, OBSTACLES } from '../world/layout.js';

// Whirlwind survivors stagger after being thrown back.
const KNOCKBACK_STAGGER_SECONDS = 0.35;
// Caught by a draw-cut: frozen until the split (with margin), never acting in between.
const DOOMED_HOLD_MARGIN_SECONDS = 1;

const constrainToCourtyard = (point, radius) => constrainCircle(point, radius, BOUNDS, OBSTACLES);

/**
 * One run of the game: the waves, the samurai's intent, and who hits whom.
 * Presentation (sparks, chunks, sound, shake, banners) is left to `events`.
 */
export class Battle {
  #player;
  #pool;
  #input;
  #cameraRig;
  #random;
  #events;
  #director;
  #defeated = 0;
  #defeatReported = false;
  #alive = [];
  #combo = new Combo(COMBO_WINDOW_SECONDS);
  #intent = {
    moveX: 0, moveZ: 0, slash: false, slashHeld: false, dash: false, dashHeld: false, run: false, aim: null,
  };
  #aimPoint = { x: 0, z: 0 };
  // Enemies a draw-cut passed through, waiting to fall apart together: [{enemy, life}].
  #doomed = [];
  #splitIn = 0;

  /**
   * @param {{onWaveStart(wave:number), onSlash(), onDash(), onWhirl(position), onDrawCut(cut:{from, to}),
   *          onDrawCutSplit(count:number), onEnemyHit(enemy, killed:boolean), onCombo(count:number),
   *          onPlayerHit(position), onPlayerDefeated(stats:{wave:number, defeated:number})}} events
   */
  constructor({ player, pool, input, cameraRig, random, events }) {
    this.#player = player;
    this.#pool = pool;
    this.#input = input;
    this.#cameraRig = cameraRig;
    this.#random = random;
    this.#events = events;
    this.#director = new WaveDirector({
      random,
      events: {
        onWaveStart: (wave) => events.onWaveStart(wave),
        onWaveCleared: () => player.heal(1),
        onSpawn: (kind, difficulty) => this.#spawn(kind, difficulty),
      },
    });
  }

  get wave() { return this.#director.wave; }
  get defeated() { return this.#defeated; }

  update(dt) {
    this.#collectAlive();
    this.#director.update(dt, this.#alive.length);
    this.#combo.update(dt);
    this.#updatePlayer(dt);
    this.#resolvePlayerStrikes();
    this.#resolveSplit(dt);

    for (const enemy of this.#pool.all) {
      if (enemy.update(dt, this.#player, constrainToCourtyard)) this.#events.onPlayerHit(this.#player.position);
    }
    this.#separateBodies();

    if (!this.#player.isAlive && !this.#defeatReported) {
      this.#defeatReported = true;
      this.#events.onPlayerDefeated({ wave: this.wave, defeated: this.#defeated });
    }
  }

  /** Reports the moments a move begins, for sound and effects. */
  #updatePlayer(dt) {
    const player = this.#player;
    const wasSlashing = player.isSlashing;
    const wasDashing = player.isDashing;
    const wasWhirling = player.isWhirling;
    player.update(dt, this.#readIntent(), constrainToCourtyard);
    const cut = player.takeDrawCut();
    if (cut) this.#doom(cut);
    else if (player.isSlashing && !wasSlashing) this.#events.onSlash();
    if (player.isDashing && !wasDashing) this.#events.onDash();
    if (player.isWhirling && !wasWhirling) this.#events.onWhirl(player.position);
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
    // No aim assist: the slash goes where the samurai faces, so turning to meet a threat is the player's job.
    intent.dash = this.#input.consumeDash();
    intent.run = this.#input.isRunHeld();
    intent.dashHeld = this.#input.isDashHeld();
    const screen = this.#input.aimScreen();
    intent.aim = screen ? this.#cameraRig.groundPointAt(screen, this.#aimPoint) : null;
    return intent;
  }

  #resolvePlayerStrikes() {
    for (const enemy of this.#alive) {
      if (!this.#player.tryStrike(enemy)) continue;
      const result = enemy.takeHit();
      if (result === 'ignored') continue;
      if (result === 'killed') this.#reportKill(enemy);
      else this.#events.onEnemyHit(enemy, false);
      if (result === 'hurt' && this.#player.isWhirling) this.#throwBack(enemy);
    }
  }

  #reportKill(enemy) {
    this.#events.onEnemyHit(enemy, true);
    this.#defeated++;
    this.#events.onCombo(this.#combo.registerKill());
  }

  #throwBack(enemy) {
    const dx = enemy.position.x - this.#player.position.x;
    const dz = enemy.position.z - this.#player.position.z;
    const length = Math.hypot(dx, dz) || 1;
    enemy.knockBack(dx / length, dz / length, PLAYER.whirl.knockback, KNOCKBACK_STAGGER_SECONDS);
  }

  /** Nudges overlapping enemies apart and off the samurai, so crowds spread instead of stacking. */
  #separateBodies() {
    const alive = this.#alive;
    for (let i = 0; i < alive.length; i++) {
      if (!alive[i].isAlive) continue;
      for (let j = i + 1; j < alive.length; j++) {
        if (alive[j].isAlive) pushApart(alive[i].position, alive[j].position, alive[i].radius + alive[j].radius, 0.5);
      }
      pushApart(this.#player.position, alive[i].position, PLAYER.radius + alive[i].radius, 1);
    }
  }
}

/** Moves `b` (and `a` by the remaining share) so the two centres are at least `minDistance` apart. */
function pushApart(a, b, minDistance, shareForB) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= minDistance || distance === 0) return;
  const overlap = minDistance - distance;
  const nx = dx / distance;
  const nz = dz / distance;
  b.x += nx * overlap * shareForB;
  b.z += nz * overlap * shareForB;
  a.x -= nx * overlap * (1 - shareForB);
  a.z -= nz * overlap * (1 - shareForB);
}
