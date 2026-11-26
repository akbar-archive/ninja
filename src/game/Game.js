import { ARROW_FLIGHT_HEIGHT } from '../render/ArrowMeshes.js';
import { chooseQuality } from '../render/quality.js';
import { isBossWave } from '../rules/difficulty.js';
import { Showcase } from './Showcase.js';
import { PLAYER } from '../rules/tuning.js';
import { START } from '../world/layout.js';

const State = Object.freeze({ TITLE: 'title', PLAYING: 'playing', PICKING: 'picking', PAUSED: 'paused', OVER: 'over' });
// Taking a hit freezes the action a moment. Kills do not: the freeze on every chained kill (longer as the combo
// grew) disturbed the user; the combo counter grows more dramatic instead (ComboDisplay).
const HITSTOP = Object.freeze({ playerHit: 0.1 });
// Slow motion is saved for the big moment: a draw-cut's line falling apart.
const SLOW_MOTION = Object.freeze({ scale: 0.3, seconds: 0.6 });
const GAME_OVER_DELAY_SECONDS = 1.2;
// Kills do not shake or punch the camera (the user: the combo counter says enough); a wounded troll still jolts it.
const SHAKE = Object.freeze({ hurtEnemy: 0.15, hurtPlayer: 0.45 });
// Plain hits ring the ground faintly; kills ring it bright.
const RING_STRENGTH = Object.freeze({ hurt: 0.45, kill: 1 });
// A troll's two-handed smash: a shockwave across the ground and a jolt, felt even far away.
const SLAM = Object.freeze({ ringStrength: 0.8, ringRadius: 4, shake: 0.3 });
const STANDING_STILL = Object.freeze({
  moveX: 0, moveZ: 0, slash: false, slashHeld: false, dash: false, run: false, aim: null,
});
// The world slows while the ninja holds the iai stance.
const STANCE_TIME_SCALE = 0.45;
// The release tears sparks off both sides of the path, and the air cracks where he leaves and lands.
// The draw-cut's path: sparks torn from both sides, rings at both ends, and a sheet of red mist left hanging.
const CUT_EFFECT = Object.freeze({
  sparkBursts: 7, endRingRadius: 3, endRingStrength: 0.9, mistHeight: 1.0, mistColor: 0xd01810, mistDots: 520,
});
// The moment a draw-cut's line falls apart.
// Ghost Trail's bursts ring the ground softly; Crimson Wave hangs red mist along its path as it runs.
const GHOST_RING_STRENGTH = 0.7;
const WAVE_MIST_DOTS_PER_UNIT = 60;
const SPLIT_EFFECT = Object.freeze({ shake: 0.6, punch: 0.18, hitstop: 0.14, ringRadius: 6 });
// The power pick after a wave: the village sinks into the stance's red gloom and crimson sparks gather into the
// blade; the pick tears a big ring across the ground with sparks all round and punches the camera in.
const PICK_EFFECT = Object.freeze({ gloom: 0.75, ringRadius: 7, sparkBursts: 8 });
// The boss: it arrives roaring with a ring and a jolt; its steps shake the ground the nearer they fall; its smash
// sends a red shockwave; its charge is shown as a red line of mist; every hit on it freezes the action a moment; and
// its fall is the biggest moment of all: slow motion, the widest ring, a long shake and a deep boom.
const BOSS_EFFECT = Object.freeze({
  arrivalRing: 8, arrivalShake: 0.5,
  stepShake: 0.12, stepFeltWithin: 22,
  smashRing: 3, smashShake: 0.45,
  // The smash's reach is drawn in red mist round where it will land, all through its wind-up.
  smashAimSegments: 24, smashAimDotsPerSegment: 14, smashAimHeight: 0.15,
  chargeMistHeight: 0.5, chargeMistColor: 0xff2010, chargeMistDotsPerUnit: 30, chargeShake: 0.3,
  summonRing: 4,
  hitstop: 0.06,
  fallRing: 11, fallShake: 0.9, fallPunch: 0.25, fallSlowMotionSeconds: 1.4,
});
const NO_CONSTRAINT = () => {};

