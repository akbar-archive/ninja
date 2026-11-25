import * as THREE from 'three';
import { BRIDGES, HALL, HOUSE_STYLE, STREAM, TORII, WELL } from './layout.js';
import { createRoofGeometry, place } from './place.js';

// Builders for the village's man-made pieces. Each takes the scene and the shared materials,
// and places everything from layout.js, so what you see always matches where you can walk.

const HALL_ROOF_OVERHANG = 1.2;
const FLAT = Object.freeze({ castShadow: false });

/** The temple hall: walls, roof, glowing arched windows, a door and a pillared porch. Returns its group. */
export function buildHall(scene, materials) {
  const { wall, roof, door } = materials;
  const hall = new THREE.Group();
  place(hall, new THREE.BoxGeometry(HALL.width, HALL.wallHeight, HALL.depth), wall,
    [0, HALL.wallHeight / 2, HALL.centerZ], { receiveShadow: true });
  const roofGeometry = createRoofGeometry(
    HALL.width + HALL_ROOF_OVERHANG * 2, HALL.depth + HALL_ROOF_OVERHANG * 2, HALL.roofHeight);
  place(hall, roofGeometry, roof, [0, HALL.wallHeight, HALL.centerZ]);

  const frontZ = HALL.centerZ + HALL.depth / 2 + 0.02;
  for (const x of HALL.windowXs) addArchedWindow(hall, materials, x, frontZ);
  place(hall, new THREE.PlaneGeometry(2.4, 3.6), door, [0, 1.8, frontZ], FLAT);
  addPorch(hall, materials, frontZ);
  scene.add(hall);
  return hall;
}

function addArchedWindow(scene, { glass, mullion }, x, z) {
  place(scene, new THREE.PlaneGeometry(1.8, 2.2), glass, [x, 2.1, z], FLAT);
  place(scene, new THREE.CircleGeometry(0.9, 16, 0, Math.PI), glass, [x, 3.2, z], FLAT);
  place(scene, new THREE.PlaneGeometry(0.12, 3.1), mullion, [x, 2.55, z + 0.01], FLAT);
  place(scene, new THREE.PlaneGeometry(1.8, 0.12), mullion, [x, 2.4, z + 0.01], FLAT);
}

/** A raised deck along the front, with posts holding up the eaves. */
function addPorch(scene, { porch, pillar, roof }, frontZ) {
  const { porchDepth, width, wallHeight } = HALL;
  place(scene, new THREE.BoxGeometry(width, 0.3, porchDepth), porch, [0, 0.15, frontZ + porchDepth / 2], { receiveShadow: true });
  place(scene, new THREE.BoxGeometry(width, 0.12, porchDepth * 0.5), porch, [0, 0.06, frontZ + porchDepth + 0.25]);
  const postZ = frontZ + porchDepth - 0.15;
  const post = new THREE.BoxGeometry(0.3, wallHeight, 0.3);
  for (const x of HALL.pillarXs) place(scene, post, pillar, [x, wallHeight / 2, postZ]);
  place(scene, new THREE.BoxGeometry(width + 0.6, 0.35, 0.4), roof, [0, wallHeight - 0.1, postZ]);
}

/** A village house: plain walls, a pitched roof, a door and two warm windows on the front. Returns its group. */
export function buildHouse(scene, materials, { x, z, width, depth, facing }) {
  const { wallHeight, roofHeight, roofOverhang } = HOUSE_STYLE;
  const house = new THREE.Group();
  house.position.set(x, 0, z);
  house.rotation.y = facing;
  place(house, new THREE.BoxGeometry(width, wallHeight, depth), materials.houseWall, [0, wallHeight / 2, 0], { receiveShadow: true });
  place(house, createRoofGeometry(width + roofOverhang * 2, depth + roofOverhang * 2, roofHeight), materials.roof,
    [0, wallHeight, 0]);

  const front = depth / 2 + 0.02;
  place(house, new THREE.PlaneGeometry(1.2, 2.1), materials.door, [0, 1.05, front], FLAT);
  const pane = new THREE.PlaneGeometry(1, 0.8);
  for (const side of [-1, 1]) place(house, pane, materials.glass, [side * width * 0.3, 1.7, front], FLAT);
  scene.add(house);
  return house;
}

/** The plaza well: a stone ring under a small roof on two posts. */
export function buildWell(scene, { stone, wood, roof, water }) {
  const { x, z, radius } = WELL;
  place(scene, new THREE.CylinderGeometry(radius, radius * 1.05, 0.8, 16, 1, true), stone, [x, 0.4, z]);
  const surface = place(scene, new THREE.CircleGeometry(radius * 0.9, 16), water, [x, 0.5, z], FLAT);
  surface.rotation.x = -Math.PI / 2;
  const post = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  for (const side of [-1, 1]) place(scene, post, wood, [x + side * radius, 1.1, z]);
  place(scene, createRoofGeometry(radius * 2.6, 1.6, 0.7), roof, [x, 2.2, z]);
}

/** The torii at the south entrance: two red pillars, a tie beam and a wide double lintel. Returns its group. */
export function buildTorii(scene, { torii, roof }) {
  const { x, z, halfSpan, height } = TORII;
  const gate = new THREE.Group();
  const pillar = new THREE.CylinderGeometry(0.22, 0.26, height, 10);
  for (const side of [-1, 1]) place(gate, pillar, torii, [x + side * halfSpan, height / 2, z]);
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.22, 0.3), torii, [x, height - 0.9, z]);
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 1.8, 0.3, 0.45), torii, [x, height, z]);
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 2.2, 0.14, 0.55), roof, [x, height + 0.2, z]);
  scene.add(gate);
  return gate;
}

/** Wooden bridges over the stream, with posts along both rails. */
export function buildBridges(scene, { wood, fence }) {
  const span = STREAM.halfWidth * 2 + 1.6;
  const post = new THREE.BoxGeometry(0.14, 0.9, 0.14);
  for (const { x, halfWidth } of BRIDGES) {
    place(scene, new THREE.BoxGeometry(halfWidth * 2, 0.2, span), wood, [x, 0.12, STREAM.z], { receiveShadow: true });
    const rail = new THREE.BoxGeometry(0.1, 0.08, span);
    for (const side of [-1, 1]) {
      const railX = x + side * halfWidth;
      place(scene, rail, fence, [railX, 0.85, STREAM.z]);
      for (const offset of [-span / 2, 0, span / 2]) place(scene, post, wood, [railX, 0.45, STREAM.z + offset]);
    }
  }
}

/** A stone lantern with a glowing box in its cap. */
export function buildStoneLantern(scene, { stone, lanternGlow }, { x, z }) {
  place(scene, new THREE.BoxGeometry(0.5, 1, 0.5), stone, [x, 0.5, z]);
  place(scene, new THREE.BoxGeometry(0.55, 0.45, 0.55), lanternGlow, [x, 1.22, z], FLAT);
  place(scene, new THREE.ConeGeometry(0.6, 0.4, 4), stone, [x, 1.65, z], { rotationY: Math.PI / 4 });
}
