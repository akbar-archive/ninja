import * as THREE from 'three';
import { BAMBOO_GROVES, BOUNDS, BRIDGES, HALL, PAGODA, PLAZA, STREAM, TORII } from './layout.js';
import { placeFlat } from './place.js';

// Builders for the ground and growing things. Like buildings.js, they place what layout.js describes.

const GROUND_SIZE = 160;
const PATH_WIDTH = 3;
const GRASS = Object.freeze({ blades: 3000, fallenLeaves: 90, depth: 16 });
const BAMBOO = Object.freeze({ stalksPerGrove: 70, radius: 0.09, minHeight: 6, maxHeight: 9.5 });
const FENCE = Object.freeze({ postSpacing: 2.2, postHeight: 1.1, railHeights: Object.freeze([0.4, 0.9]) });

/** The village floor, the lighter stone plaza and the paths linking temple, plaza, bridge and torii. */
export function buildGround(scene, materials) {
  placeFlat(scene, new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), materials.ground, [0, 0, 0]);
  placeFlat(scene, new THREE.CircleGeometry(PLAZA.radius, 40), materials.plaza, [PLAZA.x, 0.015, PLAZA.z]);

  const templeFront = HALL.centerZ + HALL.depth / 2 + HALL.porchDepth;
  const segments = [
    [templeFront, PLAZA.z - PLAZA.radius],
    [PLAZA.z + PLAZA.radius, TORII.z + 2],
  ];
  for (const [fromZ, toZ] of segments) {
    placeFlat(scene, new THREE.PlaneGeometry(PATH_WIDTH, toZ - fromZ), materials.path, [0, 0.01, (fromZ + toZ) / 2]);
  }
  // Side lanes: to the east and west bridges, up to the pagoda, and along the east street.
  const lane = (x, fromZ, toZ, width = PATH_WIDTH * 0.8) =>
    placeFlat(scene, new THREE.PlaneGeometry(width, toZ - fromZ), materials.path, [x, 0.01, (fromZ + toZ) / 2]);
  const bridgeLandingZ = STREAM.z - STREAM.halfWidth;
  lane(BRIDGES[1].x, bridgeLandingZ - 12, bridgeLandingZ);
  lane(BRIDGES[2].x, bridgeLandingZ - 10, bridgeLandingZ);
  lane(PAGODA.x, PAGODA.z + PAGODA.platform / 2, PAGODA.z + PAGODA.platform / 2 + 9, PATH_WIDTH);
  lane(34.5, BOUNDS.minZ + 3, 2);
}

/** The stream: dark water along its whole length (bridges sit on top) with a speckle that can scroll. */
export function buildStream(scene, materials) {
  const length = GROUND_SIZE;
  return placeFlat(scene, new THREE.PlaneGeometry(length, STREAM.halfWidth * 2), materials.water, [0, 0.03, STREAM.z]);
}

/** South of the stream: a field of short grass and fallen leaves, instanced into two draw calls. */
export function buildGrassField(scene, materials) {
  const startZ = STREAM.z + STREAM.halfWidth + 0.2;
  placeFlat(scene, new THREE.PlaneGeometry(GROUND_SIZE, GRASS.depth * 2), materials.grass, [0, 0.012, startZ + GRASS.depth]);
  const bladeGeometry = new THREE.ConeGeometry(0.05, 0.35, 3).translate(0, 0.17, 0);
  scatter(scene, bladeGeometry, materials.blade, GRASS.blades, startZ, 0.6);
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

/**
 * Dense bamboo in the north corners: tall thin stalks, one instanced draw call per grove
 * (separate, so each grove can turn see-through on its own). Returns the groves.
 */
export function buildBamboo(scene, materials) {
  const stalk = new THREE.CylinderGeometry(BAMBOO.radius, BAMBOO.radius * 1.2, 1, 6).translate(0, 0.5, 0);
  return BAMBOO_GROVES.map((grove) => buildGrove(scene, stalk, materials.bamboo, grove));
}

function buildGrove(scene, geometry, material, [x, z, halfX, halfZ]) {
  const stalks = new THREE.InstancedMesh(geometry, material, BAMBOO.stalksPerGrove);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const lean = new THREE.Euler();
  for (let i = 0; i < BAMBOO.stalksPerGrove; i++) {
    position.set(x + (Math.random() * 2 - 1) * halfX, 0, z + (Math.random() * 2 - 1) * halfZ);
    // Stalks lean a little, never all the same way.
    rotation.setFromEuler(lean.set((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12));
    const height = BAMBOO.minHeight + Math.random() * (BAMBOO.maxHeight - BAMBOO.minHeight);
    scale.set(1, height, 1);
    stalks.setMatrixAt(i, matrix.compose(position, rotation, scale));
  }
  stalks.castShadow = true;
  scene.add(stalks);
  return stalks;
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
