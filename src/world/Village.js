import * as THREE from 'three';
import { Drift } from '../render/Drift.js';
import { BOUNDS, FENCE, HALL, POND, STONE_LANTERNS, TREES } from './layout.js';
import { Rain } from './Rain.js';
import { SwayingTree } from './SwayingTree.js';

const COLORS = Object.freeze({
  ground: 0x403c5c,
  wall: 0x30344a,
  roof: 0x1e2236,
  window: 0xffa04a,
  mullion: 0x7c64d6,
  door: 0x241d38,
  fence: 0x7a6fc0,
  lantern: 0xffd27a,
  stone: 0x5a5868,
  foliage: 0x48b49a,
  trunk: 0x2a2026,
  grass: 0x3c3c46,
  pond: 0x0a0c16,
  pillar: 0x241c26,
  porch: 0x3a3048,
  leaf: 0xd8a640,
  ember: 0xffb050,
});
const GROUND_SIZE = 90;
const GROUND_TEXTURE_SIZE = 128;
const GROUND_TEXTURE_REPEAT = 22;
const SHADOW_MAP_SIZE = 1024;
const ROOF_OVERHANG = 1.2;
const GRASS_DEPTH = 40;
const GRASS_BLADES = 2600;
const FALLEN_LEAVES = 70;
const WIND = Object.freeze({ strength: 0.55, gustEvery: 7 });

/**
 * Builds the moonlit temple courtyard described by `layout.js` and keeps it alive:
 * trees bend in a gusting wind, rain slants with it, leaves fall and embers rise from the lanterns.
 */
export class Village {
  #scene;
  #materials;
  #trees;
  #drifts;
  #rain;
  #wind = { x: 0, z: 0 };
  #time = 0;

