import * as THREE from 'three';

// The bow and arrow models (assets/weapons/, grab3d CC0) lie flat with their long axis along x. These turn them into
// the archer's frame: the bow upright with its grip at the origin, its belly toward +z (where the archer faces) and
// its string behind; the arrow pointing +z with its nock at the origin.
// The bow is the code-built one's height, so the archer's pose still fits it; the arrow keeps the real 120 : 75 ratio.
const BOW_HEIGHT = 1.1;
// The model's own string is cut out (code draws one that pulls back on the draw): the triangles behind the limbs and
// away from the tips. Measured on the model: the string lies at z -0.16, the limbs reach that only at |x| > 0.45.
const STRING_CUT = Object.freeze({ behindZ: -0.135, withinX: 0.42 });

/**
 * @param {{scene: THREE.Object3D}|null} asset the loaded bow
 * @returns {{geometry: THREE.BufferGeometry, map: THREE.Texture|null, tipHalfHeight: number, stringZ: number}|null}
 *   tips: where the string is tied (x 0, y ±tipHalfHeight, z stringZ)
 */
export function bowParts(asset) {
  const source = firstMesh(asset);
  if (!source) return null;
  const geometry = withoutString(source.geometry.toNonIndexed());
  geometry.computeBoundingBox();
  // Copied: moving the geometry recomputes its bounding box in place.
  const min = geometry.boundingBox.min.clone();
  const max = geometry.boundingBox.max.clone();
  const scale = BOW_HEIGHT / (max.x - min.x);
  // Upright: x (the long axis) becomes y; the flat thickness (y) becomes x, centred; the riser's front at z 0.
  geometry.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -max.z);
  geometry.rotateZ(Math.PI / 2);
  geometry.scale(scale, scale, scale);
  // The tips, where the string is tied, are the rearmost points.
  return { geometry, map: source.material.map ?? null, tipHalfHeight: BOW_HEIGHT / 2, stringZ: (min.z - max.z) * scale };
}

/**
 * @param {{scene: THREE.Object3D}|null} asset the loaded arrow
 * @param {number} length how long it is made, nock to tip
 * @returns {{geometry: THREE.BufferGeometry, map: THREE.Texture|null}|null}
 */
export function arrowParts(asset, length) {
  const source = firstMesh(asset);
  if (!source) return null;
  const geometry = source.geometry.clone();
  geometry.computeBoundingBox();
  const min = geometry.boundingBox.min.clone();
  const max = geometry.boundingBox.max.clone();
  const scale = length / (max.x - min.x);
  geometry.translate(-min.x, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  // The tip (+x) turns to +z.
  geometry.rotateY(-Math.PI / 2);
  geometry.scale(scale, scale, scale);
  return { geometry, map: source.material.map ?? null };
}

function firstMesh(asset) {
  let mesh = null;
  asset?.scene.traverse((object) => { if (!mesh && object.isMesh) mesh = object; });
  return mesh;
}

function withoutString(geometry) {
  const positions = geometry.attributes.position.array;
  const kept = [];
  for (let triangle = 0; triangle < positions.length / 9; triangle++) {
    const first = triangle * 9;
    const x = (positions[first] + positions[first + 3] + positions[first + 6]) / 3;
    const z = (positions[first + 2] + positions[first + 5] + positions[first + 8]) / 3;
    const isString = z < STRING_CUT.behindZ && Math.abs(x) < STRING_CUT.withinX;
    if (!isString) kept.push(triangle);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    const values = new Float32Array(kept.length * 3 * size);
    kept.forEach((triangle, i) => values.set(attribute.array.subarray(triangle * 3 * size, (triangle + 1) * 3 * size), i * 3 * size));
    out.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  return out;
}
