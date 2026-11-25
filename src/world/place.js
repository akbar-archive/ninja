import * as THREE from 'three';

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

/** A triangular roof prism running along x, `span` deep, sitting with its base at y = 0. */
export function createRoofGeometry(length, span, height) {
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, 0);
  shape.lineTo(span / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geometry.translate(0, 0, -length / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}
