// How bright a figure stays while scenery stands between it and the camera: dimmer, but never gone.
// The ninja stays brighter than the enemies: the player must always find him, even deep in bamboo (he is drawn on
// top of everything, so this dim is the only sign he is behind something; 0.85 was too faint to notice).
export const HIDDEN_LEVEL = Object.freeze({ enemy: 0.4, player: 0.6 });

/**
 * Dims a figure (its colour and glow) while it is hidden behind scenery.
 * It owns each material's `color` and `emissiveIntensity`; effects such as hit flashes
 * must use the `emissive` colour, so the two never fight. Needs materials owned by this figure alone.
 */
export class FigureShade {
  #entries = [];
  #hidden = 0;
  #hiddenLevel;

  /**
   * @param {import('three').Object3D} root a fully built figure
   * @param {number} hiddenLevel its brightness when fully behind scenery (HIDDEN_LEVEL)
   */
  constructor(root, hiddenLevel) {
    this.#hiddenLevel = hiddenLevel;
    const seen = new Set();
    root.traverse((object) => {
      const { material } = object;
      if (!object.isMesh || !material?.color || material.isShaderMaterial || seen.has(material)) return;
      seen.add(material);
      this.#entries.push({ material, color: material.color.clone(), glow: material.emissiveIntensity ?? 0 });
    });
  }

  /** @param {number} amount 0 (in plain view) to 1 (fully behind scenery): the figure dims as much */
  setHidden(amount) {
    if (amount === this.#hidden) return;
    this.#hidden = amount;
    const level = 1 - (1 - this.#hiddenLevel) * amount;
    for (const { material, color, glow } of this.#entries) {
      material.color.copy(color).multiplyScalar(level);
      if (material.emissiveIntensity !== undefined) material.emissiveIntensity = glow * level;
    }
  }
}

/** Copies a palette's materials, so one figure can be dimmed or flashed without touching the others. */
export function ownMaterials(materials) {
  return Object.fromEntries(Object.entries(materials).map(([name, value]) => [name, value?.isMaterial ? value.clone() : value]));
}
