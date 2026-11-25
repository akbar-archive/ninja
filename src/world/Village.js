import * as THREE from 'three';
import { FENCE, HALL, STONE_LANTERNS, TREES } from './layout.js';

const COLORS = Object.freeze({
  ground: 0x4c4a6a,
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
});
const GROUND_SIZE = 90;
const GROUND_TEXTURE_SIZE = 128;
const GROUND_TEXTURE_REPEAT = 22;
const SHADOW_MAP_SIZE = 1024;
const ROOF_OVERHANG = 1.2;

/** Builds the static moonlit temple courtyard described by `layout.js`. */
export class Village {
  #scene;
  #materials;

  constructor(scene, { shadows }) {
    this.#scene = scene;
    this.#materials = createMaterials();
    this.#addLights(shadows);
    this.#addGround();
    this.#addHall();
    this.#addFence();
    TREES.forEach(({ x, z }) => this.#addTree(x, z));
    STONE_LANTERNS.forEach(({ x, z }) => this.#addStoneLantern(x, z));
  }

  #add(geometry, material, x, y, z, { castShadow = true } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    this.#scene.add(mesh);
    return mesh;
  }

  #addLights(shadows) {
    this.#scene.add(new THREE.HemisphereLight(0x8090d0, 0x2a2440, 2.4));

    const moon = new THREE.DirectionalLight(0xa8b4ff, 2.2);
    moon.position.set(-12, 25, 14);
    if (shadows) {
      moon.castShadow = true;
      moon.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      // Bias removes 'shadow acne' (striped self-shadowing) on the ground and the figures.
      moon.shadow.bias = -0.0008;
      moon.shadow.normalBias = 0.04;
      Object.assign(moon.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 80 });
    }
    this.#scene.add(moon);

    // Three point lights at most: the warm spill from the windows and the lantern path.
    const frontZ = HALL.centerZ + HALL.depth / 2;
    for (const x of [-6, 6]) this.#addPointLight(0xff9a4a, 22, 13, x, 2.5, frontZ + 1.5);
    this.#addPointLight(0xffc870, 10, 9, 0, 1.6, STONE_LANTERNS[0].z);
  }

  #addPointLight(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    this.#scene.add(light);
  }

  #addGround() {
    const material = new THREE.MeshLambertMaterial({ color: COLORS.ground, map: createCobbleTexture() });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.#scene.add(ground);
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

  #addTree(x, z) {
    const { trunk, foliage } = this.#materials;
    this.#add(new THREE.CylinderGeometry(0.25, 0.35, 3, 8), trunk, x, 1.5, z);
    const clumps = [[0, 3.6, 0, 1.8], [1.1, 3.1, 0.4, 1.2], [-1.0, 3.2, -0.3, 1.3], [0.2, 4.5, -0.2, 1.1]];
    for (const [dx, y, dz, radius] of clumps) {
      this.#add(new THREE.IcosahedronGeometry(radius, 0), foliage, x + dx, y, z + dz);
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
