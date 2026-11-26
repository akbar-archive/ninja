import * as THREE from 'three';
import { TrampleMap } from '../rules/TrampleMap.js';
import { BOUNDS } from './layout.js';

// Plants that give way: grass and bamboo bend from the root, sway in the wind and lean away from the ninja and the
// enemies walking through them, all on the GPU (one shared set of uniforms, filled once a frame).

// Bodies that part the cover: the ninja plus this many enemies (the shader loops over every slot).
const MAX_BODIES = 16;
// Cover bends away from a body within this many of its collision radii (times the plant's own reach).
const PART_REACH = 1.8;
// Unused body slots sit far off the map, so they never touch a plant.
const NOWHERE = 1e5;
// Walked-on grass stays flat for a while (rules/TrampleMap.js): a body flattens this many of its radii, and the grass
// takes recoverSeconds to rise back, so a fight leaves trails that fade.
const TRAMPLE = Object.freeze({ cellSize: 0.5, recoverSeconds: 7, reach: 1.3 });
// Elapsed time between updates is capped, so a long stall (a hidden tab) does not lift every trail at once.
const MAX_STEP_SECONDS = 0.1;

/** Where the wind and the bodies are this frame, for every bending material. */
export class BodyField {
  #trample = new TrampleMap({ area: BOUNDS, ...TRAMPLE });
  #trampleTexture;
  #lastSeconds = null;
  uniforms;

  constructor() {
    const trample = this.#trample;
    this.#trampleTexture = new THREE.DataTexture(trample.cells, trample.columns, trample.rows, THREE.RedFormat);
    this.#trampleTexture.magFilter = THREE.LinearFilter;
    this.#trampleTexture.minFilter = THREE.LinearFilter;
    this.#trampleTexture.needsUpdate = true;
    const width = trample.columns * TRAMPLE.cellSize;
    const depth = trample.rows * TRAMPLE.cellSize;
    this.uniforms = {
      coverTime: { value: 0 },
      coverWind: { value: new THREE.Vector2() },
      coverBodies: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector3(NOWHERE, NOWHERE, 1)) },
      coverTrample: { value: this.#trampleTexture },
      // From world x, z to the texture: (x - minX) / width, (z - minZ) / depth.
      coverTrampleArea: { value: new THREE.Vector4(BOUNDS.minX, BOUNDS.minZ, 1 / width, 1 / depth) },
    };
  }

  /**
   * @param {number} seconds elapsed time
   * @param {{x:number, z:number}} wind the village's current wind
   * @param {{position, radius}} player
   * @param {Iterable<{position, radius, isAlive:boolean}>} enemies
   */
  update(seconds, wind, player, enemies) {
    this.uniforms.coverTime.value = seconds;
    this.uniforms.coverWind.value.set(wind.x, wind.z);
    const bodies = this.uniforms.coverBodies.value;
    let used = 0;
    const step = this.#lastSeconds === null ? 0 : Math.min(MAX_STEP_SECONDS, Math.max(0, seconds - this.#lastSeconds));
    this.#lastSeconds = seconds;
    const press = ({ position, radius }) => {
      bodies[used++].set(position.x, position.z, radius * PART_REACH);
      this.#trample.press(position.x, position.z, radius * TRAMPLE.reach);
    };
    press(player);
    for (const enemy of enemies) {
      if (used === MAX_BODIES) break;
      if (enemy.isAlive) press(enemy);
    }
    for (; used < MAX_BODIES; used++) bodies[used].set(NOWHERE, NOWHERE, 1);
    if (this.#trample.update(step)) this.#trampleTexture.needsUpdate = true;
  }
}

const vertexHead = /* glsl */ `
  uniform float coverTime;
  uniform vec2 coverWind;
  uniform vec3 coverBodies[${MAX_BODIES}];
  uniform sampler2D coverTrample;
  uniform vec4 coverTrampleArea;
  varying float coverSheen;
  varying float coverFlat;
`;
const fragmentHead = /* glsl */ `
  varying float coverSheen;
  varying float coverFlat;
`;
// The moonlight a gust's crest catches on the blade tips, and how much darker flattened grass is.
const SHEEN_COLOR = '0.40, 0.46, 0.55';
const FLAT_DARKEN = 0.35;

const fixed = (value) => value.toFixed(4);

