import * as THREE from 'three';
import { Drift } from '../render/Drift.js';
import { buildBridges, buildHall, buildHouse, buildPagoda, buildStoneLanterns, buildTorii, buildWell } from './buildings.js';
import { BRIDGES, HALL, HOUSES, PLAZA, STONE_LANTERNS, STREAM, TREES } from './layout.js';
import { COLORS, createMaterials } from './materials.js';
import { buildBamboo, buildBoundaryFence, buildGardenStones, buildGrassField, buildGround, buildStream } from './nature.js';
import { plantGrass } from './GrassField.js';
import { createRandom } from '../rules/random.js';
import { BodyField } from './BendingCover.js';
import { GltfTree } from './GltfTree.js';
import { SAKURA_KINDS } from './sakura.js';

const SHADOW_MAP_SIZE = 2048;
// Wide enough for the whole village, so shadows never pop in at the edges.
const SHADOW_HALF_EXTENT = 60;
const WIND = Object.freeze({ strength: 0.55, gustEvery: 7 });
const TREE_SEED = 2718;
// How dark the night gets at the peak of the iai stance, how red its light turns, and how quickly it follows.
const GLOOM = Object.freeze({ depth: 0.65, redden: 0.75, rate: 8 });
const BLOOD_LIGHT = new THREE.Color(0xff2414);

/**
 * Builds the moonlit village described by `layout.js` and keeps it alive:
 * trees bend in a gusting wind, leaves and petals fall, embers rise from the lanterns and the stream flows.
 */
export class Village {
  #scene;
  #materials;
  #trees;
  #bodies = new BodyField();
  #drifts;
  #wind = { x: 0, z: 0 };
  #occluders;
  #fineScenery;
  #lights = [];
  #moon;
  #shadowsBuilt;
  #grass;
  #grassTufts;
  #gloom = 0;
  #targetGloom = 0;
  #time = 0;

