import { constrainCircle } from '../rules/collision.js';
import { Combo } from '../rules/Combo.js';
import { nearestWithin } from '../rules/geometry.js';
import { pickSpawnPoint } from '../rules/spawn.js';
import { COMBO_WINDOW_SECONDS, PLAYER, SPAWN } from '../rules/tuning.js';
import { WaveDirector } from '../rules/WaveDirector.js';
import { BOUNDS, OBSTACLES } from '../world/layout.js';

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
  #intent = { moveX: 0, moveZ: 0, slash: false, dash: false, aimAt: null };

  /**
   * @param {{onWaveStart(wave:number), onSlash(), onDash(), onEnemyHit(enemy, killed:boolean),
   *          onCombo(count:number), onPlayerHit(position), onPlayerDefeated(stats:{wave:number, defeated:number})}} events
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

    for (const enemy of this.#pool.all) {
      if (enemy.update(dt, this.#player, constrainToCourtyard)) this.#events.onPlayerHit(this.#player.position);
    }
    this.#separateBodies();

    if (!this.#player.isAlive && !this.#defeatReported) {
      this.#defeatReported = true;
      this.#events.onPlayerDefeated({ wave: this.wave, defeated: this.#defeated });
    }
  }

  /** Reports the moments a slash or dash begins, for sound and effects. */
  #updatePlayer(dt) {
    const player = this.#player;
    const wasSlashing = player.isSlashing;
    const wasDashing = player.isDashing;
    player.update(dt, this.#readIntent(), constrainToCourtyard);
    if (player.isSlashing && !wasSlashing) this.#events.onSlash();
    if (player.isDashing && !wasDashing) this.#events.onDash();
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
    intent.dash = this.#input.consumeDash();
    intent.aimAt = intent.slash
      ? nearestWithin(this.#player.position, this.#alive, PLAYER.aimAssistReach)?.position ?? null
      : null;
    return intent;
  }

  #resolvePlayerStrikes() {
    for (const enemy of this.#alive) {
      if (!this.#player.tryStrike(enemy)) continue;
      const result = enemy.takeHit();
      if (result === 'ignored') continue;
      const killed = result === 'killed';
      this.#events.onEnemyHit(enemy, killed);
      if (!killed) continue;
      this.#defeated++;
      this.#events.onCombo(this.#combo.registerKill());
    }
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
