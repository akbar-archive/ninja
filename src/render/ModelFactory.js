import * as THREE from 'three';
import { GltfCreatureModel } from './GltfCreatureModel.js';
import { GltfNinjaModel } from './GltfNinjaModel.js';
import { HumanoidModel } from './HumanoidModel.js';
import { NOCKED_ARROW_LENGTH } from './Bow.js';
import { arrowParts, bowParts } from './weaponParts.js';
import { createKatana } from './katana.js';

// The ninja is pure black, white and grey, as in the demo; the enemies keep their own colours.
const NINJA_PALETTE = Object.freeze({ robe: 0x8c8c8c, trim: 0x161616, hat: 0xd8d8d8, blade: 0xbcbcbc });
// How tall each enemy stands (the ninja is 2.1) and how much it glows in the dark.
const ENEMY_LOOKS = Object.freeze({
  // Goblins are small and dark-skinned: a stronger glow keeps them from melting into the ground.
  goblin: Object.freeze({ name: 'Goblin', height: 1.35, glow: 0.6, pose: 'chop' }),
  // Trolls smash with both fists overhead.
  troll: Object.freeze({ name: 'Troll', height: 3.2, glow: 0.3, pose: 'chop', twoHanded: true }),
  // A skeleton warrior with the bow model (a code-built string pulls back on the draw).
  archer: Object.freeze({ name: 'Skeleton', height: 1.9, glow: 0.45, pose: 'archer' }),
  // The boss: a huge orc with a club built in code.
  boss: Object.freeze({ name: 'Orc', height: 3.5, glow: 0.4, pose: 'boss' }),
});
const NINJA_HEIGHT = 2.1;
// Chunks of a cut body: its average texture colour, plus a darker shade of it.
const CHUNK_SHADE = 0.55;

/** Builds characters from assets, geometry and materials loaded or created once and shared by every instance. */
export class ModelFactory {
  #register;
  #ninjaAsset;
  #katanaAsset;
  #enemyAssets;
  #bodies;
  #gear;
  #humanoidGeometry = HumanoidModel.createGeometry();
  #ninjaMaterials = HumanoidModel.createMaterials(NINJA_PALETTE);

  /**
   * @param {(root: THREE.Object3D) => void} register called with every new figure (e.g. to draw it in fine glyphs)
   * @param {{ninja: object|null, katana: object|null, goblin: object, troll: object, skeleton: object|null,
   *   orc: object|null, bow: object|null, arrow: object|null}} assets loaded glTFs. Without a ninja or katana the
   *   procedural body or sword stands in, without the bow or arrow a code-built one;
   *   without the skeleton or the orc the archer is a goblin and the boss a troll; goblin and troll are required.
   */
  constructor(register, { ninja, katana, goblin, troll, skeleton, orc, bow, arrow }) {
    this.#register = register;
    // Made ready once and shared by every archer's bow; without a model, the bow builds a stand-in.
    this.#gear = Object.freeze({ bow: bowParts(bow), arrow: arrowParts(arrow, NOCKED_ARROW_LENGTH) });
    this.#ninjaAsset = ninja;
    this.#katanaAsset = katana;
    this.#enemyAssets = { goblin, troll, archer: skeleton ?? goblin, boss: orc ?? troll };
    this.#bodies = {};
    for (const [kind, asset] of Object.entries(this.#enemyAssets)) {
      if (!asset) throw new Error(`The ${kind} model is required`);
      const main = tinted(averageColorOf(asset.scene), ENEMY_LOOKS[kind].tint);
      this.#bodies[kind] = Object.freeze({
        colors: Object.freeze([main, darker(main, CHUNK_SHADE)]),
        scale: ENEMY_LOOKS[kind].height / NINJA_HEIGHT,
        height: ENEMY_LOOKS[kind].height,
      });
    }
  }

  /** Only one ninja can be made from the loaded asset; it is the player. */
  createNinja() {
    const model = this.#ninjaAsset
      ? new GltfNinjaModel(this.#ninjaAsset, this.#humanoidGeometry, this.#ninjaMaterials,
        this.#katanaAsset && createKatana(this.#katanaAsset))
      : new HumanoidModel(this.#humanoidGeometry, this.#ninjaMaterials);
    this.#ninjaAsset = this.#katanaAsset = null;
    return this.#registered(model);
  }

  /** @param {'goblin'|'troll'|'archer'|'boss'} kind */
  createEnemy(kind) {
    const asset = this.#enemyAssets[kind];
    if (!asset) throw new Error(`Unknown enemy kind: ${kind}`);
    return this.#registered(new GltfCreatureModel(asset, ENEMY_LOOKS[kind], this.#gear));
  }

  /** The arrow model made ready, for the arrows in flight (ArrowMeshes); null if it failed to load. */
  get arrowModel() { return this.#gear.arrow; }

  /** What a cut body of this kind breaks into: its colours and its size next to the ninja (Gibs.burst). */
  bodyOf(kind) {
    const body = this.#bodies[kind];
    if (!body) throw new Error(`Unknown enemy kind: ${kind}`);
    return body;
  }

  #registered(model) {
    this.#register(model.root);
    return model;
  }
}

// The base-colour texture, shrunk to this many pixels a side, is averaged into one colour.
const AVERAGE_SAMPLE = 16;

/** The average colour of a model's base texture, so its chunks match it whatever its artwork. */
function averageColorOf(scene) {
  let map = null;
  scene.traverse((object) => { map ??= object.material?.map ?? null; });
  if (!map?.image) return 0x808080;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVERAGE_SAMPLE;
  const context = canvas.getContext('2d');
  context.drawImage(map.image, 0, 0, AVERAGE_SAMPLE, AVERAGE_SAMPLE);
  const { data } = context.getImageData(0, 0, AVERAGE_SAMPLE, AVERAGE_SAMPLE);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c];
  const pixels = data.length / 4;
  return new THREE.Color().setRGB(...sum.map((total) => total / pixels / 255), THREE.SRGBColorSpace).getHex();
}

function tinted(hex, tint = 0xffffff) {
  return new THREE.Color(hex).multiply(new THREE.Color(tint)).getHex();
}

function darker(hex, share) {
  return new THREE.Color(hex).multiplyScalar(share).getHex();
}
