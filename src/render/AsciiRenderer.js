import * as THREE from 'three';
import { createGlyphAtlas, createStyledGlyphAtlas } from './glyphAtlas.js';
import { GLYPH_STYLE_COUNT, GLYPH_STYLE_LOOKS } from './glyphStyles.js';

/** Objects on this layer (the characters) are drawn with small, dense glyphs; everything else with big ones. */
export const DETAIL_LAYER = 1;
// The player's own figure: drawn last, over everything, so buildings between it and the camera never hide it.
const HERO_LAYER = 2;
/** Scenery faded to see-through: drawn in the world, but left out of the depth pass so figures behind it show. */
export const SEE_THROUGH_LAYER = 3;
/** Low ground cover (grass): drawn in the world pass only. It cannot hide a figure, so the depth pass skips it. */
export const GROUND_COVER_LAYER = 4;
/** Faded fine scenery (trees, bamboo): drawn in a two-step depth/blend pass so overlapping canopy cards blend once. */
export const FADED_FINE_LAYER = 5;
const WORLD_LAYER = 0;

// Glyph ramp ordered from sparse to dense ink: brighter cells get heavier characters.
// Figures read as tight letters; each world surface has its own size and characters (glyphStyles.js).
// In the order edgeGlyph() picks them in the shader.
const OUTLINE_GLYPHS = '|-/\\';
const DETAIL_RAMP = ' .:-=+sizSZ#NW@';
// The biggest world glyph, in fine cells, rounded up: the targets cover whole cells of it.
const LARGEST_STYLE_CELL = Math.ceil(Math.max(...GLYPH_STYLE_LOOKS.map(({ cell }) => cell)));
// Both passes render at twice the fine cell count. A figure cell is one bilinear sample (2x2 texels); a world cell
// averages four bilinear taps spread over its area, so a glyph changes only when its whole area does
// (with fewer samples tiny camera moves flipped glyphs all over the screen and it seemed to crawl).
const SUPERSAMPLE = 2;
// The glyph strips are drawn larger than a cell so characters stay crisp on high-DPI screens.
const ATLAS_SCALE = 3;

