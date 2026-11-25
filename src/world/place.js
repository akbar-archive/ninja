import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';

/**
 * Adds a mesh to `parent` at (x, y, z). Scenery casts shadows unless told otherwise
 * (flat decals and glowing panes should not).
 */
export function place(parent, geometry, material, [x, y, z], { castShadow = true, receiveShadow = false, rotationY = 0 } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/** A flat piece lying on the ground (a path, the plaza, water), slightly raised to avoid flicker. */
export function placeFlat(parent, geometry, material, [x, height, z]) {
  const mesh = place(parent, geometry, material, [x, height, z], { castShadow: false, receiveShadow: true });
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Merges every plain mesh under `group` into one mesh per material (and shadow setting), in the group's own space:
 * a building of fifty pieces becomes a handful of draw calls. Call once the group is fully built and placed.
 */
export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const meshes = [];
  group.traverse((object) => { if (object.isMesh && !object.isInstancedMesh) meshes.push(object); });
  for (const mesh of meshes) {
    const key = `${mesh.material.uuid}/${mesh.castShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: mesh.material, castShadow: mesh.castShadow, receiveShadow: false, parts: [] });
    const bucket = buckets.get(key);
    bucket.receiveShadow ||= mesh.receiveShadow;
    bucket.parts.push(normalized(mesh.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toGroup, mesh.matrixWorld)));
    mesh.removeFromParent();
  }
  for (const { material, castShadow, receiveShadow, parts } of buckets.values()) {
    const merged = new THREE.Mesh(mergeGeometries(parts), material);
    merged.castShadow = castShadow;
    merged.receiveShadow = receiveShadow;
    group.add(merged);
  }
  return group;
}

/** A copy with only what every builder's geometry shares (indexed position, normal, uv), so all of them merge. */
function normalized(geometry) {
  const copy = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = geometry.getAttribute(name);
    if (!attribute) throw new Error(`Scenery geometry without ${name} cannot be merged`);
    copy.setAttribute(name, attribute.clone());
  }
  const count = copy.getAttribute('position').count;
  copy.setIndex(geometry.index ? geometry.index.clone() : [...Array(count).keys()]);
  return copy;
}