  /**
   * @param {{shadows: boolean, sakura: Object<string, THREE.Object3D|null>}} options sakura: the loaded tree scenes
   *   by SAKURA_MODELS name (null where one failed to load: its spots stay empty); bamboo: the loaded bamboo
   *   clump (null: the groves are bare culms only)
   */
  constructor(scene, { shadows, sakura, bamboo }) {
    this.#scene = scene;
    const materials = createMaterials();
    this.#materials = materials;
    this.#addLights(shadows);

    buildGround(scene, materials);
    buildStream(scene, materials);
    buildGrassField(scene, materials);
    this.#grass = plantGrass(scene, this.#bodies);
    this.#grassTufts = this.#grass.count;
    const groves = buildBamboo(scene, materials, bamboo, this.#bodies);
    buildBoundaryFence(scene, materials);
    const hall = buildHall(scene, materials);
    const pagoda = buildPagoda(scene, materials);
    const houses = HOUSES.map((house) => buildHouse(scene, materials, house));
    const well = buildWell(scene, materials);
    buildBridges(scene, materials);
    const torii = buildTorii(scene, materials);
    const lanterns = buildStoneLanterns(scene, materials, STONE_LANTERNS);
    buildGardenStones(scene, materials);

    this.#trees = this.#plantTrees(sakura);
    this.#drifts = this.#createDrifts();
    this.#fineScenery = [...groves, ...this.#trees.map((tree) => tree.root)];
    this.#occluders = [hall, pagoda, ...houses, torii, well, ...lanterns, ...this.#fineScenery];
  }

  /** Trees and bamboo: drawn in fine letters, so they read apart from the coarse ground and walls. */
  get fineScenery() { return this.#fineScenery; }

  /** Everything tall enough to hide a figure, so it can turn see-through (render/SeeThrough.js). */
  get occluders() { return this.#occluders; }

  /**
   * Render detail chosen by quality (render/quality.js): turning the moon's shadows off and on recompiles the
   * shaders, so it is only done when the level changes.
   * @param {{shadows: boolean, grassShare: number}} detail grassShare: 0..1 of the tufts drawn
   */
  setDetail({ shadows, grassShare }) {
    this.#moon.castShadow = shadows && this.#shadowsBuilt;
    this.#grass.count = Math.round(this.#grassTufts * grassShare);
  }

  /** @param {number} amount 0 (normal night) to 1 (the world holds its breath for the draw-cut) */
  setGloom(amount) {
    this.#targetGloom = amount;
  }

  /**
   * @param {{position, radius}} player and the enemies (with isAlive) part the grass as they walk through it
   */
  update(dt, player, enemies) {
    this.#time += dt;
    this.#updateGloom(dt);
    const t = this.#time;
    // Two slow waves plus a periodic gust: never still, never mechanical.
    const gust = Math.max(0, Math.sin((t / WIND.gustEvery) * Math.PI * 2)) ** 4;
    const strength = WIND.strength * (0.35 + 0.25 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3 + 1) + gust);
    this.#wind.x = strength;
    this.#wind.z = strength * 0.35 * Math.sin(t * 0.4);
    for (const tree of this.#trees) tree.update(dt, t, this.#wind);
    this.#bodies.update(t, this.#wind, player, enemies);
    for (const drift of this.#drifts) drift.update(dt);
    this.#materials.waterSurface.update(t);
  }

  #updateGloom(dt) {
    if (this.#gloom === this.#targetGloom) return;
    this.#gloom += (this.#targetGloom - this.#gloom) * (1 - Math.exp(-GLOOM.rate * dt));
    if (Math.abs(this.#gloom - this.#targetGloom) < 0.005) this.#gloom = this.#targetGloom;
    const level = 1 - GLOOM.depth * this.#gloom;
    for (const { light, intensity, color, groundColor } of this.#lights) {
      light.intensity = intensity * level;
      light.color.copy(color).lerp(BLOOD_LIGHT, GLOOM.redden * this.#gloom);
      light.groundColor?.copy(groundColor).lerp(BLOOD_LIGHT, GLOOM.redden * this.#gloom);
    }
  }

  /**
   * A sakura at every spot: each kind's models taken in turn, each copy at its own height and turned its own way
   * (seeded, so the village is the same every visit), so the repeats do not show.
   */
  #plantTrees(sakura) {
    const random = createRandom(TREE_SEED);
    const planted = Object.fromEntries(Object.keys(SAKURA_KINDS).map((kind) => [kind, 0]));
    const trees = [];
    for (const spot of TREES) {
      const { models, minHeight, maxHeight } = SAKURA_KINDS[spot.kind];
      const model = sakura[models[planted[spot.kind]++ % models.length]];
      const height = minHeight + random() * (maxHeight - minHeight);
      const turn = random() * Math.PI * 2;
      if (model) trees.push(new GltfTree(this.#scene, model, spot, { height, turn }));
    }
    return trees;
  }

  #createDrifts() {
    const petals = new Drift(this.#scene, {
      count: 90, color: COLORS.petal, size: 0.13, lifetime: 7,
      emitters: TREES.map(({ x, z }) => ({ x, y: 4, z })), spread: 3.5, rise: -0.35, flutter: 1.1, wind: 0.9,
    });
    const embers = new Drift(this.#scene, {
      count: 40, color: COLORS.ember, size: 0.1, lifetime: 3.2,
      emitters: [...STONE_LANTERNS.map(({ x, z }) => ({ x, y: 1.4, z })),
        ...HALL.pillarXs.map((x) => ({ x, y: 1.4, z: HALL.centerZ + HALL.depth / 2 + HALL.porchDepth }))],
      spread: 0.5, rise: 0.55, flutter: 0.35, wind: 0.25,
    });
    return [petals, embers];
  }

  // Lights shine on every layer, so figures drawn in their own passes are lit like the world.
  #addLight(light) {
    light.layers.enableAll();
    this.#scene.add(light);
    this.#lights.push({ light, intensity: light.intensity, color: light.color.clone(), groundColor: light.groundColor?.clone() });
    return light;
  }

  #addLights(shadows) {
    this.#addLight(new THREE.HemisphereLight(0x8a90b0, 0x2a2018, 2.1));

    const moon = new THREE.DirectionalLight(0xb8bcd8, 2.2);
    this.#moon = moon;
    this.#shadowsBuilt = shadows;
    moon.position.set(-18, 32, 20);
    if (shadows) {
      moon.castShadow = true;
      moon.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      // Bias removes 'shadow acne' (striped self-shadowing) on the ground and the figures.
      moon.shadow.bias = -0.0008;
      moon.shadow.normalBias = 0.04;
      Object.assign(moon.shadow.camera, {
        left: -SHADOW_HALF_EXTENT, right: SHADOW_HALF_EXTENT, top: SHADOW_HALF_EXTENT, bottom: -SHADOW_HALF_EXTENT, far: 110,
      });
    }
    this.#addLight(moon);

    // Three point lights at most: the temple's window spill, the plaza and the main bridge.
    const templeFront = HALL.centerZ + HALL.depth / 2;
    this.#addPointLight(0xff9a4a, 45, 22, 0, 3, templeFront + 2.5);
    this.#addPointLight(0xffc870, 40, 22, PLAZA.x, 4, PLAZA.z + 2);
    this.#addPointLight(0xffc870, 25, 16, BRIDGES[0].x, 2.5, STREAM.z - 2);
  }

  #addPointLight(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    this.#addLight(light);
  }
}
