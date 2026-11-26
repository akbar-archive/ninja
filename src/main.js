// Composition root: the only module that touches window/document to build and wire dependencies.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { EnemyPool } from './actors/EnemyPool.js';
import { Player } from './actors/Player.js';
import { GameAudio } from './audio/GameAudio.js';
import { Synth } from './audio/Synth.js';
import { Music } from './audio/Music.js';
import { MusicScore } from './rules/MusicScore.js';
import { BestScore } from './game/BestScore.js';
import { Menus } from './game/Menus.js';
import { Settings } from './game/Settings.js';
import { Hints } from './game/Hints.js';
import { PowerPick } from './game/PowerPick.js';
import { Battle } from './game/Battle.js';
import { Game } from './game/Game.js';
import { CombinedInput } from './input/CombinedInput.js';
import { KeyboardMouseInput } from './input/KeyboardMouseInput.js';
import { StickTracker } from './input/StickTracker.js';
import { TouchControls } from './input/TouchControls.js';
import { PhoneFullscreen } from './ui/PhoneFullscreen.js';
import { Afterimages } from './render/Afterimages.js';
import { ArrowMeshes } from './render/ArrowMeshes.js';
import { AsciiRenderer } from './render/AsciiRenderer.js';
import { CameraRig } from './render/CameraRig.js';
import { ChargeAura } from './render/ChargeAura.js';
import { DrawCutLine } from './render/DrawCutLine.js';
import { Dust } from './render/Dust.js';
import { Gibs } from './render/Gibs.js';
import { ImpactRings } from './render/ImpactRings.js';
import { ModelFactory } from './render/ModelFactory.js';
import { SeeThrough } from './render/SeeThrough.js';
import { Sparks } from './render/Sparks.js';
import { Stains } from './render/Stains.js';
import { QUALITY_LEVEL_COUNT } from './render/quality.js';
import { SubSteps } from './rules/SubSteps.js';
import { AutoQuality } from './rules/AutoQuality.js';
import { Powers } from './rules/Powers.js';
import { FrameStats } from './rules/FrameStats.js';
import { Navigator } from './rules/Navigator.js';
import { createRandom } from './rules/random.js';
import { ARROW, ENEMY_KINDS, POWERS } from './rules/tuning.js';
import { BossBar } from './ui/BossBar.js';
import { ComboDisplay } from './ui/ComboDisplay.js';
import { EdgeArrows } from './ui/EdgeArrows.js';
import { FpsMeter } from './ui/FpsMeter.js';
import { Hud } from './ui/Hud.js';
import { MiniMap } from './ui/MiniMap.js';
import { PowerCards } from './ui/PowerCards.js';
import { LoadingScreen } from './ui/LoadingScreen.js';
import { Screens } from './ui/Screens.js';
import { BOUNDS, OBSTACLES } from './world/layout.js';
import { miniMapCellOf, miniMapTerrain } from './world/miniMapTerrain.js';
import { SAKURA_MODELS } from './world/sakura.js';
import { Village } from './world/Village.js';

const CAMERA_FOV = 35;
const MODEL_URLS = Object.freeze({
  ninja: './assets/characters/ninja.glb',
  katana: './assets/katana/katana.gltf',
  bow: './assets/weapons/bow.glb',
  arrow: './assets/weapons/arrow.glb',
  goblin: './assets/characters/goblin.glb',
  troll: './assets/characters/troll.glb',
  skeleton: './assets/characters/skeleton.glb',
  orc: './assets/characters/orc.glb',
  // A light copy of the ninja's body for the dash afterimages.
  ninjaGhost: './assets/characters/ninja-ghost.glb',
  bamboo: './assets/trees/bamboo.glb',
  ...Object.fromEntries(SAKURA_MODELS.map(({ name, url }) => [name, url])),
});
// Rough download sizes in bytes, so each file fills its fair share of the loading ensō even when the
// server does not say how big it is (compressed responses often do not).
const MODEL_BYTES = Object.freeze({
  ninja: 1.93e6, katana: 0.55e6, goblin: 1.07e6, troll: 1.43e6, skeleton: 1.0e6, orc: 1.45e6, ninjaGhost: 0.22e6, bow: 0.14e6, arrow: 0.11e6,
  sakuraGrand: 0.62e6, sakuraSmallA: 0.28e6, sakuraSmallB: 0.32e6, bamboo: 0.1e6,
});
// The ensō's share for each step: scripts are in once this file runs; the models fill most of it.
const LOADING_SHARE = Object.freeze({ scripts: 0.08, models: 0.86, village: 0.93, built: 0.97 });
const MAX_FRAME_SECONDS = 0.25;
// The longest single simulation step: frames run at their real length, cut into steps no longer than this.
const SIMULATION_STEP_LIMIT = 1 / 60;
// Quality steps down when a run averages fewer than 45 frames a second over 3 s (after a change, 2 s are not judged).
const AUTO_QUALITY = Object.freeze({ slowFrameSeconds: 1 / 45, windowSeconds: 3, settleSeconds: 2 });
const FPS_METER_REPORT_SECONDS = 0.5;
// The debug meter: F toggles it; phones, which have no F key, open the page with ?fps.
const FPS_METER_KEY = 'KeyF';
const FPS_METER_QUERY = 'fps';
const byId = (id) => document.getElementById(id);

