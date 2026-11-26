import * as THREE from 'three';
import { GROUND_COVER_LAYER } from '../render/AsciiRenderer.js';
import { GLYPH_STYLE, markGlyphStyle } from '../render/glyphStyles.js';
import { createRandom } from '../rules/random.js';
import { bendWithBodies } from './BendingCover.js';
import { grassSpots } from './grassSpots.js';
import { COLORS } from './materials.js';

const TUFTS = 7000;
const SEED = 1187;
const TUFT = Object.freeze({ blades: 4, height: 0.75, bladeWidth: 0.09, spread: 0.16, outwardLean: 0.12 });
// Each tuft its own: up to this much taller (a few stand out of the meadow), and one of these tints over its colours
// (plain, lush, dark, dry), so the field is not one even green.
const TALLER_BY = 0.8;
const TINTS = Object.freeze([[1, 1, 1], [0.95, 1.15, 0.9], [0.75, 0.8, 0.75], [1.2, 1.1, 0.7]]);
// A tip is lighter or darker than its tuft's other tips by up to this share.
const TIP_SPREAD = 0.3;
// How the grass gives way (world/BendingCover.js): wind and a passing body lean the tips by these shares of a tuft's
// height, and a body flattens it a little. Gusts roll across in waves that catch the moon, and walked-on grass
// stays flat in trails that slowly rise (the user asked for a livelier meadow).
const GIVE = Object.freeze({
  height: TUFT.height, sway: 0.45, pushLean: 0.8, flatten: 0.45, reach: 1, waves: 0.55, sheen: 1, trample: 1,
});

/**
 * Grass tufts over every open patch of the village and the field: one instanced draw call.
 * They sway in the wind and part around the ninja and the enemies, bending on the GPU.
 * @param {import('./BendingCover.js').BodyField} field where the wind and the bodies are
 * @returns {THREE.InstancedMesh} the tufts, in random order: drawing only the first ones thins the grass evenly
 */
export function plantGrass(scene, field) {
  const spots = grassSpots(TUFTS, createRandom(SEED));
  const material = bendWithBodies(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), field, GIVE);
  const mesh = new THREE.InstancedMesh(createTuftGeometry(createRandom(SEED + 1)), markGlyphStyle(material, GLYPH_STYLE.grass), spots.length);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  const random = createRandom(SEED + 2);
  spots.forEach((spot, i) => {
    rotation.setFromAxisAngle(up, spot.yaw);
    // Squared, so most tufts stay near their size and only a few grow tall.
    scale.set(spot.scale, spot.scale * (1 + TALLER_BY * random() ** 2), spot.scale);
    mesh.setMatrixAt(i, matrix.compose(position.set(spot.x, 0, spot.z), rotation, scale));
    mesh.setColorAt(i, tint.setRGB(...TINTS[Math.floor(random() * TINTS.length)]));
  });
  mesh.receiveShadow = true;
  // The shader moves the tips, so the CPU-side bounds are not trusted for culling.
  mesh.frustumCulled = false;
  mesh.layers.set(GROUND_COVER_LAYER);
  scene.add(mesh);
  return mesh;
}

/** A few thin blades leaning out from one root, dark at the base and lighter at the tip. */
function createTuftGeometry(random) {
  const positions = [];
  const colors = [];
  const root = new THREE.Color(COLORS.grassRoot);
  const tip = new THREE.Color(COLORS.grassTip);
  for (let blade = 0; blade < TUFT.blades; blade++) {
    const angle = (blade / TUFT.blades) * Math.PI * 2 + random();
    const along = { x: Math.cos(angle), z: Math.sin(angle) };
    const across = { x: -along.z, z: along.x };
    const baseX = along.x * TUFT.spread * random();
    const baseZ = along.z * TUFT.spread * random();
    const height = TUFT.height * (0.6 + 0.4 * random());
    const halfWidth = TUFT.bladeWidth / 2;
    positions.push(
      baseX - across.x * halfWidth, 0, baseZ - across.z * halfWidth,
      baseX + across.x * halfWidth, 0, baseZ + across.z * halfWidth,
      baseX + along.x * TUFT.outwardLean, height, baseZ + along.z * TUFT.outwardLean,
    );
    const shade = 1 + TIP_SPREAD * (random() * 2 - 1);
    colors.push(...root.toArray(), ...root.toArray(), ...tip.clone().multiplyScalar(shade).toArray());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Lit like the ground beneath, whichever way a blade faces.
  const up = new Float32Array(positions.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  return geometry;
}