/**
 * Bends each instance in world space: its tip sways with the wind (each plant a little out of step) and leans away
 * from nearby bodies; its root stays put, because the bend grows with the square of the height above it.
 * Heights are measured in the instance's own scale, so a tall bamboo leans as far, for its size, as a grass tuft.
 * Gusts roll across as waves (`waves`: how far a crest leans the tips, `sheen`: how brightly it catches the moon),
 * each crest line broken into curves so it never reads as a straight bar; and with `trample`, plants walked on lie flat
 * in a hashed direction until the TrampleMap lets them rise.
 */
function projectVertex({ height, sway, pushLean, flatten, reach, waves = 0, sheen = 0, trample = 0 }) {
  const trampled = trample > 0
    ? `texture2D(coverTrample, (coverRoot.xz - coverTrampleArea.xy) * coverTrampleArea.zw).r * ${fixed(trample)}`
    : '0.0';
  return /* glsl */ `
    vec4 coverWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
    vec3 coverRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float coverHeight = ${fixed(height)} * length((modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float bend = clamp((coverWorld.y - coverRoot.y) / coverHeight, 0.0, 1.0);
    bend *= bend;
    vec2 sway = coverWind * (0.6 + 0.4 * sin(coverTime * 2.1 + coverRoot.x * 0.35 + coverRoot.z * 0.27));
    vec2 push = vec2(0.0);
    for (int i = 0; i < ${MAX_BODIES}; i++) {
      vec2 away = coverRoot.xz - coverBodies[i].xy;
      float gap = max(length(away), 0.001);
      float within = coverBodies[i].z * ${fixed(reach)};
      push += (1.0 - smoothstep(within * 0.4, within, gap)) * away / gap;
    }
    float pushed = min(length(push), 1.0);
    push = push / max(length(push), 0.001) * pushed;

    vec2 windDir = normalize(coverWind + vec2(0.0001, 0.0));
    vec2 acrossDir = vec2(-windDir.y, windDir.x);
    float across = dot(coverRoot.xz, acrossDir);
    float crest = dot(coverRoot.xz, windDir) * 0.2 - coverTime * 1.3 + sin(across * 0.13) * 1.4 + sin(across * 0.05 + 1.7) * 2.0;
    float gust = pow(0.5 + 0.5 * sin(crest), 6.0);

    float trampled = ${trampled};
    float crushAngle = fract(sin(dot(coverRoot.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
    vec2 crush = vec2(cos(crushAngle), sin(crushAngle)) * trampled;
    float lying = max(pushed, trampled);

    coverWorld.xz += (sway * ${fixed(sway)} * (1.0 - lying) + windDir * gust * ${fixed(waves)} * (1.0 - lying)
      + push * ${fixed(pushLean)} + crush * 0.7) * bend * coverHeight;
    coverWorld.y -= max(pushed * ${fixed(flatten)}, trampled * 0.75) * bend * coverHeight;
    coverSheen = gust * bend * ${fixed(sheen)} * (1.0 - lying);
    coverFlat = trampled;
    vec4 mvPosition = viewMatrix * coverWorld;
    gl_Position = projectionMatrix * mvPosition;
  `;
}

/**
 * Makes an instanced material bend (see projectVertex). Copy onBeforeCompile and customProgramCacheKey when cloning
 * (SeeThrough does); the copies share the field's uniforms.
 * @param {{height: number, sway: number, pushLean: number, flatten: number, reach: number,
 *          waves?: number, sheen?: number, trample?: number}} give
 *   height: the plant's height in its geometry's units; sway, pushLean, flatten, waves: shares of that height;
 *   reach: how far (times PART_REACH body radii) bodies part it; sheen: 0..1 the gust's moonlit gleam;
 *   trample: 0..1 how flat walked-on ground keeps it (0: not at all, and no texture read)
 */
export function bendWithBodies(material, field, give) {
  const previousPatch = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const body = projectVertex(give);
  material.onBeforeCompile = (shader, renderer) => {
    previousPatch.call(material, shader, renderer);
    Object.assign(shader.uniforms, field.uniforms);
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', body);
    shader.fragmentShader = fragmentHead + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= 1.0 - ${fixed(FLAT_DARKEN)} * coverFlat;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(${SHEEN_COLOR}) * coverSheen;`);
  };
  material.customProgramCacheKey = () => `${previousKey}|bending-${Object.values(give).join(',')}`;
  return material;
}
