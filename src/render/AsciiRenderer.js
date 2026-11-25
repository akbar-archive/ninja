import * as THREE from 'three';
import { createGlyphAtlas } from './glyphAtlas.js';

/** Glyphs ordered from sparse to dense ink, so brighter cells get heavier characters. */
const GLYPH_RAMP = ' .,:;-~+<>=*ictsz#SZNH@';
// The scene is rendered at twice the cell grid so each cell's sample averages four texels.
const SUPERSAMPLE = 2;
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

  void main() {
    vec2 cellCoord = gl_FragCoord.xy / cellPixels;
    vec2 cell = floor(cellCoord);
    vec3 linearColor = texture2D(sceneTexture, (cell + 0.5) / cellCount).rgb;
    vec3 color = pow(linearColor, vec3(1.0 / 2.2));

    float luminance = clamp(dot(color, vec3(0.299, 0.587, 0.114)) * 1.35, 0.0, 1.0);
    float glyphIndex = min(floor(luminance * glyphCount), glyphCount - 1.0);
    vec2 inCell = clamp(fract(cellCoord), 0.04, 0.96);
    float ink = texture2D(glyphAtlas, vec2((glyphIndex + inCell.x) / glyphCount, inCell.y)).r;

    vec3 inkColor = clamp(color * 1.7 + 0.03, 0.0, 1.0);
    gl_FragColor = vec4(ink * inkColor, 1.0);
  }
`;

export class AsciiRenderer {
  #renderer;
  #cellSize;
  #target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  #material;
  #quadScene = new THREE.Scene();
  #quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(renderer, cellSize) {
    this.#renderer = renderer;
    this.#cellSize = cellSize;

    const atlas = createGlyphAtlas(GLYPH_RAMP, cellSize * ATLAS_SCALE);
    this.#material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      uniforms: {
        sceneTexture: { value: this.#target.texture },
        glyphAtlas: { value: atlas.texture },
        cellCount: { value: new THREE.Vector2() },
        cellPixels: { value: 1 },
        glyphCount: { value: atlas.count },
      },
    });
    this.#quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#material));
  }

  setSize(width, height) {
    const pixelRatio = this.#renderer.getPixelRatio();
    const columns = Math.ceil(width / this.#cellSize);
    const rows = Math.ceil(height / this.#cellSize);
    this.#target.setSize(columns * SUPERSAMPLE, rows * SUPERSAMPLE);
    this.#material.uniforms.cellCount.value.set(columns, rows);
    this.#material.uniforms.cellPixels.value = this.#cellSize * pixelRatio;
  }

  render(scene, camera) {
    this.#renderer.setRenderTarget(this.#target);
    this.#renderer.render(scene, camera);
    this.#renderer.setRenderTarget(null);
    this.#renderer.render(this.#quadScene, this.#quadCamera);
  }
}
