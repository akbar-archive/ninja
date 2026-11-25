import { chooseQuality } from '../render/quality.js';
import { START } from '../world/layout.js';

const State = Object.freeze({ TITLE: 'title', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' });
// Kills freeze the action briefly, longer as a combo builds; taking a hit freezes it too.
const HITSTOP = Object.freeze({ kill: 0.06, perCombo: 0.012, maxCombo: 6, playerHit: 0.1 });
// Every few chained kills the fight drops into slow motion for a moment.
const SLOW_MOTION = Object.freeze({ everyCombo: 5, scale: 0.3, seconds: 0.6 });
const GAME_OVER_DELAY_SECONDS = 1.2;
const SHAKE = Object.freeze({ hurtEnemy: 0.15, killEnemy: 0.3, hurtPlayer: 0.45 });
// Each kill punches the camera in a little, harder as the combo grows.
const PUNCH = Object.freeze({ kill: 0.05, perCombo: 0.015, maxCombo: 6 });
// Plain hits ring the ground faintly; kills ring it bright.
const RING_STRENGTH = Object.freeze({ hurt: 0.45, kill: 1 });
const STANDING_STILL = Object.freeze({ moveX: 0, moveZ: 0, slash: false, dash: false });
const NO_CONSTRAINT = () => {};

/**
 * The game's lifecycle: title -> playing <-> paused -> over -> playing.
 * The platform (main.js) drives it through frame(), resize() and pause().
 */
export class Game {
  #ascii;
  #scene;
  #camera;
  #cameraRig;
  #input;
  #player;
  #pool;
  #sparks;
  #gibs;
  #rings;
  #stains;
  #miniMap;
  #seeThrough;
  #factory;
  #audio;
  #combo;
  #bestScore;
  #scenery;
  #hud;
  #screens;
  #arrows;
  #timestep;
  #createBattle;
  #isTouch;
  #state = State.TITLE;
  #battle = null;
  #hitstop = 0;
  #slowMotionLeft = 0;
  #clock = 0;
  #gameOverIn = 0;
  #gameOverShown = false;
  #stats = null;

  constructor(deps) {
    this.#ascii = deps.ascii;
    this.#scene = deps.scene;
    this.#camera = deps.camera;
    this.#cameraRig = deps.cameraRig;
    this.#input = deps.input;
    this.#player = deps.player;
    this.#pool = deps.pool;
    this.#sparks = deps.sparks;
    this.#gibs = deps.gibs;
    this.#rings = deps.rings;
    this.#stains = deps.stains;
    this.#miniMap = deps.miniMap;
    this.#seeThrough = deps.seeThrough;
    this.#factory = deps.factory;
    this.#audio = deps.audio;
    this.#combo = deps.combo;
    this.#bestScore = deps.bestScore;
    this.#scenery = deps.scenery;
    this.#hud = deps.hud;
    this.#screens = deps.screens;
    this.#arrows = deps.arrows;
    this.#timestep = deps.timestep;
    this.#createBattle = deps.createBattle;
    this.#isTouch = deps.isTouch;

    this.#player.place(START.x, START.z);
    this.#cameraRig.startIntro();
    this.#screens.showTitle(this.#bestScore.best);
  }

  resize({ width, height, devicePixelRatio }) {
    this.#ascii.configure(chooseQuality({ isTouch: this.#isTouch, width, height, devicePixelRatio }), width, height);
    this.#cameraRig.setAspect(width / height);
    this.#screens.setRotateHint(this.#isTouch && height > width);
  }

  pause() {
    if (this.#state !== State.PLAYING) return;
    this.#state = State.PAUSED;
    this.#input.drain();
    this.#arrows.hideAll();
    this.#screens.showPause();
  }

  frame(dt) {
    this.#clock += dt;
    const zoom = this.#input.consumeZoom();
    if (zoom !== 0) this.#cameraRig.zoom(zoom);
    if (this.#input.consumeMute()) this.#audio.toggleMute();

    if (this.#state === State.TITLE) this.#updateTitle(dt);
    else if (this.#state === State.PLAYING) this.#updatePlaying(dt);
    else if (this.#state === State.PAUSED) this.#updatePaused();
    else this.#updateOver(dt);

    // The world keeps moving on every screen, paused included: wind does not wait.
    this.#scenery.update(dt);
    this.#cameraRig.update(dt, this.#player.position);
    this.#seeThrough.update(dt, this.#player, this.#pool.all);
    this.#hud.render(this.#player.health, this.#battle?.wave ?? 0);
    this.#ascii.render(this.#scene, this.#camera, this.#clock);
  }

  #updateTitle(dt) {
    this.#player.update(dt, STANDING_STILL, NO_CONSTRAINT);
    if (this.#input.consumeStart()) this.#startRun();
  }

  #updatePlaying(dt) {
    if (this.#input.consumePause()) {
      this.pause();
      return;
    }
    this.#simulate(dt);
    this.#arrows.update(this.#pool.all);
    this.#miniMap.update(dt, this.#player, this.#pool.all);
  }

  #updatePaused() {
    if (!this.#input.consumeStart()) return;
    this.#input.drain();
    this.#timestep.reset();
    this.#state = State.PLAYING;
    this.#screens.hide();
  }

  #updateOver(dt) {
    this.#simulate(dt);
    if (this.#gameOverShown) {
      if (this.#input.consumeStart()) this.#startRun();
      return;
    }
    this.#gameOverIn -= dt;
    if (this.#gameOverIn > 0) return;
    this.#gameOverShown = true;
    // Presses made while the samurai was falling must not skip the results.
    this.#input.drain();
    const isNewBest = this.#bestScore.submit(this.#stats);
    this.#screens.showGameOver(this.#stats, { isNewBest, best: this.#bestScore.best }, () => {
      if (this.#state === State.OVER) this.#startRun();
    });
  }

  #simulate(dt) {
    const step = this.#timestep.stepSeconds;
    this.#slowMotionLeft = Math.max(0, this.#slowMotionLeft - dt);
    const scaled = this.#slowMotionLeft > 0 ? dt * SLOW_MOTION.scale : dt;
    for (let steps = this.#timestep.advance(scaled); steps > 0; steps--) {
      if (this.#hitstop > 0) {
        this.#hitstop -= step;
        continue;
      }
      this.#battle.update(step);
      this.#sparks.update(step);
      this.#gibs.update(step);
      this.#rings.update(step);
      this.#stains.update(step);
    }
  }

  #startRun() {
    this.#input.drain();
    this.#pool.releaseAll();
    this.#player.place(START.x, START.z);
    this.#timestep.reset();
    this.#hitstop = 0;
    this.#slowMotionLeft = 0;
    this.#gameOverShown = false;
    this.#combo.hide();
    this.#stains.clear();
    this.#miniMap.show(true);
    this.#battle = this.#createBattle(this.#battleEvents());
    this.#state = State.PLAYING;
    this.#screens.hide();
    this.#hud.show(true);
  }

  #battleEvents() {
    return {
      onWaveStart: (wave) => {
        this.#screens.showWaveBanner(wave);
        this.#audio.waveStart();
      },
      onSlash: () => this.#audio.slash(),
      onDash: () => this.#audio.dash(),
      onEnemyHit: (enemy, killed) => this.#onEnemyHit(enemy, killed),
      onCombo: (count) => this.#onCombo(count),
      onPlayerHit: (position) => {
        this.#sparks.burst(position);
        this.#cameraRig.shake(SHAKE.hurtPlayer);
        this.#hitstop = HITSTOP.playerHit;
        this.#audio.playerHit();
      },
      onPlayerDefeated: (stats) => {
        this.#audio.defeat();
        this.#state = State.OVER;
        this.#stats = stats;
        this.#gameOverIn = GAME_OVER_DELAY_SECONDS;
        this.#arrows.hideAll();
        this.#input.drain();
      },
    };
  }
  #onEnemyHit(enemy, killed) {
    const { position } = enemy;
    const cut = this.#cutDirection(position);
    this.#sparks.burst(position, cut);
    this.#rings.burst(position, killed ? RING_STRENGTH.kill : RING_STRENGTH.hurt);
    this.#cameraRig.shake(killed ? SHAKE.killEnemy : SHAKE.hurtEnemy);
    this.#audio.enemyHit(killed);
    if (!killed) return;
    this.#gibs.burst(position, cut, this.#factory.chunkColorsOf(enemy.kind));
    this.#stains.mark(position, cut);
  }

  #onCombo(count) {
    this.#hitstop = HITSTOP.kill + HITSTOP.perCombo * Math.min(count - 1, HITSTOP.maxCombo);
    this.#cameraRig.punch(PUNCH.kill + PUNCH.perCombo * Math.min(count - 1, PUNCH.maxCombo));
    this.#combo.show(count);
    if (count < 2) return;
    this.#audio.combo(count);
    if (count % SLOW_MOTION.everyCombo === 0) this.#slowMotionLeft = SLOW_MOTION.seconds;
  }

  /** The blade travels from the samurai through the enemy; the halves fly that way. */
  #cutDirection(position) {
    const from = this.#player.position;
    const x = position.x - from.x;
    const z = position.z - from.z;
    const length = Math.hypot(x, z);
    return length > 0 ? { x: x / length, z: z / length } : { x: 0, z: 1 };
  }
}
