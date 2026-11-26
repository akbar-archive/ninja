import * as THREE from 'three';

// Water that reads as water without filling the screen with glyphs: a band of deep blue (sparse faint marks),
// short ripple strokes and a few moonlight glints, all drifting downstream (+x). Nothing flickers: every glint
// swells and fades over seconds, and the pattern only slides with the current.
const FLOW_PER_SECOND = 0.6;
// Just bright enough that the stream shows as a band of faint blue marks; most cells stay sparse.
const DEEP = new THREE.Color(0x15426e);
const GLINT = new THREE.Color(0xa8cdf5);

const vertexHead = /* glsl */ `
  varying vec2 vWaterPosition;
`;
const vertexBody = /* glsl */ `
  #include <project_vertex>
  vWaterPosition = (modelMatrix * vec4(transformed, 1.0)).xz;
`;

const fragmentHead = /* glsl */ `
  uniform float waterTime;
  uniform vec3 waterGlint;
  varying vec2 vWaterPosition;

  float waterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float waterNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(waterHash(cell), waterHash(cell + vec2(1.0, 0.0)), f.x),
      mix(waterHash(cell + vec2(0.0, 1.0)), waterHash(cell + vec2(1.0, 1.0)), f.x), f.y);
  }

  // 0..1: how much moonlight this point of the surface catches.
  float waterLight(vec2 p) {
    vec2 flowing = vec2(p.x - waterTime * ${FLOW_PER_SECOND.toFixed(3)}, p.y);
    // Ripples across the current, barely wavering, broken into short strokes (a whole line read as a snake).
    float ripple = sin(flowing.x * 2.2 + sin(flowing.y * 1.8 + waterTime * 0.5) * 0.35);
    float strokes = smoothstep(0.55, 0.75, waterNoise(flowing * vec2(1.1, 2.6)));
    float crest = smoothstep(0.9, 1.0, ripple) * strokes;
    // A sparse scatter of glints, each swelling and fading slowly.
    vec2 cell = floor(flowing * vec2(0.8, 1.6));
    float chosen = step(0.9, waterHash(cell));
    vec2 inCell = fract(flowing * vec2(0.8, 1.6)) - 0.5;
    float spot = 1.0 - smoothstep(0.05, 0.3, length(inCell * vec2(1.0, 2.0)));
    float pulse = 0.5 + 0.5 * sin(waterTime * 1.2 + waterHash(cell + 7.0) * 6.283);
    return max(crest * 0.7, chosen * spot * pulse);
  }
`;

/**
 * The material of the stream and the well. Call `update(seconds)` every frame to let it flow.
 * Built on Lambert so it is lit like the rest of the night; its glints are emissive, so they show in the dark.
 */
export class WaterSurface {
  #uniforms = { waterTime: { value: 0 }, waterGlint: { value: GLINT } };
  material;

  constructor() {
    const material = new THREE.MeshLambertMaterial({ color: DEEP, emissive: DEEP, emissiveIntensity: 0.9 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#uniforms);
      shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', vertexBody);
      shader.fragmentShader = fragmentHead + shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance += waterGlint * waterLight(vWaterPosition);');
    };
    this.material = material;
  }

  update(seconds) {
    this.#uniforms.waterTime.value = seconds;
  }
}
