import * as THREE from 'three';
import { BAMBOO_GROVES, BOUNDS, PATHS, PLAZA, STREAM, TREES } from './layout.js';
import { mergeByMaterial, place, placeFlat } from './place.js';
import { createRandom } from '../rules/random.js';
import { bendWithBodies } from './BendingCover.js';

// Builders for the ground and growing things. Like buildings.js, they place what layout.js describes.

const GROUND_SIZE = 160;
const PATH_WIDTH = 3;
const GRASS = Object.freeze({ fallenLeaves: 90, depth: 16 });
// Groves: leafy model clumps (scaled evenly) plus thin bare culms (only their height scales) rising between them.
const BAMBOO = Object.freeze({
  seed: 9001, radius: 0.09, clumpTint: 0.9, clumpsPerGrove: 8, culmsBetweenClumps: 24, culmsAlone: 70,
  clump: Object.freeze({ minHeight: 5.5, maxHeight: 7.5, widen: true }),
  culm: Object.freeze({ minHeight: 6.5, maxHeight: 9.5, widen: false }),
  // How bamboo gives way (world/BendingCover.js): it sways gently, and a body walking through leans the stems
  // aside from well beyond its own size (a clump is wide), springing back as it passes.
  give: Object.freeze({ height: 1, sway: 0.05, pushLean: 0.3, flatten: 0.05, reach: 2.4 }),
});
const FENCE = Object.freeze({ postSpacing: 2.2, postHeight: 1.1, railHeights: Object.freeze([0.4, 0.9]) });

/** The village floor, the lighter stone plaza and the paths linking temple, plaza, bridge and torii. */
export function buildGround(scene, materials) {
  placeFlat(scene, new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), materials.ground, [0, 0, 0]);
  placeFlat(scene, new THREE.CircleGeometry(PLAZA.radius, 40), materials.plaza, [PLAZA.x, 0.015, PLAZA.z]);

  for (const { minX, maxX, minZ, maxZ } of PATHS) {
    placeFlat(scene, new THREE.PlaneGeometry(maxX - minX, maxZ - minZ), materials.path, [(minX + maxX) / 2, 0.01, (minZ + maxZ) / 2]);
  }
}

/** The stream: flowing water along its whole length (bridges sit on top). */
export function buildStream(scene, materials) {
  const length = GROUND_SIZE;
  return placeFlat(scene, new THREE.PlaneGeometry(length, STREAM.halfWidth * 2), materials.water, [0, 0.03, STREAM.z]);
}

/** South of the stream: a green field strewn with fallen leaves (the swaying tufts are GrassField). */
export function buildGrassField(scene, materials) {
  const startZ = STREAM.z + STREAM.halfWidth + 0.2;
  placeFlat(scene, new THREE.PlaneGeometry(GROUND_SIZE, GRASS.depth * 2), materials.grass, [0, 0.012, startZ + GRASS.depth]);
  const leafGeometry = new THREE.PlaneGeometry(0.28, 0.16).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
  scatter(scene, leafGeometry, materials.fallenLeaf, GRASS.fallenLeaves, startZ, 1);
}

function scatter(scene, geometry, material, count, startZ, heightJitter) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const width = BOUNDS.maxX - BOUNDS.minX + 12;
  for (let i = 0; i < count; i++) {
    position.set((Math.random() - 0.5) * width, 0, startZ + Math.random() * GRASS.depth);
    // Keep the path to the torii clear.
    if (Math.abs(position.x) < PATH_WIDTH / 2) position.x += Math.sign(position.x || 1) * PATH_WIDTH;
    rotation.setFromAxisAngle(up, Math.random() * Math.PI * 2);
    scale.set(1, 1 - heightJitter * 0.5 + Math.random() * heightJitter, 1);
    mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
  }
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Each grove is split into this many patches per side, each fading see-through on its own: fading the whole grove
// when only one clump stood in front of the ninja blanked far more than needed. Two draw calls per patch.
const PATCHES_PER_SIDE = 3;

/**
 * Bamboo in the north corners. A grove is leafy clumps of the downloaded bamboo (assets/trees/bamboo.glb) staggered
 * across it, with tall bare culms rising between and above them. Without the model it is culms only.
 * There is no wall: the ninja and the enemies walk through, and the stems bend aside (BendingCover.js).
 * @param {THREE.Object3D|null} clumpModel the loaded bamboo scene
 * @returns {THREE.Group[]} the patches of every grove (each an occluder of its own)
 */
export function buildBamboo(scene, materials, clumpModel, field) {
  const random = createRandom(BAMBOO.seed);
  const culm = new THREE.CylinderGeometry(BAMBOO.radius, BAMBOO.radius * 1.2, 1, 6).translate(0, 0.5, 0);
  const clumpGeometry = clumpModel ? geometryOf(clumpModel) : null;
  const clumpMaterial = bendWithBodies(new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide, color: new THREE.Color().setScalar(BAMBOO.clumpTint),
  }), field, BAMBOO.give);
  const culmMaterial = bendWithBodies(materials.bamboo, field, BAMBOO.give);
  return BAMBOO_GROVES.flatMap((grove) => {
    const culms = clumpGeometry ? BAMBOO.culmsBetweenClumps : BAMBOO.culmsAlone;
    const plantings = [{ geometry: culm, material: culmMaterial, spots: scatterGrove(random, grove, culms, BAMBOO.culm) }];
    if (clumpGeometry) {
      const spots = scatterGrove(random, grove, BAMBOO.clumpsPerGrove, BAMBOO.clump);
      plantings.push({ geometry: clumpGeometry, material: clumpMaterial, spots });
    }
    return patchesOf(grove, plantings).map((patch) => {
      scene.add(patch);
      return patch;
    });
  });
}

