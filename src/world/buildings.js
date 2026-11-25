import * as THREE from 'three';
import { BRIDGES, HALL, HOUSE_STYLE, PAGODA, STREAM, TORII, WELL } from './layout.js';
import { mergeByMaterial, place } from './place.js';
import { createRidgeGeometry, createRoofGeometry } from './roofs.js';

// Builders for the village's man-made pieces, in the style of old Japan: stone footings, pale plaster between
// dark timber, red-lacquered pillars, paper screens glowing from inside and roofs whose eaves sweep up at the
// corners. Each takes the scene and the shared materials and places what layout.js describes, so what you see
// matches where you can walk. Every building is merged into one mesh per material (place.js mergeByMaterial).

const FLAT = Object.freeze({ castShadow: false });
// A paper screen's wooden lattice: bars this thick, standing just proud of the paper.
const LATTICE = Object.freeze({ bar: 0.07, proud: 0.03 });

const HALL_STYLE = Object.freeze({
  plinth: 0.6, pillarRadius: 0.28, sidePillars: 3, beamHeight: 0.55, overhang: 2.3,
  roof: Object.freeze({ height: 4.8, sag: 1.9, upturn: 1.0, hip: 1.7, thickness: 0.4 }),
  screen: Object.freeze({ width: 2.6, height: 2.4, door: 3.4 }),
  steps: 3,
});
const ROOF_STYLES = Object.freeze({
  // Dark clay tile: a gentle curve and a small lift at the corners.
  tile: Object.freeze({ overhang: 0.85, height: 2.1, sag: 1.5, upturn: 0.35, hip: 1.4, thickness: 0.22 }),
  // Straw thatch: steep, straight and thick, with a timber ridge held down by crossed logs.
  thatch: Object.freeze({ overhang: 0.7, height: 3.1, sag: 1.05, upturn: 0, hip: 1.15, thickness: 0.55 }),
});
const PAGODA_ROOF = Object.freeze({ height: 0.9, sag: 1.6, upturn: 0.55, hip: 1, thickness: 0.3 });

/** The temple hall: a stone platform, red pillars, glowing screens, a deep porch and a great sweeping roof. */
export function buildHall(scene, materials) {
  const { width, depth, wallHeight, centerZ, porchDepth } = HALL;
  const { plinth, pillarRadius, beamHeight, overhang } = HALL_STYLE;
  const hall = new THREE.Group();
  hall.position.z = centerZ;
  place(hall, new THREE.BoxGeometry(width + 0.4, plinth, depth + 0.4), materials.stoneBase, [0, plinth / 2, 0],
    { receiveShadow: true });
  place(hall, new THREE.BoxGeometry(width - 0.5, wallHeight, depth - 0.5), materials.plaster,
    [0, plinth + wallHeight / 2, 0], { receiveShadow: true });
  addBeams(hall, materials.timber, width, depth, plinth + wallHeight, beamHeight);

  const pillar = new THREE.CylinderGeometry(pillarRadius, pillarRadius * 1.1, wallHeight, 10);
  const pillarY = plinth + wallHeight / 2;
  for (const x of HALL.pillarXs) {
    for (const z of [depth / 2, -depth / 2]) place(hall, pillar, materials.torii, [x, pillarY, z]);
  }
  for (let i = 1; i <= HALL_STYLE.sidePillars; i++) {
    const z = -depth / 2 + (depth * i) / (HALL_STYLE.sidePillars + 1);
    for (const x of [width / 2, -width / 2]) place(hall, pillar, materials.torii, [x, pillarY, z]);
  }

  const front = depth / 2 - 0.2;
  const { screen } = HALL_STYLE;
  for (const x of HALL.windowXs) addScreen(hall, materials, [x, plinth + 0.3 + screen.height / 2, front], screen.width, screen.height);
  addScreen(hall, materials, [0, plinth + screen.door / 2, front], screen.width * 1.3, screen.door);
  addPorch(hall, materials, front + 0.2);

  const roof = { halfWidth: width / 2 + overhang, halfDepth: depth / 2 + overhang, ...HALL_STYLE.roof };
  addRoof(hall, materials.roof, roof, plinth + wallHeight + beamHeight * 0.5, materials.roof);
  scene.add(hall);
  return mergeByMaterial(hall);
}

