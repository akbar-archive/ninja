import * as THREE from 'three';
import { Drift } from '../render/Drift.js';
import { buildBridges, buildHall, buildHouse, buildPagoda, buildStoneLanterns, buildTorii, buildWell } from './buildings.js';
import { BRIDGES, HALL, HOUSES, PLAZA, STONE_LANTERNS, STREAM, TREES } from './layout.js';
import { COLORS, createMaterials } from './materials.js';
import { buildBamboo, buildBoundaryFence, buildGrassField, buildGround, buildStream } from './nature.js';
import { SwayingTree } from './SwayingTree.js';
import { TREE_DESIGNS } from './treeDesigns.js';

const SHADOW_MAP_SIZE = 2048;
// Wide enough for the whole village, so shadows never pop in at the edges.
const SHADOW_HALF_EXTENT = 60;
const WIND = Object.freeze({ strength: 0.55, gustEvery: 7 });
const WATER_FLOW_PER_SECOND = 0.04;
// How dark the night gets at the peak of the iai stance, and how quickly it follows.
const GLOOM = Object.freeze({ depth: 0.65, rate: 8 });

/**
 * Builds the moonlit village described by `layout.js` and keeps it alive:
 * trees bend in a gusting wind, leaves and petals fall, embers rise from the lanterns and the stream flows.
 */
export class Village {
  #scene;
  #materials;
  #trees;
  #drifts;
  #wind = { x: 0, z: 0 };
  #occluders;
  #lights = [];
  #gloom = 0;
  #targetGloom = 0;
  #time = 0;

  constructor(scene, { shadows }) {
    this.#scene = scene;
    const materials = createMaterials();
    this.#materials = materials;
    this.#addLights(shadows);

    buildGround(scene, materials);
    buildStream(scene, materials);
    buildGrassField(scene, materials);
    const groves = buildBamboo(scene, materials);
    buildBoundaryFence(scene, materials);
    const hall = buildHall(scene, materials);
    const pagoda = buildPagoda(scene, materials);
    const houses = HOUSES.map((house) => buildHouse(scene, materials, house));
    buildWell(scene, materials);
    buildBridges(scene, materials);
    const torii = buildTorii(scene, materials);
    buildStoneLanterns(scene, materials, STONE_LANTERNS);

    this.#trees = TREES.map((spot, i) => new SwayingTree(scene, spot, {
      trunk: materials.trunk, foliage: materials[spot.kind],
    }, TREE_DESIGNS[spot.kind], i * 2.4));
    this.#drifts = this.#createDrifts();
    this.#occluders = [hall, pagoda, ...houses, torii, ...groves, ...this.#trees.map((tree) => tree.root)];
  }

  /** Everything tall enough to hide a figure, so it can turn see-through (render/SeeThrough.js). */
  get occluders() { return this.#occluders; }

  /** @param {number} amount 0 (normal night) to 1 (the world holds its breath for the draw-cut) */
  setGloom(amount) {
    this.#targetGloom = amount;
  }

  update(dt) {
    this.#time += dt;
    this.#updateGloom(dt);
    const t = this.#time;
    // Two slow waves plus a periodic gust: never still, never mechanical.
    const gust = Math.max(0, Math.sin((t / WIND.gustEvery) * Math.PI * 2)) ** 4;
    const strength = WIND.strength * (0.35 + 0.25 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3 + 1) + gust);
    this.#wind.x = strength;
    this.#wind.z = strength * 0.35 * Math.sin(t * 0.4);
    for (const tree of this.#trees) tree.update(dt, t, this.#wind);
    for (const drift of this.#drifts) drift.update(dt);
    this.#materials.water.map.offset.x += WATER_FLOW_PER_SECOND * dt;
  }

  #updateGloom(dt) {
    if (this.#gloom === this.#targetGloom) return;
    this.#gloom += (this.#targetGloom - this.#gloom) * (1 - Math.exp(-GLOOM.rate * dt));
    if (Math.abs(this.#gloom - this.#targetGloom) < 0.005) this.#gloom = this.#targetGloom;
    const level = 1 - GLOOM.depth * this.#gloom;
    for (const { light, intensity } of this.#lights) light.intensity = intensity * level;
  }

  #createDrifts() {
    const emittersOf = (kind) => TREES.filter((tree) => tree.kind === kind).map(({ x, z }) => ({ x, y: 4, z }));
    const leaves = new Drift(this.#scene, {
      count: 40, color: COLORS.leaf, size: 0.16, lifetime: 6,
      emitters: emittersOf('pine'), spread: 3, rise: -0.45, flutter: 0.9, wind: 0.8,
    });
    const petals = new Drift(this.#scene, {
      count: 50, color: COLORS.petal, size: 0.13, lifetime: 7,
      emitters: emittersOf('cherry'), spread: 3.5, rise: -0.35, flutter: 1.1, wind: 0.9,
    });
    const embers = new Drift(this.#scene, {
      count: 40, color: COLORS.ember, size: 0.1, lifetime: 3.2,
      emitters: [...STONE_LANTERNS.map(({ x, z }) => ({ x, y: 1.4, z })),
        ...HALL.pillarXs.map((x) => ({ x, y: 1.4, z: HALL.centerZ + HALL.depth / 2 + HALL.porchDepth }))],
      spread: 0.5, rise: 0.55, flutter: 0.35, wind: 0.25,
    });
    const mapleLeaves = new Drift(this.#scene, {
      count: 40, color: COLORS.mapleLeaf, size: 0.15, lifetime: 6,
      emitters: emittersOf('maple'), spread: 2.5, rise: -0.4, flutter: 1.0, wind: 0.85,
    });
    return [leaves, petals, embers, mapleLeaves];
  }

  // Lights shine on every layer, so figures drawn in their own passes are lit like the world.
  #addLight(light) {
    light.layers.enableAll();
    this.#scene.add(light);
    this.#lights.push({ light, intensity: light.intensity });
    return light;
  }

  #addLights(shadows) {
    this.#addLight(new THREE.HemisphereLight(0x6a70a0, 0x1a1828, 2.1));

    const moon = new THREE.DirectionalLight(0x9aa4d8, 2.2);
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