/** The first mesh's geometry in a loaded model (the slimmed bamboo is one mesh, its foot at the origin, height 1). */
function geometryOf(model) {
  let geometry = null;
  model.traverse((object) => { if (!geometry && object.isMesh) geometry = object.geometry; });
  return geometry;
}

/** Where copies of a unit-high geometry stand over a grove, each leaning a little, turned and sized its own way. */
function scatterGrove(random, [x, z, halfX, halfZ], count, { minHeight, maxHeight, widen }) {
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const lean = new THREE.Euler();
  const spots = [];
  for (let i = 0; i < count; i++) {
    const position = new THREE.Vector3(x + (random() * 2 - 1) * halfX, 0, z + (random() * 2 - 1) * halfZ);
    // Never all leaning the same way.
    rotation.setFromEuler(lean.set((random() - 0.5) * 0.12, random() * Math.PI * 2, (random() - 0.5) * 0.12));
    const height = minHeight + random() * (maxHeight - minHeight);
    scale.set(widen ? height : 1, height, widen ? height : 1);
    spots.push({ position, matrix: new THREE.Matrix4().compose(position, rotation, scale) });
  }
  return spots;
}

/** Splits a grove's plantings into a grid of patches, each a group with one instanced mesh per planting. */
function patchesOf([x, z, halfX, halfZ], plantings) {
  const patchOf = ({ position }) => {
    const column = Math.min(PATCHES_PER_SIDE - 1, Math.floor(((position.x - x + halfX) / (2 * halfX)) * PATCHES_PER_SIDE));
    const row = Math.min(PATCHES_PER_SIDE - 1, Math.floor(((position.z - z + halfZ) / (2 * halfZ)) * PATCHES_PER_SIDE));
    return row * PATCHES_PER_SIDE + column;
  };
  const patches = Array.from({ length: PATCHES_PER_SIDE ** 2 }, () => new THREE.Group());
  for (const { geometry, material, spots } of plantings) {
    patches.forEach((patch, index) => {
      const here = spots.filter((spot) => patchOf(spot) === index);
      if (here.length === 0) return;
      const mesh = new THREE.InstancedMesh(geometry, material, here.length);
      here.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
      mesh.castShadow = true;
      patch.add(mesh);
    });
  }
  return patches.filter((patch) => patch.children.length > 0);
}

/** A low wooden fence on the east, west and north edges marks where the village ends. */
export function buildBoundaryFence(scene, materials) {
  // The south edge stays open: the field runs on past the torii into the dark.
  const { minX, maxX, minZ } = BOUNDS;
  const runs = [
    [[minX, minZ], [minX, STREAM.z - STREAM.halfWidth]],
    [[maxX, minZ], [maxX, STREAM.z - STREAM.halfWidth]],
    [[minX, minZ], [maxX, minZ]],
  ];
  const posts = [];
  for (const [[x0, z0], [x1, z1]] of runs) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    for (let d = 0; d <= length; d += FENCE.postSpacing) {
      posts.push([x0 + ((x1 - x0) * d) / length, z0 + ((z1 - z0) * d) / length]);
    }
    for (const height of FENCE.railHeights) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(x1 === x0 ? 0.08 : length, 0.08, x1 === x0 ? length : 0.08),
        materials.fence);
      rail.position.set((x0 + x1) / 2, height, (z0 + z1) / 2);
      scene.add(rail);
    }
  }
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, FENCE.postHeight, 0.14), materials.wood, posts.length);
  const matrix = new THREE.Matrix4();
  posts.forEach(([x, z], i) => postMesh.setMatrixAt(i, matrix.makeTranslation(x, FENCE.postHeight / 2, z)));
  scene.add(postMesh);
}

const GARDEN_STONES = Object.freeze({ perTree: 3, seed: 401, minReach: 0.75, reachRange: 0.5, minSize: 0.16, sizeRange: 0.18 });

/** A few mossy garden stones at the foot of every tree, as in a Japanese garden: one merged mesh. */
export function buildGardenStones(scene, materials) {
  const random = createRandom(GARDEN_STONES.seed);
  const group = new THREE.Group();
  const rock = new THREE.DodecahedronGeometry(1, 0);
  for (const { x, z } of TREES) {
    for (let i = 0; i < GARDEN_STONES.perTree; i++) {
      const angle = random() * Math.PI * 2;
      const reach = GARDEN_STONES.minReach + random() * GARDEN_STONES.reachRange;
      const size = GARDEN_STONES.minSize + random() * GARDEN_STONES.sizeRange;
      const stone = place(group, rock, materials.stone, [x + Math.cos(angle) * reach, size * 0.4, z + Math.sin(angle) * reach],
        { receiveShadow: true, rotationY: random() * Math.PI });
      stone.scale.set(size * 1.3, size * 0.7, size);
    }
  }
  scene.add(group);
  mergeByMaterial(group);
}