/** A raised deck along the front with red posts under the eaves, and stone steps down from its middle. */
function addPorch(hall, materials, frontZ) {
  const { porchDepth, width, wallHeight } = HALL;
  const { plinth, steps } = HALL_STYLE;
  place(hall, new THREE.BoxGeometry(width, 0.2, porchDepth), materials.porch, [0, plinth - 0.1, frontZ + porchDepth / 2],
    { receiveShadow: true });
  place(hall, new THREE.BoxGeometry(width, plinth - 0.2, porchDepth), materials.stoneBase,
    [0, (plinth - 0.2) / 2, frontZ + porchDepth / 2]);
  const postZ = frontZ + porchDepth - 0.2;
  const post = new THREE.CylinderGeometry(0.2, 0.22, wallHeight, 8);
  for (const x of HALL.pillarXs) place(hall, post, materials.torii, [x, plinth + wallHeight / 2, postZ]);
  place(hall, new THREE.BoxGeometry(width + 0.6, 0.4, 0.35), materials.timber, [0, plinth + wallHeight - 0.2, postZ]);
  const rise = plinth / (steps + 1);
  for (let i = 0; i < steps; i++) {
    place(hall, new THREE.BoxGeometry(5, rise * (steps - i), 0.45), materials.stoneBase,
      [0, (rise * (steps - i)) / 2, frontZ + porchDepth + 0.225 + i * 0.45], { receiveShadow: true });
  }
}

/** A village house: a stone footing, timber frame and plaster, a slatted sliding door, glowing screens, a veranda. */
export function buildHouse(scene, materials, { x, z, width, depth, facing, roof }) {
  const { wallHeight, base } = HOUSE_STYLE;
  const style = ROOF_STYLES[roof];
  if (!style) throw new Error(`Unknown roof style: ${roof}`);
  const house = new THREE.Group();
  house.position.set(x, 0, z);
  house.rotation.y = facing;
  const walls = wallHeight - base;
  place(house, new THREE.BoxGeometry(width + 0.3, base, depth + 0.3), materials.stoneBase, [0, base / 2, 0], { receiveShadow: true });
  place(house, new THREE.BoxGeometry(width, walls, depth), materials.plaster, [0, base + walls / 2, 0], { receiveShadow: true });
  addBeams(house, materials.timber, width, depth, wallHeight, 0.3);
  addBeams(house, materials.timber, width, depth, base + 0.25, 0.22);
  const post = new THREE.BoxGeometry(0.24, walls, 0.24);
  for (const px of [-width / 2, -width / 6, width / 6, width / 2]) {
    for (const pz of [depth / 2, -depth / 2]) place(house, post, materials.timber, [px, base + walls / 2, pz]);
  }

  const front = depth / 2;
  addSlidingDoor(house, materials, [0, base + 1.05, front], 1.4, 2.1);
  for (const side of [-1, 1]) addScreen(house, materials, [side * width * 0.33, base + 1.45, front], 1.1, 0.95);
  place(house, new THREE.BoxGeometry(width, 0.12, 0.8), materials.porch, [0, base + 0.06, front + 0.45], { receiveShadow: true });

  const shape = { halfWidth: width / 2 + style.overhang, halfDepth: depth / 2 + style.overhang, ...style };
  addRoof(house, roof === 'thatch' ? materials.thatch : materials.roof, shape, wallHeight + 0.15,
    roof === 'thatch' ? materials.timber : materials.roof);
  if (roof === 'thatch') addRidgeLogs(house, materials.timber, shape, wallHeight + 0.15);
  scene.add(house);
  return mergeByMaterial(house);
}

/** The five-storey pagoda: each storey narrower than the last under its own wide roof, crowned by a bronze spire. */
export function buildPagoda(scene, materials) {
  const { x, z, platform, base, tiers, shrink, tierHeight, overhang, spire } = PAGODA;
  const pagoda = new THREE.Group();
  pagoda.position.set(x, 0, z);
  const plinth = 0.6;
  place(pagoda, new THREE.BoxGeometry(platform, plinth, platform), materials.stoneBase, [0, plinth / 2, 0], { receiveShadow: true });
  let floor = plinth;
  for (let tier = 0; tier < tiers; tier++) {
    const size = base * shrink ** tier;
    const body = tierHeight - PAGODA_ROOF.thickness - 0.25;
    place(pagoda, new THREE.BoxGeometry(size, body, size), materials.plaster, [0, floor + body / 2, 0], { receiveShadow: true });
    const post = new THREE.BoxGeometry(0.26, body, 0.26);
    for (const px of [-1, 1]) for (const pz of [-1, 1]) place(pagoda, post, materials.torii, [px * size / 2, floor + body / 2, pz * size / 2]);
    addBeams(pagoda, materials.timber, size, size, floor + body, 0.3);
    if (tier === 0) addScreen(pagoda, materials, [0, floor + 1.1, size / 2], 1.3, 1.8);
    const half = size / 2 + overhang * (0.85 + 0.15 * shrink ** tier);
    addRoof(pagoda, materials.roof, { halfWidth: half, halfDepth: half, ...PAGODA_ROOF }, floor + body + 0.2, null);
    floor += tierHeight;
  }
  addSpire(pagoda, materials.bronze, floor - 0.2, spire);
  scene.add(pagoda);
  return mergeByMaterial(pagoda);
}

