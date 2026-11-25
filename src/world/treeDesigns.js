// The village's trees as data, in the shapes of old Japanese gardens, for SwayingTree.
// Coordinates are in units from the foot of the trunk. `trunk` limbs stay put; the `crown` (its branches and
// leaf clumps) springs after the wind from `crown.at`, its pivot height.
// A limb is [x0, y0, z0, x1, y1, z1, radius at the start, radius at the end];
// a clump is [x, y, z, radiusX, radiusY, radiusZ] (a rounded lump, flattened by its radii).

export const TREE_DESIGNS = Object.freeze({
  // Japanese black pine (kuromatsu): a leaning, twisting trunk holding flat clouds of needles on bare branches.
  pine: Object.freeze({
    trunk: [[0, 0, 0, 0.5, 1.6, 0.2, 0.34, 0.27], [0.5, 1.6, 0.2, -0.2, 3.0, 0.1, 0.27, 0.2]],
    crown: {
      at: 3.0,
      limbs: [
        [-0.2, 3.0, 0.1, 0.6, 4.3, -0.1, 0.2, 0.14],
        [0.5, 1.6, 0.2, 2.3, 2.1, 0.6, 0.13, 0.07],
        [-0.2, 3.0, 0.1, -2.0, 3.3, -0.4, 0.12, 0.06],
        [0.6, 4.3, -0.1, 1.9, 4.6, 0.3, 0.1, 0.05],
      ],
      clumps: [
        [2.5, 2.35, 0.6, 1.4, 0.42, 1.1], [-2.2, 3.55, -0.4, 1.3, 0.4, 1.0], [2.0, 4.85, 0.3, 1.1, 0.38, 0.9],
        [0.6, 4.75, -0.1, 1.3, 0.5, 1.1], [-0.6, 4.1, 0.9, 0.9, 0.34, 0.8], [0.7, 3.2, -1.0, 0.9, 0.32, 0.75],
      ],
    },
  }),
  // Cherry (sakura): a short dark trunk splitting into arching limbs under a broad, low cloud of blossom.
  cherry: Object.freeze({
    trunk: [[0, 0, 0, 0.1, 1.4, 0, 0.36, 0.3]],
    crown: {
      at: 1.4,
      limbs: [
        [0.1, 1.4, 0, 1.9, 2.6, 0.5, 0.2, 0.1], [0.1, 1.4, 0, -1.7, 2.5, -0.4, 0.2, 0.1],
        [0.1, 1.4, 0, 0.2, 2.9, -1.6, 0.18, 0.09], [0.1, 1.4, 0, -0.3, 3.0, 1.4, 0.18, 0.09],
      ],
      clumps: [
        [2.2, 3.0, 0.6, 1.5, 0.95, 1.3], [-2.0, 2.9, -0.5, 1.5, 0.9, 1.3], [0.2, 3.3, -1.9, 1.3, 0.85, 1.2],
        [-0.3, 3.4, 1.7, 1.3, 0.85, 1.2], [0, 3.9, 0, 1.9, 1.0, 1.7], [1.2, 3.7, -0.9, 1.1, 0.8, 1.0],
        [-1.2, 3.7, 0.9, 1.1, 0.8, 1.0],
      ],
    },
  }),
  // Japanese maple (momiji): a slender trunk under a rounded, layered crown of many small red tufts.
  maple: Object.freeze({
    trunk: [[0, 0, 0, 0.15, 2.0, 0, 0.24, 0.18]],
    crown: {
      at: 2.0,
      limbs: [
        [0.15, 2.0, 0, 1.3, 3.2, 0.3, 0.11, 0.06], [0.15, 2.0, 0, -1.1, 3.3, -0.2, 0.11, 0.06],
        [0.15, 2.0, 0, 0.1, 3.6, 1.0, 0.1, 0.05],
      ],
      clumps: [
        [1.5, 3.5, 0.3, 1.0, 0.75, 0.9], [-1.3, 3.6, -0.2, 1.0, 0.75, 0.9], [0.1, 3.9, 1.2, 0.95, 0.7, 0.9],
        [0.2, 3.8, -1.2, 0.95, 0.7, 0.9], [0, 4.5, 0, 1.2, 0.8, 1.1], [0.9, 4.2, -0.6, 0.8, 0.6, 0.8],
        [-0.8, 4.3, 0.7, 0.8, 0.6, 0.8], [1.1, 3.0, 1.0, 0.7, 0.5, 0.7], [-1.0, 3.1, -1.0, 0.7, 0.5, 0.7],
      ],
    },
  }),
});