const loading = new LoadingScreen(byId('loader'), performance, (step) => requestAnimationFrame(step));
loading.progress(LOADING_SHARE.scripts);
window.addEventListener('error', () => loading.fail());
window.addEventListener('unhandledrejection', () => loading.fail());

const isTouch = window.matchMedia('(pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
// The ASCII look takes several passes a frame; the counts are reset once per frame so the meter sees them all.
renderer.info.autoReset = false;
byId('stage').append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x05060c, 30, 70);
const camera = new THREE.PerspectiveCamera(CAMERA_FOV, window.innerWidth / window.innerHeight, 0.5, 150);

const ascii = new AsciiRenderer(renderer);
const downloaded = Object.fromEntries(Object.keys(MODEL_URLS).map((name) => [name, 0]));
const totalBytes = Object.values(MODEL_BYTES).reduce((sum, bytes) => sum + bytes, 0);
const showDownload = () => {
  const share = Object.entries(downloaded).reduce((sum, [name, done]) => sum + done * MODEL_BYTES[name], 0) / totalBytes;
  loading.progress(LOADING_SHARE.scripts + (LOADING_SHARE.models - LOADING_SHARE.scripts) * share);
};
const assets = Object.fromEntries(await Promise.all(Object.entries(MODEL_URLS).map(async ([name, url]) => {
  const asset = await loadAsset(url, (done) => { downloaded[name] = done; showDownload(); });
  downloaded[name] = 1;
  showDownload();
  return [name, asset];
})));
// The village waits for its trees (a tree that failed to load leaves its spots empty; loadAsset logs why).
const sakura = Object.fromEntries(SAKURA_MODELS.map(({ name }) => [name, assets[name]?.scene ?? null]));
const village = new Village(scene, { shadows: !isTouch, sakura, bamboo: assets.bamboo?.scene ?? null });
loading.progress(LOADING_SHARE.village);
const factory = new ModelFactory((root) => ascii.addDetail(root), assets);
const ninja = factory.createNinja();
scene.add(ninja.root);
ascii.keepOnTop(ninja.root);
const afterimages = new Afterimages(scene, ninja.root, (root) => ascii.addDetail(root), assets.ninjaGhost?.scene ?? null);

const player = new Player({ model: ninja });
// One route planner per enemy kind, sized for its body: trolls must not plan through gaps only a goblin fits.
const navigators = Object.fromEntries(Object.entries(ENEMY_KINDS).map(([kind, { radius }]) =>
  [kind, new Navigator({ obstacles: OBSTACLES, bounds: BOUNDS, clearance: radius })]));
const random = createRandom((Math.random() * 2 ** 32) >>> 0);
const pool = new EnemyPool({ scene, factory, navigators, random });
const sparks = new Sparks(scene);
const dust = new Dust(scene);
ascii.addDetail(dust.root);
const gibs = new Gibs(scene, dust);
ascii.addDetail(gibs.root);
const drawCutLine = new DrawCutLine(scene);
ascii.addDetail(drawCutLine.root);
const chargeAura = new ChargeAura(scene);
ascii.addDetail(chargeAura.root);
const synth = new Synth(new AudioContext());
const audio = new GameAudio(synth);
// Sound starts at once on the title. Browsers usually keep a page silent until its first click, tap or key
// (autoplay rules no page can lift); then the wind, already playing, is heard from that gesture on.
audio.unlock();
const music = new Music(synth, new MusicScore(createRandom((Math.random() * 2 ** 32) >>> 0)));
music.start();
for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => audio.unlock(), { capture: true });
const cameraRig = new CameraRig(camera);

const touch = new TouchControls(byId('touch'), new StickTracker());
touch.show(isTouch);
if (isTouch) {
  // The address bar takes a band off the top of a phone's screen; the first tap goes fullscreen.
  const fullscreen = new PhoneFullscreen(document, screen.orientation);
  window.addEventListener('pointerdown', () => fullscreen.enter(), { capture: true });
}
const input = new CombinedInput([new KeyboardMouseInput(window), touch]);
// The run's powers, picked from cards after each wave; Game resets them at the start of every run.
const powers = new Powers(POWERS);
const autoQuality = new AutoQuality({ levelCount: QUALITY_LEVEL_COUNT, ...AUTO_QUALITY });

// SeeThrough gives each occluder its own materials, so fine scenery is registered after it, with those copies.
const seeThrough = new SeeThrough(camera, village.occluders, village.fineScenery);
for (const root of village.fineScenery) ascii.addFineScenery(root);

