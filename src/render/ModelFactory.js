import { DogModel } from './DogModel.js';
import { GltfNinjaModel } from './GltfNinjaModel.js';
import { HumanoidModel } from './HumanoidModel.js';
import { createKatana } from './katana.js';

// The ninja is pure black, white and grey, as in the demo; only the soldiers carry colour.
const NINJA_PALETTE = Object.freeze({ robe: 0x8c8c8c, trim: 0x161616, hat: 0xd8d8d8, blade: 0xbcbcbc });
const SOLDIER_PALETTE = Object.freeze({ robe: 0x8a1c22, trim: 0x1c0a0c, hat: 0x5a1418, blade: 0x9a9a9a });
const DOG_PALETTE = Object.freeze({ fur: 0xa86c44, dark: 0x3b2418, eyes: 0xff3b2f });
// What a cut body breaks into, main colour first.
const CHUNK_COLORS = Object.freeze({
  soldier: Object.freeze([SOLDIER_PALETTE.robe, SOLDIER_PALETTE.trim, SOLDIER_PALETTE.hat]),
  dog: Object.freeze([DOG_PALETTE.fur, DOG_PALETTE.dark]),
});

/** Builds characters from geometry and materials created once and shared by every instance. */
export class ModelFactory {
  #register;
  #ninjaAsset;
  #katanaAsset;
  #humanoidGeometry = HumanoidModel.createGeometry();
  #dogGeometry = DogModel.createGeometry();
  #ninjaMaterials = HumanoidModel.createMaterials(NINJA_PALETTE);
  #soldierMaterials = HumanoidModel.createMaterials(SOLDIER_PALETTE);
  #dogMaterials = DogModel.createMaterials(DOG_PALETTE);

  /**
   * @param {(root: THREE.Object3D) => void} register called with every new figure (e.g. to draw it in fine glyphs)
   * @param {{scene: THREE.Object3D, animations: THREE.AnimationClip[]} | null} ninjaAsset the loaded rigged ninja,
   *   or null to fall back to the procedural body
   * @param {{scene: THREE.Object3D} | null} [katanaAsset] the loaded katana for the rigged ninja, or null for the built-in sword
   */
  constructor(register, ninjaAsset, katanaAsset = null) {
    this.#register = register;
    this.#ninjaAsset = ninjaAsset;
    this.#katanaAsset = katanaAsset;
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

  createSoldier() {
    return this.#registered(new HumanoidModel(this.#humanoidGeometry, this.#soldierMaterials));
  }

  /** @param {'soldier'|'dog'} kind */
  chunkColorsOf(kind) {
    const colors = CHUNK_COLORS[kind];
    if (!colors) throw new Error(`No chunk colours for kind: ${kind}`);
    return colors;
  }

  createDog() {
    return this.#registered(new DogModel(this.#dogGeometry, this.#dogMaterials));
  }

  #registered(model) {
    this.#register(model.root);
    return model;
  }
}
