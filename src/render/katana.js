import * as THREE from 'three';
import { greyscaleTexture } from './greyscaleTexture.js';

// Tip to pommel, matching the procedural sword so reach and the slash trail still line up.
const LENGTH = 1.32;
const HANDLE_NODE = 'handle_low';
// A real blade is only a few glyphs wide, so it glows evenly (not through the dark damascus texture)
// to stay the brightest line on screen.
const GLOW = 0.85;

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Turns the loaded katana (assets/katana) into a sword held like the procedural one:
 * the middle of the grip at the origin and the blade pointing down -y.
 * Colour is stripped to grey, so the ronin stays black, white and grey.
 * @param {{scene: THREE.Object3D}} asset a loaded glTF
 */
export function createKatana(asset) {
  const model = asset.scene;
  const handle = model.getObjectByName(HANDLE_NODE);
  if (!handle) throw new Error(`Katana model has no '${HANDLE_NODE}' node`);
  dress(model);

  model.updateWorldMatrix(true, true);
  const whole = new THREE.Box3().setFromObject(model);
  const size = whole.getSize(new THREE.Vector3());
  const grip = new THREE.Box3().setFromObject(handle).getCenter(new THREE.Vector3());
  const center = whole.getCenter(new THREE.Vector3());

  // The blade runs along the box's longest side, away from the handle.
  const axis = ['x', 'y', 'z'].reduce((longest, a) => (size[a] > size[longest] ? a : longest));
  const towardTip = new THREE.Vector3().setComponent('xyz'.indexOf(axis), Math.sign(center[axis] - grip[axis]) || 1);

  const pivot = new THREE.Group();
  pivot.add(model);
  model.position.sub(grip);
  pivot.scale.setScalar(LENGTH / size[axis]);
  pivot.quaternion.setFromUnitVectors(towardTip, DOWN);

  const sword = new THREE.Group();
  sword.add(pivot);
  return sword;
}

function dress(model) {
  let material = null;
  model.traverse((object) => {
    if (!object.isMesh) return;
    material ??= new THREE.MeshLambertMaterial({
      map: object.material.map && greyscaleTexture(object.material.map),
      emissive: 0xffffff,
      emissiveIntensity: GLOW,
      side: THREE.DoubleSide,
    });
    object.material = material;
    object.castShadow = true;
  });
  if (!material) throw new Error('Katana model contains no mesh');
}
