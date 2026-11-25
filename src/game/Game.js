import { chooseQuality } from '../render/quality.js';

const State = Object.freeze({ TITLE: 'title', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' });
const START_POSITION = Object.freeze({ x: 0, z: 2 });
const HITSTOP_SECONDS = 0.06;
const GAME_OVER_DELAY_SECONDS = 1.2;
const SHAKE = Object.freeze({ hurtEnemy: 0.15, killEnemy: 0.3, hurtPlayer: 0.45 });
const STANDING_STILL = Object.freeze({ moveX: 0, moveZ: 0, slash: false, aimAt: null });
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
    this.#scenery = deps.scenery;
    this.#hud = deps.hud;
    this.#screens = deps.screens;
    this.#arrows = deps.arrows;
    this.#timestep = deps.timestep;
    this.#createBattle = deps.createBattle;
    this.#isTouch = deps.isTouch;

    this.#player.place(START_POSITION.x, START_POSITION.z);
    this.#cameraRig.startIntro();
    this.#screens.showTitle();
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
    const zoom = this.#input.consumeZoom();
    if (zoom !== 0) this.#cameraRig.zoom(zoom);

    if (this.#state === State.TITLE) this.#updateTitle(dt);
    else if (this.#state === State.PLAYING) this.#updatePlaying(dt);
    else if (this.#state === State.PAUSED) this.#updatePaused();
    else this.#updateOver(dt);

    // The world keeps moving on every screen, paused included: wind does not wait.
    this.#scenery.update(dt);
    this.#cameraRig.update(dt, this.#player.position);
    this.#hud.render(this.#player.health, this.#battle?.wave ?? 0);
    this.#ascii.render(this.#scene, this.#camera);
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
    this.#screens.showGameOver(this.#stats, () => {
      if (this.#state === State.OVER) this.#startRun();
    });
  }

  #simulate(dt) {
    const step = this.#timestep.stepSeconds;
    for (let steps = this.#timestep.advance(dt); steps > 0; steps--) {
      if (this.#hitstop > 0) {
        this.#hitstop -= step;
        continue;
      }
      this.#battle.update(step);
      this.#sparks.update(step);
    }
  }

  #startRun() {
    this.#input.drain();
    this.#pool.releaseAll();
    this.#player.place(START_POSITION.x, START_POSITION.z);
    this.#timestep.reset();
    this.#hitstop = 0;
    this.#gameOverShown = false;
    this.#battle = this.#createBattle(this.#battleEvents());
    this.#state = State.PLAYING;
    this.#screens.hide();
    this.#hud.show(true);
  }

  #battleEvents() {
    return {
      onWaveStart: (wave) => this.#screens.showWaveBanner(wave),
      onEnemyHit: (position, killed) => {
        this.#sparks.burst(position);
        this.#cameraRig.shake(killed ? SHAKE.killEnemy : SHAKE.hurtEnemy);
        if (killed) this.#hitstop = HITSTOP_SECONDS;
      },
      onPlayerHit: (position) => {
        this.#sparks.burst(position);
        this.#cameraRig.shake(SHAKE.hurtPlayer);
      },
      onPlayerDefeated: (stats) => {
        this.#state = State.OVER;
        this.#stats = stats;
        this.#gameOverIn = GAME_OVER_DELAY_SECONDS;
        this.#arrows.hideAll();
        this.#input.drain();
      },
    };
  }
}
