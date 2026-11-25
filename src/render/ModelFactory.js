import { DogModel } from './DogModel.js';
import { HumanoidModel } from './HumanoidModel.js';

const SAMURAI_PALETTE = Object.freeze({ robe: 0xc4c4d2, trim: 0x34343e, hat: 0xfafaf2, blade: 0xf4d6dc });
const SOLDIER_PALETTE = Object.freeze({ robe: 0xc22a32, trim: 0x3a1418, hat: 0x7a1c22, blade: 0xd0d0d0 });
const DOG_PALETTE = Object.freeze({ fur: 0xa86c44, dark: 0x3b2418, eyes: 0xff3b2f });

/** Builds characters from geometry and materials created once and shared by every instance. */
export class ModelFactory {
  #humanoidGeometry = HumanoidModel.createGeometry();
  #dogGeometry = DogModel.createGeometry();
  #samuraiMaterials = HumanoidModel.createMaterials(SAMURAI_PALETTE);
  #soldierMaterials = HumanoidModel.createMaterials(SOLDIER_PALETTE);
  #dogMaterials = DogModel.createMaterials(DOG_PALETTE);

  createSamurai() {
    return new HumanoidModel(this.#humanoidGeometry, this.#samuraiMaterials);
  }

  createSoldier() {
    return new HumanoidModel(this.#humanoidGeometry, this.#soldierMaterials);
  }

  createDog() {
    return new DogModel(this.#dogGeometry, this.#dogMaterials);
  }
}