const vertexShader = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D worldTexture;
  uniform sampler2D detailTexture;
  uniform sampler2D worldAtlas;
  // Per style: (glyph width in u, row bottom in v, row height in v, glyph count), and its cell size in fine cells.
  uniform vec4 styleRects[${GLYPH_STYLE_COUNT}];
  uniform float styleCells[${GLYPH_STYLE_COUNT}];
  // Per style, the same kind of rect for its outline glyphs (bar, dash, slash, backslash).
  uniform vec4 styleEdgeRects[${GLYPH_STYLE_COUNT}];
  uniform sampler2D detailAtlas;
  uniform vec2 detailCellCount;
  uniform float detailCellPixels;
  uniform float detailGlyphCount;

  // Glyph choice and ink colour are tuned apart: the ground fills with mid-weight glyphs (as in the demo) yet stays dark.
  const float WORLD_EXPOSURE = 2.0;
  const float WORLD_INK_GAIN = 1.1;
  const float DETAIL_EXPOSURE = 2.2;
  const float DETAIL_INK_GAIN = 1.8;
  const float INK_FLOOR = 0.02;
  // The brightest ink stops short of white, which is gentler on the eyes.
  const float INK_CEILING = 0.9;
  // Detail alpha at or below this is ignored as transparent background.
  const float FINE_ALPHA_THRESHOLD = 0.01;
  // Dark world cells stay empty instead of filling the screen with a regular lattice of dots
  // (the even grid everywhere tired players' eyes). Glyphs fade in between these display luminances.
  const float WORLD_BLANK_BELOW = 0.14;
  const float WORLD_FULL_ABOVE = 0.26;
  // Where brightness jumps this much between neighbouring cells (roof eaves, wall corners, path edges),
  // the cell draws an outline glyph along the edge instead, as hand-made ASCII art does.
  const float EDGE_JUMP = 0.12;
  const vec3 LUMA = vec3(0.299, 0.587, 0.114);
  vec3 toDisplay(vec3 linearColor) { return pow(linearColor, vec3(1.0 / 2.2)); }

  float glyphInk(sampler2D atlas, float glyphCount, float luminance, vec2 cellCoord) {
    float glyphIndex = min(floor(luminance * glyphCount), glyphCount - 1.0);
    vec2 inCell = clamp(fract(cellCoord), 0.04, 0.96);
    return texture2D(atlas, vec2((glyphIndex + inCell.x) / glyphCount, inCell.y)).r;
  }

  // Brighten without clipping a channel, so orange stays orange instead of washing out to yellow.
  vec3 inkColor(vec3 color, float gain) {
    float brightest = max(max(color.r, color.g), max(color.b, 1e-3));
    return color * min(gain, 1.0 / brightest) + INK_FLOOR;
  }

  // The curve lifts dark tones so shadowed ground still gets visible glyphs instead of blanks.
  const float GLYPH_CURVE = 0.65;

  float luminanceOf(vec3 color, float exposure) {
    return pow(clamp(dot(color, vec3(0.299, 0.587, 0.114)) * exposure, 0.0, 1.0), GLYPH_CURVE);
  }

  vec3 soften(float ink, vec3 inkTint) {
    return min(ink * inkTint, vec3(INK_CEILING));
  }

  // The mean colour of a world cell: four bilinear taps at its quarter points.
  vec3 worldColorOf(vec2 cornerUv, vec2 sizeUv) {
    return 0.25 * (texture2D(worldTexture, cornerUv + sizeUv * vec2(0.25, 0.25)).rgb
      + texture2D(worldTexture, cornerUv + sizeUv * vec2(0.75, 0.25)).rgb
      + texture2D(worldTexture, cornerUv + sizeUv * vec2(0.25, 0.75)).rgb
      + texture2D(worldTexture, cornerUv + sizeUv * vec2(0.75, 0.75)).rgb);
  }

  float atlasInk(vec4 rect, float glyphIndex, vec2 cellCoord) {
    vec2 inCell = clamp(fract(cellCoord), 0.04, 0.96);
    return texture2D(worldAtlas, vec2((glyphIndex + inCell.x) * rect.x, rect.y + inCell.y * rect.z)).r;
  }

  float styledInk(vec4 rect, float luminance, vec2 cellCoord) {
    return atlasInk(rect, min(floor(luminance * rect.w), rect.w - 1.0), cellCoord);
  }

  // Brightness of a neighbouring cell, from one bilinear tap at its centre (cheap, enough to find edges).
  float cellLuminance(vec2 cell, vec2 sizeUv) {
    return dot(toDisplay(texture2D(worldTexture, (cell + 0.5) * sizeUv).rgb), LUMA);
  }

  // Outline glyph index for a brightness gradient: 0 bar, 1 dash, 2 slash, 3 backslash.
  float edgeGlyph(vec2 gradient) {
    vec2 size = abs(gradient);
    if (size.x > 2.0 * size.y) return 0.0;
    if (size.y > 2.0 * size.x) return 1.0;
    return gradient.x * gradient.y > 0.0 ? 3.0 : 2.0;
  }

  void main() {
    vec2 detailCoord = gl_FragCoord.xy / detailCellPixels;
    vec2 detailCell = floor(detailCoord);
    vec4 figure = texture2D(detailTexture, (detailCell + 0.5) / detailCellCount);

    if (figure.a > 0.5) {
      vec3 color = toDisplay(figure.rgb / figure.a);
      float ink = glyphInk(detailAtlas, detailGlyphCount, luminanceOf(color, DETAIL_EXPOSURE), detailCoord);
      gl_FragColor = vec4(soften(ink, inkColor(color, DETAIL_INK_GAIN)), 1.0);
      return;
    }

    // The surface under this pixel says which style draws it (its material wrote the style into alpha).
    vec2 texels = detailCellCount * float(${SUPERSAMPLE});
    float code = texture2D(worldTexture, (floor(gl_FragCoord.xy / detailCellPixels * float(${SUPERSAMPLE})) + 0.5) / texels).a;
    int style = int(min(floor(code * float(${GLYPH_STYLE_COUNT})), float(${GLYPH_STYLE_COUNT - 1})));
    vec4 rect = styleRects[0];
    vec4 edgeRect = styleEdgeRects[0];
    float cellSize = styleCells[0];
    for (int i = 1; i < ${GLYPH_STYLE_COUNT}; i++) {
      if (i == style) { rect = styleRects[i]; edgeRect = styleEdgeRects[i]; cellSize = styleCells[i]; }
    }

    vec2 styleCoord = detailCoord / cellSize;
    vec2 sizeUv = cellSize / detailCellCount;
    vec2 cell = floor(styleCoord);
    vec3 color = toDisplay(worldColorOf(cell * sizeUv, sizeUv));
    float presence = smoothstep(WORLD_BLANK_BELOW, WORLD_FULL_ABOVE, dot(color, LUMA));
    vec2 gradient = vec2(
      cellLuminance(cell + vec2(1.0, 0.0), sizeUv) - cellLuminance(cell - vec2(1.0, 0.0), sizeUv),
      cellLuminance(cell + vec2(0.0, 1.0), sizeUv) - cellLuminance(cell - vec2(0.0, 1.0), sizeUv));
    // Outlines go on the lit side of an edge only, so they never float on black.
    float ink = presence * (length(gradient) > EDGE_JUMP
      ? atlasInk(edgeRect, edgeGlyph(gradient), styleCoord)
      : styledInk(rect, luminanceOf(color, WORLD_EXPOSURE), styleCoord));
    vec3 worldFrag = soften(ink, inkColor(color, WORLD_INK_GAIN));

    // Partial fine cells (faded scenery with nothing solid behind it in the detail target):
    // lay the fine glyph faintly over the world cell beneath.
    if (figure.a > FINE_ALPHA_THRESHOLD) {
      vec3 fineColor = toDisplay(figure.rgb / figure.a);
      float fineInk = figure.a * glyphInk(detailAtlas, detailGlyphCount, luminanceOf(fineColor, DETAIL_EXPOSURE), detailCoord);
      vec3 fineFrag = soften(fineInk, inkColor(fineColor, DETAIL_INK_GAIN));
      gl_FragColor = vec4(min(worldFrag + fineFrag, vec3(INK_CEILING)), 1.0);
      return;
    }

    gl_FragColor = vec4(worldFrag, 1.0);
  }