/** The finial (sorin): a bronze mast with nine rings and a jewel on top. */
function addSpire(group, bronze, bottom, height) {
  const RINGS = 9;
  place(group, new THREE.BoxGeometry(0.7, 0.4, 0.7), bronze, [0, bottom + 0.2, 0]);
  place(group, new THREE.CylinderGeometry(0.09, 0.12, height, 6), bronze, [0, bottom + height / 2, 0]);
  const ring = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 10);
  for (let i = 0; i < RINGS; i++) place(group, ring, bronze, [0, bottom + 0.9 + i * (height * 0.55) / RINGS, 0]);
  place(group, new THREE.SphereGeometry(0.22, 8, 6), bronze, [0, bottom + height + 0.1, 0]);
}

/** The plaza well: a stone ring, two posts, a little curved roof and the bucket's pulley. */
export function buildWell(scene, materials) {
  const { x, z, radius } = WELL;
  const well = new THREE.Group();
  well.position.set(x, 0, z);
  place(well, new THREE.CylinderGeometry(radius, radius * 1.05, 0.8, 16, 1, true), materials.stone, [0, 0.4, 0]);
  const surface = place(well, new THREE.CircleGeometry(radius * 0.9, 16), materials.water, [0, 0.5, 0], FLAT);
  surface.rotation.x = -Math.PI / 2;
  const post = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  for (const side of [-1, 1]) place(well, post, materials.timber, [side * radius, 1.1, 0]);
  place(well, new THREE.BoxGeometry(radius * 2 + 0.3, 0.14, 0.14), materials.timber, [0, 1.9, 0]);
  const pulley = place(well, new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), materials.timber, [0, 1.72, 0]);
  pulley.rotation.x = Math.PI / 2;
  addRoof(well, materials.roof, { halfWidth: radius + 0.6, halfDepth: 0.85, height: 0.6, sag: 1.3, upturn: 0.25, hip: 1.3 },
    2.2, materials.roof, 0.12);
  scene.add(well);
  mergeByMaterial(well);
}

/** The torii at the south entrance: red pillars, a tie beam, a centre strut and a top beam curving up at both ends. */
export function buildTorii(scene, { torii, roof }) {
  const { x, z, halfSpan, height } = TORII;
  const gate = new THREE.Group();
  gate.position.set(x, 0, z);
  const pillar = new THREE.CylinderGeometry(0.22, 0.28, height, 10);
  for (const side of [-1, 1]) {
    place(gate, pillar, torii, [side * halfSpan, height / 2, 0]);
    // Black footings where the posts meet the ground.
    place(gate, new THREE.CylinderGeometry(0.32, 0.34, 0.5, 10), roof, [side * halfSpan, 0.25, 0]);
  }
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 0.8, 0.22, 0.28), torii, [0, height - 0.9, 0]);
  place(gate, new THREE.BoxGeometry(0.3, 0.6, 0.2), torii, [0, height - 0.5, 0]);
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 1.6, 0.3, 0.42), torii, [0, height, 0]);
  place(gate, new THREE.BoxGeometry(halfSpan * 2 + 1.2, 0.16, 0.55), roof, [0, height + 0.22, 0]);
  // The upswept tips of the top beam.
  for (const side of [-1, 1]) {
    const tip = place(gate, new THREE.BoxGeometry(1.2, 0.18, 0.55), roof, [side * (halfSpan + 1.0), height + 0.34, 0]);
    tip.rotation.z = side * 0.22;
  }
  scene.add(gate);
  return mergeByMaterial(gate);
}

/** Wooden bridges over the stream, with posts along both rails capped by bronze onion knobs (giboshi). */
export function buildBridges(scene, { timber, fence, bronze, wood }) {
  const span = STREAM.halfWidth * 2 + 1.6;
  const bridges = new THREE.Group();
  const post = new THREE.BoxGeometry(0.16, 0.9, 0.16);
  const knob = new THREE.SphereGeometry(0.12, 8, 6);
  for (const { x, halfWidth } of BRIDGES) {
    place(bridges, new THREE.BoxGeometry(halfWidth * 2, 0.2, span), wood, [x, 0.12, STREAM.z], { receiveShadow: true });
    const rail = new THREE.BoxGeometry(0.1, 0.08, span);
    for (const side of [-1, 1]) {
      const railX = x + side * halfWidth;
      place(bridges, rail, fence, [railX, 0.85, STREAM.z]);
      for (const offset of [-span / 2, 0, span / 2]) {
        place(bridges, post, timber, [railX, 0.45, STREAM.z + offset]);
        place(bridges, knob, bronze, [railX, 0.98, STREAM.z + offset]);
      }
    }
  }
  scene.add(bridges);
  mergeByMaterial(bridges);
}