  constructor(scene, { shadows }) {
    this.#scene = scene;
    this.#materials = createMaterials();
    this.#addLights(shadows);
    this.#addGround();
    this.#addGrassField();
    this.#addPond();
    this.#addHall();
    this.#addFence();
    this.#trees = TREES.map((spot, i) => new SwayingTree(scene, spot, this.#materials, i * 2.4));
    STONE_LANTERNS.forEach(({ x, z }) => this.#addStoneLantern(x, z));
    this.#drifts = this.#createDrifts();
    this.#rain = new Rain(scene, BOUNDS);
  }

  update(dt) {
    this.#time += dt;
    const t = this.#time;
    // Two slow waves plus a periodic gust: never still, never mechanical.
    const gust = Math.max(0, Math.sin((t / WIND.gustEvery) * Math.PI * 2)) ** 4;
    const strength = WIND.strength * (0.35 + 0.25 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3 + 1) + gust);
    this.#wind.x = strength;
    this.#wind.z = strength * 0.35 * Math.sin(t * 0.4);
    for (const tree of this.#trees) tree.update(dt, t, this.#wind);
    for (const drift of this.#drifts) drift.update(dt);
    this.#rain.update(dt, this.#wind);
  }

  #createDrifts() {
    const leaves = new Drift(this.#scene, {
      count: 40, color: COLORS.leaf, size: 0.16, lifetime: 6,
      emitters: TREES.map(({ x, z }) => ({ x, y: 4, z })), spread: 3, rise: -0.45, flutter: 0.9, wind: 0.8,
    });
    const embers = new Drift(this.#scene, {
      count: 36, color: COLORS.ember, size: 0.1, lifetime: 3.2,
      emitters: [...STONE_LANTERNS.map(({ x, z }) => ({ x, y: 1.4, z })),
        ...HALL.pillarXs.map((x) => ({ x, y: 1.4, z: HALL.centerZ + HALL.depth / 2 + HALL.porchDepth }))],
      spread: 0.5, rise: 0.55, flutter: 0.35, wind: 0.25,
    });
    return [leaves, embers];
  }

  #add(geometry, material, x, y, z, { castShadow = true } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    this.#scene.add(mesh);
    return mesh;
  }

  // Lights shine on every layer, so figures drawn in their own pass are lit like the world.
  #addLight(light) {
    light.layers.enableAll();
    this.#scene.add(light);
    return light;
  }

  #addLights(shadows) {
    this.#addLight(new THREE.HemisphereLight(0x6a70a0, 0x1a1828, 1.5));

    const moon = new THREE.DirectionalLight(0x9aa4d8, 1.7);
    moon.position.set(-12, 25, 14);
    if (shadows) {
      moon.castShadow = true;
      moon.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      // Bias removes 'shadow acne' (striped self-shadowing) on the ground and the figures.
      moon.shadow.bias = -0.0008;
      moon.shadow.normalBias = 0.04;
      Object.assign(moon.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 80 });
    }
    this.#addLight(moon);

    // Three point lights at most: the warm spill from the windows and the lantern path.
    const frontZ = HALL.centerZ + HALL.depth / 2;
    for (const x of [-6, 6]) this.#addPointLight(0xff9a4a, 22, 13, x, 2.5, frontZ + 1.5);
    this.#addPointLight(0xffc870, 10, 9, 0, 1.6, STONE_LANTERNS[0].z);
  }

  #addPointLight(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    this.#addLight(light);
  }

  #addGround() {
    const material = new THREE.MeshLambertMaterial({ color: COLORS.ground, map: createCobbleTexture() });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.#scene.add(ground);
  }

  /** Past the fence: a field of short grass with fallen leaves, instanced into two draw calls. */
  #addGrassField() {
    const startZ = FENCE.z + 0.3;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GRASS_DEPTH), this.#materials.grass);
    field.rotation.x = -Math.PI / 2;
    field.position.set(0, 0.01, startZ + GRASS_DEPTH / 2);
    field.receiveShadow = true;
    this.#scene.add(field);

    this.#scatter(new THREE.ConeGeometry(0.05, 0.35, 3).translate(0, 0.17, 0), this.#materials.blade, GRASS_BLADES,
      startZ, 0.6);
    this.#scatter(new THREE.PlaneGeometry(0.28, 0.16).rotateX(-Math.PI / 2).translate(0, 0.03, 0),
      this.#materials.fallenLeaf, FALLEN_LEAVES, startZ, 1);
  }

  #scatter(geometry, material, count, startZ, heightJitter) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const position = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      position.set((Math.random() - 0.5) * 50, 0, startZ + Math.random() * 22);
      if (Math.hypot(position.x - POND.x, position.z - POND.z) < POND.radius) position.z += POND.radius * 2;
      rotation.setFromAxisAngle(up, Math.random() * Math.PI * 2);
      scale.set(1, 1 - heightJitter * 0.5 + Math.random() * heightJitter, 1);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
    }
    mesh.receiveShadow = true;
    this.#scene.add(mesh);
  }

  #addPond() {
    const pond = this.#add(new THREE.CircleGeometry(POND.radius, 32), this.#materials.pond, POND.x, 0.02, POND.z,
      { castShadow: false });
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.4, 1, 1);
  }

  #addHall() {
    const { wall, roof } = this.#materials;
    const walls = this.#add(
      new THREE.BoxGeometry(HALL.width, HALL.wallHeight, HALL.depth), wall, 0, HALL.wallHeight / 2, HALL.centerZ);
    walls.receiveShadow = true;
    this.#add(createRoofGeometry(), roof, 0, HALL.wallHeight, HALL.centerZ);

    const frontZ = HALL.centerZ + HALL.depth / 2 + 0.02;
    HALL.windowXs.forEach((x) => this.#addArchedWindow(x, frontZ));
    this.#add(new THREE.PlaneGeometry(2.4, 3.6), this.#materials.door, 0, 1.8, frontZ, { castShadow: false });
    this.#addPorch(frontZ);
  }

  /** A raised deck along the front, with posts holding up the eaves, as in the demo. */
  #addPorch(frontZ) {
    const { porch, pillar, roof } = this.#materials;
    const { porchDepth, width, wallHeight } = HALL;
    const deck = this.#add(new THREE.BoxGeometry(width, 0.3, porchDepth), porch, 0, 0.15, frontZ + porchDepth / 2);
    deck.receiveShadow = true;
    this.#add(new THREE.BoxGeometry(width, 0.12, porchDepth * 0.5), porch, 0, 0.06, frontZ + porchDepth + 0.25);
    const postZ = frontZ + porchDepth - 0.15;
    const post = new THREE.BoxGeometry(0.3, wallHeight, 0.3);
    for (const x of HALL.pillarXs) this.#add(post, pillar, x, wallHeight / 2, postZ);
    this.#add(new THREE.BoxGeometry(width + 0.6, 0.35, 0.4), roof, 0, wallHeight - 0.1, postZ);
  }

  #addArchedWindow(x, z) {
    const { glass, mullion } = this.#materials;
    const flat = { castShadow: false };
    this.#add(new THREE.PlaneGeometry(1.8, 2.2), glass, x, 2.1, z, flat);
    this.#add(new THREE.CircleGeometry(0.9, 16, 0, Math.PI), glass, x, 3.2, z, flat);
    this.#add(new THREE.PlaneGeometry(0.12, 3.1), mullion, x, 2.55, z + 0.01, flat);
    this.#add(new THREE.PlaneGeometry(1.8, 0.12), mullion, x, 2.4, z + 0.01, flat);
  }

  #addFence() {
    const { fence, lanternGlow } = this.#materials;
    const length = FENCE.extent - FENCE.gateHalfWidth;
    const rail = new THREE.BoxGeometry(length, 0.08, 0.08);
    const post = new THREE.BoxGeometry(0.14, 1.2, 0.14);
    const cap = new THREE.BoxGeometry(0.22, 0.18, 0.22);

    for (const side of [-1, 1]) {
      const centerX = side * (FENCE.gateHalfWidth + length / 2);
      for (const height of [0.45, 0.95]) this.#add(rail, fence, centerX, height, FENCE.z);
      for (let offset = 0; offset <= length; offset += FENCE.postSpacing) {
        const x = side * (FENCE.gateHalfWidth + offset);
        this.#add(post, fence, x, 0.6, FENCE.z);
        this.#add(cap, lanternGlow, x, 1.28, FENCE.z, { castShadow: false });
      }
    }
  }

  #addStoneLantern(x, z) {
    const { stone, lanternGlow } = this.#materials;
    this.#add(new THREE.BoxGeometry(0.5, 1, 0.5), stone, x, 0.5, z);
    this.#add(new THREE.BoxGeometry(0.55, 0.45, 0.55), lanternGlow, x, 1.22, z, { castShadow: false });
    const top = this.#add(new THREE.ConeGeometry(0.6, 0.4, 4), stone, x, 1.65, z);
    top.rotation.y = Math.PI / 4;
  }
}

