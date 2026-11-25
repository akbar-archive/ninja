// How bright a figure stays while scenery stands between it and the camera: dimmer, but never gone.
const HIDDEN_LEVEL = 0.45;

/**
 * Dims a figure (its colour and glow) while it is hidden behind scenery.
 * It owns each material's `color` and `emissiveIntensity`; effects such as hit flashes
 * must use the `emissive` colour, so the two never fight. Needs materials owned by this figure alone.
 */
export class FigureShade {
  #entries = [];
  #hidden = false;

  /** @param {import('three').Object3D} root a fully built figure */
  constructor(root) {
    const seen = new Set();
    root.traverse((object) => {
      const { material } = object;
      if (!object.isMesh || !material?.color || material.isShaderMaterial || seen.has(material)) return;
      seen.add(material);
      this.#entries.push({ material, color: material.color.clone(), glow: material.emissiveIntensity ?? 0 });
    });
  }

  setHidden(hidden) {
    if (hidden === this.#hidden) return;
    this.#hidden = hidden;
    const level = hidden ? HIDDEN_LEVEL : 1;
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