const settings = new Settings(window.localStorage);
const screens = new Screens(byId('screens'), { isTouch });
const game = new Game({
  ascii,
  scene,
  camera,
  cameraRig,
  input,
  player,
  pool,
  sparks,
  gibs,
  dust,
  rings: new ImpactRings(scene),
  stains: new Stains(scene),
  seeThrough,
  drawCutLine,
  chargeAura,
  afterimages,
  miniMap: new MiniMap(byId('minimap'), { terrain: miniMapTerrain(), cellOf: miniMapCellOf }),
  factory,
  audio,
  music,
  combo: new ComboDisplay(byId('screens')),
  bestScore: new BestScore(window.localStorage),
  hints: new Hints(window.localStorage),
  scenery: village,
  hud: new Hud({ root: byId('hud'), hearts: byId('hud-hearts'), wave: byId('hud-wave') }),
  screens,
  arrows: new EdgeArrows(byId('arrows'), camera),
  arrowMeshes: new ArrowMeshes(scene, ARROW.capacity, (root) => ascii.addDetail(root), factory.arrowModel),
  bossBar: new BossBar(byId('boss-bar'), 'ORC WARLORD'),
  subSteps: new SubSteps({ maxStepSeconds: SIMULATION_STEP_LIMIT }),
  isTouch,
  autoQuality,
  settings,
  // The title, pause, game over and settings menus; Game hands them what to do when a setting changes.
  createMenus: (onSettingChanged) => new Menus({
    settings, input, view: screens, sound: { move: () => audio.menuMove(), select: () => audio.menuSelect(), volume: () => audio.volumeSample() }, onSettingChanged,
  }),
  powers,
  // The pick after each wave; Game hands it how the moment looks and sounds.
  createPowerPick: (effects) => new PowerPick({
    powers, random, cards: new PowerCards(byId('screens'), { isTouch }), input, player, effects,
  }),
  createBattle: (events) => new Battle({ player, pool, input, cameraRig, random, powers, events }),
});

const resize = () => game.resize({
  width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio,
});
resize();
window.addEventListener('resize', resize);
// On phones the pause button sits just left of the mini map, whose width depends on the font the phone has.
const miniMapElement = byId('minimap');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--minimap-width', `${miniMapElement.offsetWidth}px`);
}).observe(miniMapElement);
document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
// Clicking another window or app keeps the tab visible, so only losing focus catches it.
window.addEventListener('blur', () => game.pause());
// The page makes no sound in the background (another tab or window), on any screen, the title too.
const showPageActivity = () => audio.setPageActive(!document.hidden && document.hasFocus());
document.addEventListener('visibilitychange', showPageActivity);
for (const type of ['blur', 'focus']) window.addEventListener(type, showPageActivity);
showPageActivity();

loading.progress(LOADING_SHARE.built);
let lastTime = performance.now();
let framesDrawn = 0;
const fpsMeter = new FpsMeter(byId('fps'), { shown: new URLSearchParams(window.location.search).has(FPS_METER_QUERY) });
const frameStats = new FrameStats({ reportEverySeconds: FPS_METER_REPORT_SECONDS });
window.addEventListener('keydown', (event) => { if (event.code === FPS_METER_KEY) fpsMeter.toggle(); });
const showFrame = (frameSeconds, cpuSeconds) => {
  const timing = frameStats.add(frameSeconds, cpuSeconds);
  if (!timing || !fpsMeter.visible) return;
  const { calls, triangles } = renderer.info.render;
  fpsMeter.show(timing, { draws: calls, triangles, level: game.qualityLevel, levelCount: QUALITY_LEVEL_COUNT });
};
// The loader leaves once the village has been drawn twice (the first frame compiles the shaders and can stall).
const FRAMES_BEFORE_REVEAL = 2;
renderer.setAnimationLoop((now) => {
  const workStarted = performance.now();
  renderer.info.reset();
  const frameSeconds = (now - lastTime) / 1000;
  game.frame(Math.min(frameSeconds, MAX_FRAME_SECONDS));
  showFrame(frameSeconds, (performance.now() - workStarted) / 1000);
  lastTime = now;
  if (++framesDrawn === FRAMES_BEFORE_REVEAL) loading.finish();
});

/**
 * Models are downloads that can fail: returns null instead of throwing, and logs why.
 * @param {(share: number) => void} onProgress 0..1 of this file downloaded, when the server tells its size
 */
async function loadAsset(url, onProgress) {
  try {
    return await new GLTFLoader().loadAsync(url, ({ loaded, total }) => { if (total > 0) onProgress(loaded / total); });
  } catch (error) {
    // The ninja, katana, bow and arrow have procedural stand-ins and the afterimages fall back to the full ninja;
    // The archer and boss fall back to the goblin and troll; ModelFactory refuses to start without those two.
    console.error(`Could not load ${url}.`, error);
    return null;
  }
}
