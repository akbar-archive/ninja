import * as THREE from 'three';

// One bounding box was too rough: a sakura's box spans its whole canopy down to the ground, so a figure merely near
// the tree (even in front of it) counted as hidden, and a bamboo grove's box covered the gaps between its clumps.
// Instead the shape is the set of small cubes the object's surfaces actually pass through.
// Whole units: half-unit cells made eight times as many to test each frame, and the game lagged behind trees.
// SeeThrough's IN_FRONT_BY covers the overhang.
const CELL = 1;
// Cell indices are packed into one number (no string keys: thousands of triangles are sampled per object).
const OFFSET = 512;
const SPAN = 1024;

const corner = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const point = new THREE.Vector3();
const alongB = new THREE.Vector3();
const alongC = new THREE.Vector3();
const instanceWorld = new THREE.Matrix4();

/** Where a piece of static scenery really is, for asking whether a line of sight passes through it. */
export class OccluderShape {
  #bounds = new THREE.Box3();
  #cells = [];
  #hit = new THREE.Vector3();

  /** @param {THREE.Object3D} root already placed in the scene */
  constructor(root) {
    root.updateWorldMatrix(true, true);
    const keys = new Set();
    root.traverse((object) => {
      if (object.isMesh) sampleMesh(object, keys);
    });
    for (const key of keys) {
      const z = (key % SPAN) - OFFSET;
      const y = (Math.floor(key / SPAN) % SPAN) - OFFSET;
      const x = Math.floor(key / (SPAN * SPAN)) - OFFSET;
      corner.set(x, y, z).multiplyScalar(CELL);
      const cell = new THREE.Box3(corner.clone(), corner.clone().addScalar(CELL));
      this.#cells.push(cell);
      this.#bounds.union(cell);
    }
  }

  /** Whether the ray enters the shape closer than `limit` to its origin (stops at the first such cell: cheap). */
  isEnteredBefore(ray, limit) {
    if (ray.intersectBox(this.#bounds, this.#hit) === null) return false;
    if (this.#hit.distanceTo(ray.origin) >= limit) return false;
    for (const cell of this.#cells) {
      if (ray.intersectBox(cell, this.#hit) !== null && this.#hit.distanceTo(ray.origin) < limit) return true;
    }
    return false;
  }
}

/** Adds the cell of every point sampled across the mesh's triangles (each instance's, for instanced meshes). */
function sampleMesh(mesh, keys) {
  const count = mesh.isInstancedMesh ? mesh.count : 1;
  for (let instance = 0; instance < count; instance++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(instance, instanceWorld);
      instanceWorld.premultiply(mesh.matrixWorld);
    } else {
      instanceWorld.copy(mesh.matrixWorld);
    }
    sampleTriangles(mesh.geometry, instanceWorld, keys);
  }
}

function sampleTriangles(geometry, matrix, keys) {
  const position = geometry.attributes.position;
  const index = geometry.index;
  const corners = index ? index.count : position.count;
  const vertex = (i, target) => target.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
  for (let i = 0; i + 2 < corners; i += 3) {
    vertex(i, a);
    vertex(i + 1, b);
    vertex(i + 2, c);
    // Big triangles (walls, roofs) are sampled on a grid fine enough that no cell they cross is missed.
    const steps = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c)) / CELL));
    alongB.subVectors(b, a);
    alongC.subVectors(c, a);
    for (let u = 0; u <= steps; u++) {
      for (let v = 0; u + v <= steps; v++) {
        point.copy(a).addScaledVector(alongB, u / steps).addScaledVector(alongC, v / steps);
        keys.add(cellKey(point));
      }
    }
  }
}

function cellKey({ x, y, z }) {
  const index = (value) => Math.floor(value / CELL) + OFFSET;
  return (index(x) * SPAN + index(y)) * SPAN + index(z);
}
