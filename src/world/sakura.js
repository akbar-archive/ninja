// The village's trees: downloaded sakura (assets/trees, CC BY 4.0, credited on the title screen).
// Only Jagobo's three are used (one artist, one style, so the village reads as one garden); repeated across the
// spots in layout.js TREES, each copy at its own height and turned its own way so the repeats do not show.

/** Every tree model to load, by name. */
export const SAKURA_MODELS = Object.freeze([
  Object.freeze({ name: 'sakuraGrand', url: './assets/trees/sakura-grand.glb' }),
  Object.freeze({ name: 'sakuraSmallA', url: './assets/trees/sakura-small-a.glb' }),
  Object.freeze({ name: 'sakuraSmallB', url: './assets/trees/sakura-small-b.glb' }),
]);

/**
 * The kinds of tree a spot can ask for (layout.js TREES `kind`): which models (taken in turn) and a height range.
 * The grand, spreading sakura marks the important places; the small ones fill the rest.
 */
export const SAKURA_KINDS = Object.freeze({
  grand: Object.freeze({ models: Object.freeze(['sakuraGrand']), minHeight: 5.8, maxHeight: 7.2 }),
  small: Object.freeze({ models: Object.freeze(['sakuraSmallA', 'sakuraSmallB']), minHeight: 3.8, maxHeight: 5.0 }),
});
