// Every kind of world surface draws with its own glyph size and its own characters, so the screen is not one
// even grid of identical cells (that even grid tired players' eyes). A material says which style it is;
// the style travels to the glyph shader in the alpha channel of the world pass.

/** Style ids. Anything unmarked (lit windows, lantern fire, embers) writes alpha 1 and reads as LIGHT. */
export const GLYPH_STYLE = Object.freeze({
  ground: 0, grass: 1, wall: 2, roof: 3, wood: 4, water: 5, stone: 6, light: 7,
});

// Indexed by style id. `cell` is the glyph size in fine (figure) cells; `ramp` runs from sparse to dense ink.
export const GLYPH_STYLE_LOOKS = Object.freeze([
  Object.freeze({ cell: 3, ramp: ' .,:;~-+<>=*#HN' }),
  Object.freeze({ cell: 1.5, ramp: ' .`,\'";^vwVW' }),
  Object.freeze({ cell: 2, ramp: ' .:-=+|]H#' }),
  Object.freeze({ cell: 2.5, ramp: ' .-~^=AM' }),
  Object.freeze({ cell: 1.5, ramp: ' ._-=[#' }),
  Object.freeze({ cell: 3, ramp: ' .,-~=' }),
  Object.freeze({ cell: 1.5, ramp: ' .:oO0@' }),
  Object.freeze({ cell: 2, ramp: ' .:+*#@' }),
]);

export const GLYPH_STYLE_COUNT = GLYPH_STYLE_LOOKS.length;

/** The alpha a style writes: the middle of its slot, so filtering and rounding never land in a neighbour's. */
export function glyphStyleCode(style) {
  return (style + 0.5) / GLYPH_STYLE_COUNT;
}

/**
 * Makes a built-in material (e.g. Lambert) write its glyph style into alpha. Keeps any patch it already has.
 * The patch lives in onBeforeCompile and customProgramCacheKey, so copy both when cloning (SeeThrough does).
 */
export function markGlyphStyle(material, style) {
  const previousPatch = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const code = glyphStyleCode(style).toFixed(4);
  material.onBeforeCompile = (shader, renderer) => {
    previousPatch.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>', `#include <dithering_fragment>\n  gl_FragColor.a = ${code};`);
  };
  // Each style compiles its own program; the previous key keeps other patches (the grass sway) apart too.
  material.customProgramCacheKey = () => `${previousKey}|glyph-style-${style}`;
  return material;
}
