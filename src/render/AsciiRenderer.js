import * as THREE from 'three';
import { createGlyphAtlas } from './glyphAtlas.js';

/** Glyphs ordered from sparse to dense ink, so brighter cells get heavier characters. */
const GLYPH_RAMP = ' .,:;-~+<>=*ictsz#SZNH@';
// The scene renders at twice the cell grid; a bilinear sample at each cell centre averages four texels.
const SUPERSAMPLE = 2;
// The glyph strip is drawn larger than a cell so characters stay crisp on high-DPI screens.
const ATLAS_SCALE = 3;

const vertexShader = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D sceneTexture;
  uniform sampler2D glyphAtlas;
  uniform vec2 cellCount;
  uniform float cellPixels;
  uniform float glyphCount;

  const float EXPOSURE = 1.8;
  const float INK_GAIN = 2.2;
  const float INK_FLOOR = 0.03;

  void main() {
    vec2 cellCoord = gl_FragCoord.xy / cellPixels;
    vec2 cell = floor(cellCoord);
    vec3 linearColor = texture2D(sceneTexture, (cell + 0.5) / cellCount).rgb;
    vec3 color = pow(linearColor, vec3(1.0 / 2.2));

    float luminance = clamp(dot(color, vec3(0.299, 0.587, 0.114)) * EXPOSURE, 0.0, 1.0);
    float glyphIndex = min(floor(luminance * glyphCount), glyphCount - 1.0);
    vec2 inCell = clamp(fract(cellCoord), 0.04, 0.96);
    float ink = texture2D(glyphAtlas, vec2((glyphIndex + inCell.x) / glyphCount, inCell.y)).r;

    // Brighten without clipping a channel, so orange stays orange instead of washing out to yellow.
    float brightest = max(max(color.r, color.g), max(color.b, 1e-3));
    vec3 inkColor = color * min(INK_GAIN, 1.0 / brightest) + INK_FLOOR;
    gl_FragColor = vec4(ink * inkColor, 1.0);
  }
`;

/** Renders a scene as coloured ASCII: scene -> small render target -> glyph shader on screen. */
export class AsciiRenderer {
  #renderer;
  #target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  #material;
  #quadScene = new THREE.Scene();
  #quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #atlasCellSize = 0;

  constructor(renderer) {
    this.#renderer = renderer;
    this.#material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        sceneTexture: { value: this.#target.texture },
        glyphAtlas: { value: null },
        cellCount: { value: new THREE.Vector2() },
        cellPixels: { value: 1 },
        glyphCount: { value: [...GLYPH_RAMP].length },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#material);
    quad.frustumCulled = false;
    this.#quadScene.add(quad);
  }

  /** Re-fits the canvas, render target and glyph grid; call on start and on every resize. */
  configure({ cellSize, pixelRatio, shadows }, width, height) {
    this.#renderer.setPixelRatio(pixelRatio);
    this.#renderer.setSize(width, height);
    this.#renderer.shadowMap.enabled = shadows;

    const columns = Math.ceil(width / cellSize);
    const rows = Math.ceil(height / cellSize);
    this.#target.setSize(columns * SUPERSAMPLE, rows * SUPERSAMPLE);
    this.#material.uniforms.cellCount.value.set(columns, rows);
    this.#material.uniforms.cellPixels.value = cellSize * pixelRatio;
    this.#useAtlasFor(Math.round(cellSize * pixelRatio));
  }

  render(scene, camera) {
    this.#renderer.setRenderTarget(this.#target);
    this.#renderer.render(scene, camera);
    this.#renderer.setRenderTarget(null);
    this.#renderer.render(this.#quadScene, this.#quadCamera);
  }

  #useAtlasFor(cellDevicePixels) {
    if (cellDevicePixels === this.#atlasCellSize) return;
    this.#atlasCellSize = cellDevicePixels;
    this.#material.uniforms.glyphAtlas.value?.dispose();
    this.#material.uniforms.glyphAtlas.value = createGlyphAtlas(GLYPH_RAMP, cellDevicePixels * ATLAS_SCALE).texture;
  }
}