function createMaterials() {
  return {
    wall: new THREE.MeshLambertMaterial({ color: COLORS.wall }),
    roof: new THREE.MeshLambertMaterial({ color: COLORS.roof }),
    glass: new THREE.MeshBasicMaterial({ color: COLORS.window }),
    mullion: new THREE.MeshBasicMaterial({ color: COLORS.mullion }),
    door: new THREE.MeshLambertMaterial({ color: COLORS.door, emissive: COLORS.mullion, emissiveIntensity: 0.15 }),
    fence: new THREE.MeshLambertMaterial({ color: COLORS.fence, emissive: COLORS.fence, emissiveIntensity: 0.25 }),
    lanternGlow: new THREE.MeshBasicMaterial({ color: COLORS.lantern }),
    stone: new THREE.MeshLambertMaterial({ color: COLORS.stone }),
    foliage: new THREE.MeshLambertMaterial({ color: COLORS.foliage, flatShading: true }),
    trunk: new THREE.MeshLambertMaterial({ color: COLORS.trunk }),
    grass: new THREE.MeshLambertMaterial({ color: COLORS.grass, map: createCobbleTexture() }),
    blade: new THREE.MeshLambertMaterial({ color: COLORS.grass }),
    fallenLeaf: new THREE.MeshLambertMaterial({ color: COLORS.leaf, emissive: COLORS.leaf, emissiveIntensity: 0.3 }),
    pond: new THREE.MeshBasicMaterial({ color: COLORS.pond }),
    pillar: new THREE.MeshLambertMaterial({ color: COLORS.pillar }),
    porch: new THREE.MeshLambertMaterial({ color: COLORS.porch }),
  };
}

/** Triangular prism running along x, sitting on the wall tops. */
function createRoofGeometry() {
  const halfSpan = HALL.depth / 2 + ROOF_OVERHANG;
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, 0);
  shape.lineTo(halfSpan, 0);
  shape.lineTo(0, HALL.roofHeight);
  shape.closePath();

  const length = HALL.width + ROOF_OVERHANG * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geometry.translate(0, 0, -length / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

/** Speckled grey noise: gives the ground varied glyphs instead of one flat character. */
function createCobbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GROUND_TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(GROUND_TEXTURE_SIZE, GROUND_TEXTURE_SIZE);
  for (let i = 0; i < GROUND_TEXTURE_SIZE * GROUND_TEXTURE_SIZE; i++) {
    const shade = 150 + Math.random() * 105;
    image.data.set([shade, shade, shade, 255], i * 4);
  }
  context.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(GROUND_TEXTURE_REPEAT, GROUND_TEXTURE_REPEAT);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