/**
 * The game's lifecycle: title -> playing <-> paused -> over -> playing; after each wave, playing -> picking -> playing.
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
  #dust;
  #rings;
  #stains;
  #miniMap;
  #seeThrough;
  #drawCutLine;
  #chargeAura;
  #afterimages;
  #sparkAt = { x: 0, y: 0, z: 0 };
  #sideways = { x: 0, z: 0 };
  #factory;
  #audio;
  #combo;
  #bestScore;
  #hints;
  #scenery;
  #hud;
  #screens;
  #arrows;
  #arrowMeshes;
  #bossBar;
  #subSteps;
  #createBattle;
  #isTouch;
  #autoQuality;
  #settings;
  #menus;
  #showcase;
  #powers;
  #powerPick;
  #pickGloom = 0;
  #pickAura = 0;
  #screenSize = null;
  #state = State.TITLE;
  #battle = null;
  #hitstop = 0;
  #slowMotionLeft = 0;
  #gameOverIn = 0;
  #gameOverShown = false;
  #stats = null;
  #music;
  #musicMood = { wave: 0, boss: false, stance: false };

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
    this.#dust = deps.dust;
    this.#rings = deps.rings;
    this.#stains = deps.stains;
    this.#miniMap = deps.miniMap;
    this.#seeThrough = deps.seeThrough;
    this.#drawCutLine = deps.drawCutLine;
    this.#chargeAura = deps.chargeAura;
    this.#afterimages = deps.afterimages;
    this.#factory = deps.factory;
    this.#audio = deps.audio;
    this.#music = deps.music;
    this.#combo = deps.combo;
    this.#bestScore = deps.bestScore;
    this.#hints = deps.hints;
    this.#scenery = deps.scenery;
    this.#hud = deps.hud;
    this.#screens = deps.screens;
    this.#arrows = deps.arrows;
    this.#arrowMeshes = deps.arrowMeshes;
    this.#bossBar = deps.bossBar;
    this.#subSteps = deps.subSteps;
    this.#createBattle = deps.createBattle;
    this.#isTouch = deps.isTouch;
    this.#autoQuality = deps.autoQuality;
    this.#settings = deps.settings;
    this.#audio.setVolume(this.#settings.volumeShare);
    this.#menus = deps.createMenus((row) => this.#onSettingChanged(row));
    this.#showcase = new Showcase({
      createModel: (kind) => this.#factory.createEnemy(kind), basis: () => this.#cameraRig.groundBasis(),
      scene: this.#scene,
    });
    this.#powers = deps.powers;
    this.#powerPick = deps.createPowerPick({
      begin: () => this.#beginPick(),
      chosen: () => this.#onPowerChosen(),
      end: () => this.#endPick(),
    });

    this.#player.place(START.x, START.z);
    this.#cameraRig.startIntro();
    this.#menus.open('title', { best: this.#bestScore.best });
  }

  resize({ width, height, devicePixelRatio }) {
    this.#screenSize = { width, height, devicePixelRatio };
    this.#applyQuality();
    this.#cameraRig.setAspect(width / height);
    this.#screens.setRotateHint(this.#isTouch && height > width);
  }

  #applyQuality() {
    const { width, height } = this.#screenSize;
    const quality = chooseQuality({ ...this.#screenSize, isTouch: this.#isTouch, level: this.qualityLevel });
    this.#ascii.configure(quality, width, height);
    this.#scenery.setDetail(quality);
  }

  /** The render quality level in use: the one chosen in the pause menu, or AutoQuality's on Auto. */
  get qualityLevel() {
    return this.#settings.quality.level ?? this.#autoQuality.level;
  }

  #onSettingChanged(row) {
    if (row === 'volume') this.#audio.setVolume(this.#settings.volumeShare);
    else this.#applyQuality();
  }

  pause() {
    if (this.#state !== State.PLAYING) return;
    this.#state = State.PAUSED;
    this.#cameraRig.setPaused(true);
    this.#audio.setPaused(true);
    this.#input.drain();
    this.#arrows.hideAll();
    this.#menus.open('pause');
  }

  frame(dt) {
    const zoom = this.#input.consumeZoom();
    if (zoom !== 0) this.#cameraRig.zoom(zoom);
    if (this.#input.consumeMute()) this.#audio.toggleMute();

    if (this.#state === State.TITLE) this.#updateTitle(dt);
    else if (this.#state === State.PLAYING) this.#updatePlaying(dt);
    else if (this.#state === State.PICKING) this.#updatePicking(dt);
    else if (this.#state === State.PAUSED) this.#updatePaused();
    else this.#updateOver(dt);
    if (this.#battle) this.#arrowMeshes.show(this.#battle.arrows.all);

    // The Enemies page shows the selected enemy beside him (only on the title and pause menus).
    const browsing = this.#state === State.TITLE || this.#state === State.PAUSED;
    this.#showcase.update(dt, browsing ? this.#menus.showcase : null, this.#player.position);
    this.#updateStance(dt);
    this.#music.update(dt, this.#readMusicMood());
    // A dash leaves fading copies of the ninja along its path.
    this.#afterimages.update(dt, this.#state === State.PLAYING && this.#player.isDashing);
    // The world keeps moving on every screen, paused included: wind does not wait.
    this.#scenery.update(dt, this.#player, this.#pool.all);
    this.#cameraRig.update(dt, this.#player.position);
    this.#seeThrough.update(dt, this.#player, this.#pool.all);
    this.#hud.render(this.#player.health, this.#battle?.wave ?? 0);
    this.#ascii.render(this.#scene, this.#camera);
  }

  /** The title and the end of a run are calm; a run plays its wave's tension, a boss's unease and the stance's hush. */
  #readMusicMood() {
    const mood = this.#musicMood;
    const fighting = this.#battle !== null && this.#state !== State.TITLE && this.#state !== State.OVER;
    mood.wave = fighting ? this.#battle.wave : 0;
    mood.boss = fighting && this.#pool.all.some((enemy) => enemy.isAlive && enemy.kind === 'boss');
    mood.stance = this.#state === State.PLAYING && this.#player.isCharging;
    return mood;
  }

  /** While the iai charges, the night darkens and a line of light shows where the cut will go. */
  #updateStance(dt) {
    const player = this.#player;
    const charging = this.#state === State.PLAYING && player.isCharging;
    this.#scenery.setGloom(Math.max(charging ? player.chargeProgress : 0, this.#pickGloom));
    if (charging) this.#drawCutLine.aim(player.position, player.facing, player.drawCutDistance, player.chargeProgress);
    this.#drawCutLine.update(dt, charging);
    this.#chargeAura.update(dt, player.position, Math.max(charging ? player.chargeProgress : 0, this.#pickAura));
  }

  #updateTitle(dt) {
    this.#player.update(dt, STANDING_STILL, NO_CONSTRAINT);
    if (this.#menus.update() === 'play') this.#startRun();
  }

  #updatePlaying(dt) {
    if (this.#input.consumePause()) {
      this.pause();
      return;
    }
    // Judged only mid-run: the title and pause screens are calmer than a fight.
    // A quality chosen in the pause menu holds; only Auto steps down by itself.
    if (this.#settings.quality.level === null && this.#autoQuality.observe(dt)) this.#applyQuality();
    this.#simulate(dt);
    this.#arrows.update(this.#pool.all);
    this.#miniMap.update(dt, this.#player, this.#pool.all);
    this.#bossBar.update(dt, this.#pool.all);
  }

  #updatePicking(dt) {
    if (this.#powerPick.update()) this.#state = State.PLAYING;
  }

  #beginPick() {
    this.#pickGloom = PICK_EFFECT.gloom;
    this.#pickAura = 1;
    this.#cameraRig.setPaused(true);
    this.#arrows.hideAll();
    this.#combo.hide();
    this.#audio.waveStart();
  }

  #onPowerChosen() {
    // The gathered sparks rush into the ninja as the power takes hold.
    this.#pickAura = 0;
    const at = this.#player.position;
    this.#rings.burst(at, 1, PICK_EFFECT.ringRadius);
    for (let i = 0; i < PICK_EFFECT.sparkBursts; i++) {
      const angle = (i / PICK_EFFECT.sparkBursts) * Math.PI * 2;
      this.#sideways.x = Math.sin(angle);
      this.#sideways.z = Math.cos(angle);
      this.#sparks.burst(at, this.#sideways);
    }
    // No punch or shake (the user found the jolt like a bounce): the camera only eases back in, from the pick on.
    this.#cameraRig.setPaused(false);
    this.#audio.powerChosen();
  }

  #endPick() {
    this.#pickGloom = 0;
    this.#cameraRig.setPaused(false);
  }

  #updatePaused() {
    const action = this.#menus.update();
    if (action === 'quit') this.#goToTitle();
    if (action !== 'resume') return;
    this.#input.drain();
    this.#cameraRig.setPaused(false);
    this.#audio.setPaused(false);
    this.#state = State.PLAYING;
    this.#screens.hide();
  }

  /** Ends the run (Quit from pause, or Back to title after a fall): the village is calm again and the title is up. */
  #goToTitle() {
    this.#input.drain();
    this.#pool.releaseAll();
    this.#battle = null;
    this.#arrowMeshes.hideAll();
    this.#arrows.hideAll();
    this.#combo.hide();
    this.#bossBar.hide();
    this.#stains.clear();
    this.#miniMap.show(false);
    this.#hud.show(false);
    this.#player.place(START.x, START.z);
    this.#cameraRig.setPaused(false);
    this.#audio.setPaused(false);
    this.#cameraRig.startIntro();
    this.#state = State.TITLE;
    this.#menus.open('title', { best: this.#bestScore.best });
  }

  #updateOver(dt) {
    this.#simulate(dt);
    if (this.#gameOverShown) {
      const action = this.#menus.update();
      if (action === 'playAgain') this.#startRun();
      else if (action === 'title') this.#goToTitle();
      return;
    }
    this.#gameOverIn -= dt;
    if (this.#gameOverIn > 0) return;
    this.#gameOverShown = true;
    // Presses made while the ninja was falling must not skip the results.
    this.#input.drain();
    const isNewBest = this.#bestScore.submit(this.#stats);
    this.#menus.open('over', { stats: this.#stats, isNewBest, best: this.#bestScore.best });
  }

  #simulate(dt) {
    this.#slowMotionLeft = Math.max(0, this.#slowMotionLeft - dt);
    const slowMotion = this.#slowMotionLeft > 0 ? SLOW_MOTION.scale : 1;
    const subSteps = this.#subSteps;
    subSteps.split(dt * slowMotion * (this.#player.isCharging ? STANCE_TIME_SCALE : 1));
    const step = subSteps.stepSeconds;
    for (let steps = subSteps.count; steps > 0; steps--) {
      if (this.#hitstop > 0) {
        this.#hitstop -= step;
        continue;
      }
      this.#battle.update(step);
      this.#sparks.update(step);
      this.#gibs.update(step);
      this.#dust.update(step);
      this.#rings.update(step);
      this.#stains.update(step);
    }
  }

  #startRun() {
    this.#input.drain();
    this.#pool.releaseAll();
    // Every run starts at base: no powers.
    this.#powers.reset();
    this.#player.retune(this.#powers.playerTuning(PLAYER));
    this.#player.place(START.x, START.z);
    this.#hitstop = 0;
    this.#slowMotionLeft = 0;
    this.#gameOverShown = false;
    this.#combo.hide();
    this.#bossBar.hide();
    this.#stains.clear();
    this.#miniMap.show(true);
    this.#battle = this.#createBattle(this.#battleEvents());
    this.#state = State.PLAYING;
    this.#screens.hide();
    this.#hud.show(true);
  }

  #battleEvents() {
    return {
      // A wave can still clear after he fell (a draw-cut line falling late): no cards over a dead ninja.
      onWaveCleared: () => { if (this.#state === State.PLAYING && this.#powerPick.begin()) this.#state = State.PICKING; },
      onWaveStart: (wave) => {
        this.#screens.showWaveBanner(wave, isBossWave(wave));
        this.#audio.waveStart();
        const hint = this.#hints.forWave(wave);
        if (hint) this.#screens.showHint(hint);
      },
      onSlash: () => this.#audio.slash(),
      onDash: () => this.#audio.dash(),
      onFootstep: (ground) => this.#audio.footstep(ground),
      onDrawCut: (cut) => this.#onDrawCut(cut),
      onDrawCutSplit: (fallen) => this.#onDrawCutSplit(fallen),
      onGhostBurst: (at, radius) => this.#rings.burst(at, GHOST_RING_STRENGTH, radius),
      onCrimsonWave: (from, to) => {
        const dots = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.z - from.z) * WAVE_MIST_DOTS_PER_UNIT));
        this.#dust.mistAlong(from, to, CUT_EFFECT.mistHeight, CUT_EFFECT.mistColor, dots);
      },
      onHeartEarned: () => this.#audio.heartEarned(),
      onEnemyHit: (enemy, killed) => this.#onEnemyHit(enemy, killed),
      onCombo: (count) => this.#onCombo(count),
      onPlayerHit: (position) => {
        this.#sparks.burst(position);
        this.#cameraRig.shake(SHAKE.hurtPlayer);
        this.#hitstop = HITSTOP.playerHit;
        this.#audio.playerHit();
      },
      onArrowLoosed: () => this.#audio.arrowLoosed(),
      // A cut arrow bursts into sparks with a high tink; one breaking on a wall only sparks.
      onArrowCut: (arrow) => {
        this.#sparks.burst(this.#arrowPoint(arrow));
        this.#audio.arrowCut();
      },
      onArrowBroke: (arrow) => this.#sparks.burst(this.#arrowPoint(arrow)),
      onBossArrived: (at) => {
        this.#rings.burst(at, 1, BOSS_EFFECT.arrivalRing);
        this.#cameraRig.shake(BOSS_EFFECT.arrivalShake);
        this.#audio.bossRoar();
      },
      onBossStep: (at) => {
        const near = Math.max(0, 1 - Math.hypot(at.x - this.#player.position.x, at.z - this.#player.position.z) / BOSS_EFFECT.stepFeltWithin);
        if (near === 0) return;
        this.#cameraRig.shake(BOSS_EFFECT.stepShake * near);
        this.#audio.bossStep(near);
      },
      onBossSmashAim: (at, radius) => this.#showSmashReach(at, radius),
      onBossSmash: (at, radius, seconds) => {
        this.#rings.wave(at, radius, seconds);
        this.#rings.burst(at, 1, BOSS_EFFECT.smashRing);
        this.#cameraRig.shake(BOSS_EFFECT.smashShake);
        this.#audio.slam();
      },
      onBossChargeAim: (from, to) => {
        const dots = Math.round(Math.hypot(to.x - from.x, to.z - from.z) * BOSS_EFFECT.chargeMistDotsPerUnit);
        this.#dust.mistAlong(from, to, BOSS_EFFECT.chargeMistHeight, BOSS_EFFECT.chargeMistColor, dots);
        this.#audio.bossChargeAim();
      },
      onBossCharge: () => {
        this.#cameraRig.shake(BOSS_EFFECT.chargeShake);
        this.#audio.bossRoar();
      },
      onBossSummon: (at) => {
        this.#rings.burst(at, 1, BOSS_EFFECT.summonRing);
        this.#audio.bossRoar();
      },
      onEnemySlam: (at) => {
        this.#rings.burst(at, SLAM.ringStrength, SLAM.ringRadius);
        this.#cameraRig.shake(SLAM.shake);
        this.#audio.slam();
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
  #arrowPoint({ x, z }) {
    this.#sparkAt.x = x;
    this.#sparkAt.y = ARROW_FLIGHT_HEIGHT;
    this.#sparkAt.z = z;
    return this.#sparkAt;
  }

  #onEnemyHit(enemy, killed) {
    const { position } = enemy;
    const cut = this.#cutDirection(position);
    this.#sparks.burst(position, cut);
    this.#rings.burst(position, killed ? RING_STRENGTH.kill : RING_STRENGTH.hurt);
    if (!killed) this.#cameraRig.shake(SHAKE.hurtEnemy);
    this.#audio.enemyHit(killed);
    if (enemy.kind === 'boss') this.#onBossHit(position, killed);
    if (!killed) return;
    this.#gibs.burst(position, cut, this.#factory.bodyOf(enemy.kind));
    this.#stains.mark(position, cut);
  }

  /** A ring of red mist where the coming shockwave will reach: outside it he is safe. */
  #showSmashReach(at, radius) {
    const segments = BOSS_EFFECT.smashAimSegments;
    for (let i = 0; i < segments; i++) {
      const from = (i / segments) * Math.PI * 2;
      const to = ((i + 1) / segments) * Math.PI * 2;
      this.#sparkAt.x = at.x + Math.sin(from) * radius;
      this.#sparkAt.z = at.z + Math.cos(from) * radius;
      this.#sideways.x = at.x + Math.sin(to) * radius;
      this.#sideways.z = at.z + Math.cos(to) * radius;
      this.#dust.mistAlong(this.#sparkAt, this.#sideways, BOSS_EFFECT.smashAimHeight, BOSS_EFFECT.chargeMistColor,
        BOSS_EFFECT.smashAimDotsPerSegment);
    }
  }

  /** Every blow on the boss lands with weight; its fall stops time. */
  #onBossHit(position, killed) {
    this.#hitstop = Math.max(this.#hitstop, BOSS_EFFECT.hitstop);
    if (!killed) return;
    this.#rings.burst(position, 1, BOSS_EFFECT.fallRing);
    this.#cameraRig.shake(BOSS_EFFECT.fallShake);
    this.#cameraRig.punch(BOSS_EFFECT.fallPunch);
    this.#slowMotionLeft = Math.max(this.#slowMotionLeft, BOSS_EFFECT.fallSlowMotionSeconds);
    this.#audio.bossFall();
  }

  #onDrawCut(cut) {
    const { from, to } = cut;
    this.#drawCutLine.streak(cut);
    this.#dust.mistAlong(from, to, CUT_EFFECT.mistHeight, CUT_EFFECT.mistColor, CUT_EFFECT.mistDots);
    this.#audio.drawCut();
    this.#rings.burst(from, CUT_EFFECT.endRingStrength, CUT_EFFECT.endRingRadius);
    this.#rings.burst(to, CUT_EFFECT.endRingStrength, CUT_EFFECT.endRingRadius);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < CUT_EFFECT.sparkBursts; i++) {
      const t = (i + 0.5) / CUT_EFFECT.sparkBursts;
      // Alternate sides, so the path looks torn open rather than sprayed one way.
      const side = i % 2 === 0 ? 1 : -1;
      this.#sideways.x = (-dz / length) * side;
      this.#sideways.z = (dx / length) * side;
      this.#sparkAt.x = from.x + dx * t;
      this.#sparkAt.z = from.z + dz * t;
      this.#sparks.burst(this.#sparkAt, this.#sideways);
    }
  }

  #onDrawCutSplit(fallen) {
    if (fallen === 0) return;
    this.#audio.drawCutSplit();
    this.#rings.burst(this.#player.position, 1, SPLIT_EFFECT.ringRadius);
    this.#cameraRig.shake(SPLIT_EFFECT.shake);
    this.#cameraRig.punch(SPLIT_EFFECT.punch);
    this.#hitstop = Math.max(this.#hitstop, SPLIT_EFFECT.hitstop);
    this.#slowMotionLeft = this.#powers.slowMotionSeconds(SLOW_MOTION.seconds);
  }

  #onCombo(count) {
    this.#combo.show(count);
    // Focus: big chains slow time too, briefly.
    if (this.#powers.slowsOnCombo(count)) this.#slowMotionLeft = Math.max(this.#slowMotionLeft, this.#powers.comboSlowSeconds);
    if (count < 2) return;
    this.#audio.combo(count);
  }

  /** The blade travels from the ninja through the enemy; the halves fly that way. */
  #cutDirection(position) {
    const from = this.#player.position;
    const x = position.x - from.x;
    const z = position.z - from.z;
    const length = Math.hypot(x, z);
    return length > 0 ? { x: x / length, z: z / length } : { x: 0, z: 1 };
  }
}
