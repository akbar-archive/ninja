import * as THREE from 'three';

/**
 * Copies a loaded rigged scene so several figures can animate independently. Geometry and textures are shared;
 * each copy gets its own bones, rebound to its own skeleton (a plain clone would keep pointing at the original's).
 */
export function cloneRig(source) {
  const copy = source.clone(true);
  const copyOf = new Map();
  pairUp(source, copy, copyOf);
  copy.traverse((object) => {
    if (!object.isSkinnedMesh) return;
    const { skeleton, bindMatrix } = object;
    const bones = skeleton.bones.map((bone) => copyOf.get(bone));
    object.bind(new THREE.Skeleton(bones, skeleton.boneInverses), bindMatrix);
  });
  return copy;
}

function pairUp(original, copy, copyOf) {
  copyOf.set(original, copy);
  original.children.forEach((child, i) => pairUp(child, copy.children[i], copyOf));
}
