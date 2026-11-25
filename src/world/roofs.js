import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';
import { roofHeightAt } from '../rules/roofShape.js';

// Grid cells per world unit across a roof: enough for the concave curve and the corner sweep to read in glyphs.
const CELLS_PER_UNIT = 1.2;
const MIN_CELLS = 6;
// The ridge tiles and the end tiles (onigawara) that cap it.
const RIDGE = Object.freeze({ height: 0.4, depth: 0.45, endHeight: 0.85, endLength: 0.5 });

/**
 * A Japanese roof as one shell: the curved surface (rules/roofShape.js) with its eaves at y = 0,
 * plus a band of thickness down its edge, so the eaves read as solid. Material should be double-sided.
 * @param {{halfWidth:number, halfDepth:number, height:number, sag:number, upturn:number, hip:number}} shape
 * @param {number} thickness depth of the eave band
 */
export function createRoofGeometry(shape, thickness) {
  const columns = Math.max(MIN_CELLS, Math.round(shape.halfWidth * 2 * CELLS_PER_UNIT));
  // An even count puts a row of vertices right on the ridge.
  const rows = Math.max(MIN_CELLS, Math.round(shape.halfDepth * CELLS_PER_UNIT)) * 2;
  return mergeGeometries([surface(shape, columns, rows), eaveBand(shape, columns, rows, thickness)]);
}

/** The ridge beam with raised end tiles, sitting on top of a roof of `shape` (eaves at y = 0). */
export function createRidgeGeometry(shape) {
  const top = shape.height;
  const length = Math.max(0, 2 * (shape.halfWidth - shape.halfDepth / shape.hip));
  if (length === 0) return null;
  const parts = [new THREE.BoxGeometry(length, RIDGE.height, RIDGE.depth).translate(0, top + RIDGE.height / 2 - 0.1, 0)];
  for (const side of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(RIDGE.endLength, RIDGE.endHeight, RIDGE.depth * 1.3)
      .translate(side * (length / 2), top + RIDGE.endHeight / 2 - 0.1, 0));
  }
  return mergeGeometries(parts);
}

function surface(shape, columns, rows) {
  const { halfWidth, halfDepth } = shape;
  const positions = [];
  const uvs = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const x = -halfWidth + (2 * halfWidth * col) / columns;
      const z = -halfDepth + (2 * halfDepth * row) / rows;
      positions.push(x, roofHeightAt(x, z, shape), z);
      uvs.push(col / columns, row / rows);
    }
  }
  const indices = [];
  const at = (row, col) => row * (columns + 1) + col;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      indices.push(at(row, col), at(row + 1, col), at(row, col + 1), at(row, col + 1), at(row + 1, col), at(row + 1, col + 1));
    }
  }
  return indexedGeometry(positions, uvs, indices);
}

/** A vertical strip hanging from the roof's outer edge. */
function eaveBand(shape, columns, rows, thickness) {
  const { halfWidth, halfDepth } = shape;
  const edge = [];
  const stepX = (2 * halfWidth) / columns;
  const stepZ = (2 * halfDepth) / rows;
  for (let col = 0; col < columns; col++) edge.push([-halfWidth + col * stepX, halfDepth]);
  for (let row = rows; row > 0; row--) edge.push([halfWidth, -halfDepth + row * stepZ]);
  for (let col = columns; col > 0; col--) edge.push([-halfWidth + col * stepX, -halfDepth]);
  for (let row = 0; row < rows; row++) edge.push([-halfWidth, -halfDepth + row * stepZ]);

  const positions = [];
  const uvs = [];
  edge.forEach(([x, z], i) => {
    const y = roofHeightAt(x, z, shape);
    positions.push(x, y, z, x, y - thickness, z);
    uvs.push(i / edge.length, 1, i / edge.length, 0);
  });
  const indices = [];
  for (let i = 0; i < edge.length; i++) {
    const a = i * 2;
    const b = ((i + 1) % edge.length) * 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return indexedGeometry(positions, uvs, indices);
}

function indexedGeometry(positions, uvs, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
