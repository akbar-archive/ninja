import * as THREE from 'three';
import { createGlyphAtlas } from './glyphAtlas.js';

/** Objects on this layer (the characters) are drawn with small, dense glyphs; everything else with big ones. */
export const DETAIL_LAYER = 1;
// The player's own figure: drawn last, over everything, so buildings between it and the camera never hide it.
const HERO_LAYER = 2;
/** Scenery faded to see-through: drawn in the world, but left out of the depth pass so figures behind it show. */
export const SEE_THROUGH_LAYER = 3;

// Glyph ramps ordered from sparse to dense ink: brighter cells get heavier characters.
// The world reads as big punctuation, as in the demo; figures read as tight letters.
const WORLD_RAMP = ' .,:;~-+<>=*#HN';
const DETAIL_RAMP = ' .:-=+sizSZ#NW@';
// One world cell spans this many detail cells in each direction.
export const WORLD_CELL_FACTOR = 3;
// Each grid renders at twice its cell count; a bilinear sample at a cell centre averages four texels.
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
  uniform sampler2D detailAtlas;
  uniform vec2 detailCellCount;
  uniform float detailCellPixels;
  uniform float worldGlyphCount;
  uniform float detailGlyphCount;
  uniform float time;

  // Glyph choice and ink colour are tuned apart: the ground fills with mid-weight glyphs (as in the demo) yet stays dark.
  const float WORLD_EXPOSURE = 2.0;
  const float WORLD_INK_GAIN = 1.1;
  const float DETAIL_EXPOSURE = 2.2;
  const float DETAIL_INK_GAIN = 1.8;
  const float INK_FLOOR = 0.02;
  // World cells flicker between neighbouring glyphs, a few times a second, so a still scene still breathes.
  const float SHIMMER_AMOUNT = 0.05;
  const float SHIMMER_PER_SECOND = 5.0;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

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

  void main() {
    vec2 detailCoord = gl_FragCoord.xy / detailCellPixels;
    vec2 detailCell = floor(detailCoord);
    vec4 figure = texture2D(detailTexture, (detailCell + 0.5) / detailCellCount);

    if (figure.a > 0.5) {
      vec3 color = toDisplay(figure.rgb / figure.a);
      float ink = glyphInk(detailAtlas, detailGlyphCount, luminanceOf(color, DETAIL_EXPOSURE), detailCoord);
      gl_FragColor = vec4(ink * inkColor(color, DETAIL_INK_GAIN), 1.0);
      return;
    }

    vec2 worldCellCount = detailCellCount / float(${WORLD_CELL_FACTOR});
    vec2 worldCoord = detailCoord / float(${WORLD_CELL_FACTOR});
    vec2 worldCell = floor(worldCoord);
    vec3 color = toDisplay(texture2D(worldTexture, (worldCell + 0.5) / worldCellCount).rgb);
    float shimmer = (hash(worldCell + mod(floor(time * SHIMMER_PER_SECOND), 997.0)) - 0.5) * SHIMMER_AMOUNT;
    float luminance = clamp(luminanceOf(color, WORLD_EXPOSURE) + shimmer, 0.0, 1.0);
    float ink = glyphInk(worldAtlas, worldGlyphCount, luminance, worldCoord);
    gl_FragColor = vec4(ink * inkColor(color, WORLD_INK_GAIN), 1.0);
  }
`;

/**
 * Renders a scene as coloured ASCII on two grids:
 *  1. the world (with the figures' colours hidden, but their shadows kept) into a coarse target;
 *  2. only the figures, on a transparent background, into a fine target;
 * then a glyph shader draws fine letters wherever a figure covers the cell, big glyphs elsewhere.
 */
export class AsciiRenderer {
  #renderer;
  #worldTarget = createTarget();
  #detailTarget = createTarget();
  #material;
  #quadScene = new THREE.Scene();
  #quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #detailMaterials = new Set();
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
        worldGlyphCount: { value: [...WORLD_RAMP].length },
        detailGlyphCount: { value: [...DETAIL_RAMP].length },
        time: { value: 0 },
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

    const worldCellSize = cellSize * WORLD_CELL_FACTOR;
    // The detail grid is rounded up to whole world cells so both grids line up exactly.
    const columns = Math.ceil(width / worldCellSize) * WORLD_CELL_FACTOR;
    const rows = Math.ceil(height / worldCellSize) * WORLD_CELL_FACTOR;
    this.#detailTarget.setSize(columns * SUPERSAMPLE, rows * SUPERSAMPLE);
    this.#worldTarget.setSize((columns / WORLD_CELL_FACTOR) * SUPERSAMPLE, (rows / WORLD_CELL_FACTOR) * SUPERSAMPLE);
    this.#material.uniforms.detailCellCount.value.set(columns, rows);
    this.#material.uniforms.detailCellPixels.value = cellSize * pixelRatio;
    this.#useAtlasesFor(Math.round(cellSize * pixelRatio));
  }

  /** @param {number} seconds elapsed time, which drives the glyph shimmer */
  render(scene, camera, seconds) {
    this.#material.uniforms.time.value = seconds;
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
    camera.layers.disable(SEE_THROUGH_LAYER);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(DETAIL_LAYER);
    renderer.render(scene, camera);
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
  }

  #useAtlasesFor(cellDevicePixels) {
    if (cellDevicePixels === this.#atlasCellSize) return;
    this.#atlasCellSize = cellDevicePixels;
    const uniforms = this.#material.uniforms;
    uniforms.worldAtlas.value?.dispose();
    uniforms.detailAtlas.value?.dispose();
    uniforms.worldAtlas.value = createGlyphAtlas(WORLD_RAMP, cellDevicePixels * WORLD_CELL_FACTOR * ATLAS_SCALE).texture;
    uniforms.detailAtlas.value = createGlyphAtlas(DETAIL_RAMP, cellDevicePixels * ATLAS_SCALE).texture;
  }
}

function createTarget() {
  return new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}
