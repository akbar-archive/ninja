// Composition root: the only module that touches window/document to build and wire dependencies.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { EnemyPool } from './actors/EnemyPool.js';
import { Player } from './actors/Player.js';
import { GameAudio } from './audio/GameAudio.js';
import { Synth } from './audio/Synth.js';
import { BestScore } from './game/BestScore.js';
import { Hints } from './game/Hints.js';
import { Battle } from './game/Battle.js';
import { Game } from './game/Game.js';
import { CombinedInput } from './input/CombinedInput.js';
import { KeyboardMouseInput } from './input/KeyboardMouseInput.js';
import { StickTracker } from './input/StickTracker.js';
import { TouchControls } from './input/TouchControls.js';
import { Afterimages } from './render/Afterimages.js';
import { AsciiRenderer } from './render/AsciiRenderer.js';
import { CameraRig } from './render/CameraRig.js';
import { ChargeAura } from './render/ChargeAura.js';
import { DrawCutLine } from './render/DrawCutLine.js';
import { Gibs } from './render/Gibs.js';
import { ImpactRings } from './render/ImpactRings.js';
import { ModelFactory } from './render/ModelFactory.js';
import { SeeThrough } from './render/SeeThrough.js';
import { Sparks } from './render/Sparks.js';
import { Stains } from './render/Stains.js';
import { FixedTimestep } from './rules/FixedTimestep.js';
import { Navigator } from './rules/Navigator.js';
import { createRandom } from './rules/random.js';
import { ENEMY_KINDS } from './rules/tuning.js';
import { ComboDisplay } from './ui/ComboDisplay.js';
import { EdgeArrows } from './ui/EdgeArrows.js';
import { Hud } from './ui/Hud.js';
import { MiniMap } from './ui/MiniMap.js';
import { Screens } from './ui/Screens.js';
import { BOUNDS, OBSTACLES } from './world/layout.js';
import { miniMapCellOf, miniMapTerrain } from './world/miniMapTerrain.js';
import { Village } from './world/Village.js';

const CAMERA_FOV = 35;
const MODEL_URLS = Object.freeze({
  ninja: './assets/characters/ninja.glb',
  katana: './assets/katana/katana.gltf',
  goblin: './assets/characters/goblin.glb',
  troll: './assets/characters/troll.glb',
  // A light copy of the ninja's body for the dash afterimages.
  ninjaGhost: './assets/characters/ninja-ghost.glb',
});
const MAX_FRAME_SECONDS = 0.25;
const byId = (id) => document.getElementById(id);

const isTouch = window.matchMedia('(pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
byId('stage').append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x05060c, 30, 70);
const camera = new THREE.PerspectiveCamera(CAMERA_FOV, window.innerWidth / window.innerHeight, 0.5, 150);

const village = new Village(scene, { shadows: !isTouch });
const ascii = new AsciiRenderer(renderer);
const assets = Object.fromEntries(await Promise.all(
  Object.entries(MODEL_URLS).map(async ([name, url]) => [name, await loadAsset(url)])));
const factory = new ModelFactory((root) => ascii.addDetail(root), assets);
const ninja = factory.createNinja();
scene.add(ninja.root);
ascii.keepOnTop(ninja.root);
const afterimages = new Afterimages(scene, ninja.root, (root) => ascii.addDetail(root), assets.ninjaGhost?.scene ?? null);

const player = new Player({ model: ninja });
// One route planner per enemy kind, sized for its body: trolls must not plan through gaps only a goblin fits.
const navigators = Object.fromEntries(Object.entries(ENEMY_KINDS).map(([kind, { radius }]) =>
  [kind, new Navigator({ obstacles: OBSTACLES, bounds: BOUNDS, clearance: radius })]));
const pool = new EnemyPool({ scene, factory, navigators });
const sparks = new Sparks(scene);
const gibs = new Gibs(scene);
ascii.addDetail(gibs.root);
const drawCutLine = new DrawCutLine(scene);
ascii.addDetail(drawCutLine.root);
const chargeAura = new ChargeAura(scene);
ascii.addDetail(chargeAura.root);
const audio = new GameAudio(new Synth(new AudioContext()));
// Browsers keep audio silent until the first gesture; the first key or tap starts it.
for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => audio.unlock(), { capture: true });
const cameraRig = new CameraRig(camera);

const touch = new TouchControls(byId('touch'), new StickTracker());
touch.show(isTouch);
const input = new CombinedInput([new KeyboardMouseInput(window), touch]);
const random = createRandom((Math.random() * 2 ** 32) >>> 0);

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
  rings: new ImpactRings(scene),
  stains: new Stains(scene),
  seeThrough: new SeeThrough(camera, village.occluders),
  drawCutLine,
  chargeAura,
  afterimages,
  miniMap: new MiniMap(byId('minimap'), { terrain: miniMapTerrain(), cellOf: miniMapCellOf }),
  factory,
  audio,
  combo: new ComboDisplay(byId('screens')),
  bestScore: new BestScore(window.localStorage),
  hints: new Hints(window.localStorage),
  scenery: village,
  hud: new Hud({ root: byId('hud'), hearts: byId('hud-hearts'), wave: byId('hud-wave') }),
  screens: new Screens(byId('screens'), { isTouch }),
  arrows: new EdgeArrows(byId('arrows'), camera),
  timestep: new FixedTimestep(),
  isTouch,
  createBattle: (events) => new Battle({ player, pool, input, cameraRig, random, events }),
});

const resize = () => game.resize({
  width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio,
});
resize();
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });

let lastTime = performance.now();
renderer.setAnimationLoop((now) => {
  game.frame(Math.min((now - lastTime) / 1000, MAX_FRAME_SECONDS));
  lastTime = now;
});

/** Models are downloads that can fail: returns null instead of throwing, and logs why. */
async function loadAsset(url) {
  try {
    return await new GLTFLoader().loadAsync(url);
  } catch (error) {
    // The ninja and katana have procedural stand-ins and the afterimages fall back to the full ninja;
    // ModelFactory refuses to start without the enemies.
    console.error(`Could not load ${url}.`, error);
    return null;
  }
}