/** Every stone lantern (toro) in one merged group: footing, post, a glowing fire box and a wide cap with a knob. */
export function buildStoneLanterns(scene, { stone, lanternGlow }, lanterns) {
  const group = new THREE.Group();
  const parts = Object.freeze({
    foot: new THREE.CylinderGeometry(0.4, 0.46, 0.25, 6),
    post: new THREE.CylinderGeometry(0.13, 0.16, 0.75, 8),
    shelf: new THREE.CylinderGeometry(0.38, 0.3, 0.14, 6),
    fire: new THREE.BoxGeometry(0.42, 0.38, 0.42),
    cap: new THREE.ConeGeometry(0.68, 0.36, 6),
    brim: new THREE.CylinderGeometry(0.68, 0.68, 0.06, 6),
    knob: new THREE.SphereGeometry(0.11, 8, 6),
  });
  for (const { x, z } of lanterns) {
    place(group, parts.foot, stone, [x, 0.125, z]);
    place(group, parts.post, stone, [x, 0.62, z]);
    place(group, parts.shelf, stone, [x, 1.06, z]);
    place(group, parts.fire, lanternGlow, [x, 1.32, z], FLAT);
    place(group, parts.brim, stone, [x, 1.54, z]);
    place(group, parts.cap, stone, [x, 1.74, z]);
    place(group, parts.knob, stone, [x, 1.98, z]);
  }
  scene.add(group);
  mergeByMaterial(group);
}

/** Dark beams wrapped round a footprint at height `y` (centre of the band). */
function addBeams(group, timber, width, depth, y, height) {
  place(group, new THREE.BoxGeometry(width + 0.14, height, depth + 0.14), timber, [0, y, 0]);
}

/** A paper screen glowing from inside, with its wooden lattice, facing +z at `at`. */
function addScreen(group, { glass, timber }, [x, y, z], width, height) {
  place(group, new THREE.PlaneGeometry(width, height), glass, [x, y, z + 0.02], FLAT);
  const front = z + 0.02 + LATTICE.proud;
  const columns = Math.max(2, Math.round(width / 0.45));
  const rows = Math.max(2, Math.round(height / 0.5));
  const upright = new THREE.BoxGeometry(LATTICE.bar, height, LATTICE.bar);
  const crossbar = new THREE.BoxGeometry(width, LATTICE.bar, LATTICE.bar);
  // The lattice casts shadows like the other timber, so it merges into the same draw call.
  for (let i = 0; i <= columns; i++) place(group, upright, timber, [x - width / 2 + (width * i) / columns, y, front]);
  for (let i = 0; i <= rows; i++) place(group, crossbar, timber, [x, y - height / 2 + (height * i) / rows, front]);
}

/** A dark sliding door of vertical boards. */
function addSlidingDoor(group, { door, timber }, [x, y, z], width, height) {
  place(group, new THREE.PlaneGeometry(width, height), door, [x, y, z + 0.02], FLAT);
  const board = new THREE.BoxGeometry(0.06, height, 0.05);
  for (let i = 0; i <= 4; i++) place(group, board, timber, [x - width / 2 + (width * i) / 4, y, z + 0.05]);
}

/** A curved roof (roofs.js) with its eaves at height `y`, and its ridge when `ridgeMaterial` is given. */
function addRoof(group, material, shape, y, ridgeMaterial, thickness = shape.thickness) {
  place(group, createRoofGeometry(shape, thickness), material, [0, y, 0]);
  const ridge = ridgeMaterial && createRidgeGeometry(shape);
  if (ridge) place(group, ridge, ridgeMaterial, [0, y, 0]);
}

/** Thatch is held down along its ridge by short crossed logs. */
function addRidgeLogs(group, timber, shape, y) {
  const length = 2 * (shape.halfWidth - shape.halfDepth / shape.hip);
  const LOGS = 5;
  const log = new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6);
  for (let i = 0; i < LOGS; i++) {
    const mesh = place(group, log, timber, [-length / 2 + (length * (i + 0.5)) / LOGS, y + shape.height + 0.35, 0]);
    mesh.rotation.x = Math.PI / 2;
  }
}