`;

/**
 * Renders a scene as coloured ASCII:
 *  1. the world (with the figures' colours hidden, but their shadows kept), each surface writing its glyph style into alpha;
 *  2. only the figures (and fine scenery), on a transparent background;
 * then a glyph shader draws fine letters wherever a figure covers the cell, and each world surface in its own
 * glyph size and characters elsewhere.
 */
export class AsciiRenderer {
  #renderer;
  #worldTarget = createTarget();
  #detailTarget = createTarget();
  #material;
  #quadScene = new THREE.Scene();
  #quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #detailMaterials = new Set();
  #fineSceneryMaterials = new Set();
  // Writes depth only: lets the figure pass know where walls and roofs are, so figures hide behind them.
  #depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  #atlasCellSize = 0;

  constructor(renderer) {
    this.#renderer = renderer;
    this.#material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        worldTexture: { value: this.#worldTarget.texture },
        detailTexture: { value: this.#detailTarget.texture },
        worldAtlas: { value: null },
        detailAtlas: { value: null },
        detailCellCount: { value: new THREE.Vector2() },
        detailCellPixels: { value: 1 },
        styleRects: { value: GLYPH_STYLE_LOOKS.map(() => new THREE.Vector4()) },
        styleCells: { value: GLYPH_STYLE_LOOKS.map(({ cell }) => cell) },
        styleEdgeRects: { value: GLYPH_STYLE_LOOKS.map(() => new THREE.Vector4()) },
        detailGlyphCount: { value: [...DETAIL_RAMP].length },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#material);
    quad.frustumCulled = false;
    this.#quadScene.add(quad);
  }

  /** Moves a figure (or fine particles) onto the fine grid. Call once per figure, after it is fully built. */
  addDetail(root) {
    root.traverse((object) => {
      if (!object.isMesh && !object.isPoints) return;
      object.layers.enable(DETAIL_LAYER);
      this.#detailMaterials.add(object.material);
    });
  }

  /**
   * Draws scenery (trees, bamboo) in fine letters too, so it reads apart from the coarse ground and walls.
   * Call after SeeThrough has given it its own materials. While faded see-through it stays fine, only dimmer.
   */
  addFineScenery(root) {
    root.traverse((object) => {
      if (!object.isMesh) return;
      object.layers.enable(DETAIL_LAYER);
      object.material.userData.fineScenery = true;
      this.#fineSceneryMaterials.add(object.material);
    });
  }

  /** Draws this figure on top of everything (the player), while other figures still hide behind walls. */
  keepOnTop(root) {
    root.traverse((object) => {
      if (!object.isMesh) return;
      object.layers.disable(DETAIL_LAYER);
      object.layers.enable(HERO_LAYER);
    });
  }

  /** Re-fits the canvas, render targets and glyph grids; call on start and on every resize. */
  configure({ cellSize, pixelRatio, shadows }, width, height) {
    this.#renderer.setPixelRatio(pixelRatio);
    this.#renderer.setSize(width, height);
    this.#renderer.shadowMap.enabled = shadows;

    const largestCell = cellSize * LARGEST_STYLE_CELL;
    // Rounded up to whole cells of every style, so the targets cover the screen exactly.
    const columns = Math.ceil(width / largestCell) * LARGEST_STYLE_CELL;
    const rows = Math.ceil(height / largestCell) * LARGEST_STYLE_CELL;
    this.#detailTarget.setSize(columns * SUPERSAMPLE, rows * SUPERSAMPLE);
    this.#worldTarget.setSize(columns * SUPERSAMPLE, rows * SUPERSAMPLE);
    this.#material.uniforms.detailCellCount.value.set(columns, rows);
    this.#material.uniforms.detailCellPixels.value = cellSize * pixelRatio;
    this.#useAtlasesFor(Math.round(cellSize * pixelRatio));
  }

  render(scene, camera) {
    const renderer = this.#renderer;
    const background = scene.background;

    this.#setFiguresPainted(false);
    renderer.setRenderTarget(this.#worldTarget);
    renderer.render(scene, camera);
    this.#setFiguresPainted(true);

    // Figures alone, over transparent black; the shadow map from the first pass is reused.
    // A depth-only pass of the whole scene comes first, so walls in front of a figure hide it.
    const { autoClear } = renderer;
    const autoUpdate = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    scene.background = null;
    renderer.setRenderTarget(this.#detailTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    scene.overrideMaterial = this.#depthOnly;
    // Only the solid world: faded scenery has left this layer, so figures behind it show.
    camera.layers.set(WORLD_LAYER);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(DETAIL_LAYER);
    renderer.render(scene, camera);

    // Faded fine scenery (trees, bamboo): canopies have multiple overlapping leaf cards/culms.
    // If blended naively as transparent, alpha accumulates (1 - 0.72^n > 0.5) and becomes solid.
    // Two steps ensure each pixel blends once using only the front-most surface:
    // a) Write front-most depth of faded fine scenery (colorWrite false).
    camera.layers.set(FADED_FINE_LAYER);
    for (const material of this.#fineSceneryMaterials) {
      material.colorWrite = false;
      material.depthWrite = true;
      material.depthFunc = THREE.LessEqualDepth;
    }
    renderer.render(scene, camera);

    // b) Blend once using EqualDepth so only the front-most surface draws.
    for (const material of this.#fineSceneryMaterials) {
      material.colorWrite = true;
      material.depthWrite = false;
      material.depthFunc = THREE.EqualDepth;
    }
    renderer.render(scene, camera);

    // c) Restore depthFunc and depthWrite.
    for (const material of this.#fineSceneryMaterials) {
      material.depthFunc = THREE.LessEqualDepth;
      material.depthWrite = !material.transparent;
    }

    renderer.clearDepth();
    camera.layers.set(HERO_LAYER);
    renderer.render(scene, camera);
    camera.layers.enableAll();
    scene.background = background;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = autoUpdate;

    renderer.setRenderTarget(null);
    renderer.render(this.#quadScene, this.#quadCamera);
  }

  /** Figures still cast shadows in the world pass (the shadow pass ignores colour writes) but leave no colour. */
  #setFiguresPainted(painted) {
    for (const material of this.#detailMaterials) {
      material.colorWrite = painted;
      material.depthWrite = painted && !material.transparent;
    }
    // Fine scenery is painted only in the fine pass, faded or not (faded, it blends dimly over what is behind it).
    for (const material of this.#fineSceneryMaterials) {
      material.colorWrite = painted;
      material.depthWrite = painted && !material.transparent;
    }
  }

  #useAtlasesFor(cellDevicePixels) {
    if (cellDevicePixels === this.#atlasCellSize) return;
    this.#atlasCellSize = cellDevicePixels;
    const uniforms = this.#material.uniforms;
    uniforms.worldAtlas.value?.dispose();
    uniforms.detailAtlas.value?.dispose();
    // Each style's ramp row, then a row of its outline glyphs at the same size.
    const outlines = GLYPH_STYLE_LOOKS.map(({ cell }) => ({ cell, ramp: OUTLINE_GLYPHS }));
    const world = createStyledGlyphAtlas([...GLYPH_STYLE_LOOKS, ...outlines], cellDevicePixels, ATLAS_SCALE);
    uniforms.worldAtlas.value = world.texture;
    world.rects.forEach((rect, row) => {
      const target = row < GLYPH_STYLE_COUNT ? uniforms.styleRects : uniforms.styleEdgeRects;
      target.value[row % GLYPH_STYLE_COUNT].fromArray(rect);
    });
    uniforms.detailAtlas.value = createGlyphAtlas(DETAIL_RAMP, cellDevicePixels * ATLAS_SCALE).texture;
  }
}

function createTarget() {
  return new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}
