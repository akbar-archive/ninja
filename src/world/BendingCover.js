import * as THREE from 'three';

// Plants that give way: grass and bamboo bend from the root, sway in the wind and lean away from the ninja and the
// enemies walking through them, all on the GPU (one shared set of uniforms, filled once a frame).

// Bodies that part the cover: the ninja plus this many enemies (the shader loops over every slot).
const MAX_BODIES = 16;
// Cover bends away from a body within this many of its collision radii (times the plant's own reach).
const PART_REACH = 1.8;
// Unused body slots sit far off the map, so they never touch a plant.
const NOWHERE = 1e5;

/** Where the wind and the bodies are this frame, for every bending material. */
export class BodyField {
  uniforms = {
    coverTime: { value: 0 },
    coverWind: { value: new THREE.Vector2() },
    coverBodies: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector3(NOWHERE, NOWHERE, 1)) },
  };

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
    const press = ({ position, radius }) => bodies[used++].set(position.x, position.z, radius * PART_REACH);
    press(player);
    for (const enemy of enemies) {
      if (used === MAX_BODIES) break;
      if (enemy.isAlive) press(enemy);
    }
    for (; used < MAX_BODIES; used++) bodies[used].set(NOWHERE, NOWHERE, 1);
  }
}

const vertexHead = /* glsl */ `
  uniform float coverTime;
  uniform vec2 coverWind;
  uniform vec3 coverBodies[${MAX_BODIES}];
`;

const fixed = (value) => value.toFixed(4);

/**
 * Bends each instance in world space: its tip sways with the wind (each plant a little out of step) and leans away
 * from nearby bodies; its root stays put, because the bend grows with the square of the height above it.
 * Heights are measured in the instance's own scale, so a tall bamboo leans as far, for its size, as a grass tuft.
 */
function projectVertex({ height, sway, pushLean, flatten, reach }) {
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
    coverWorld.xz += (sway * ${fixed(sway)} * (1.0 - pushed) + push * ${fixed(pushLean)}) * bend * coverHeight;
    coverWorld.y -= pushed * bend * coverHeight * ${fixed(flatten)};
    vec4 mvPosition = viewMatrix * coverWorld;
    gl_Position = projectionMatrix * mvPosition;
  `;
}

/**
 * Makes an instanced material bend (see projectVertex). Copy onBeforeCompile and customProgramCacheKey when cloning
 * (SeeThrough does); the copies share the field's uniforms.
 * @param {{height: number, sway: number, pushLean: number, flatten: number, reach: number}} give
 *   height: the plant's height in its geometry's units; sway, pushLean, flatten: shares of that height;
 *   reach: how far (times PART_REACH body radii) bodies part it
 */
export function bendWithBodies(material, field, give) {
  const previousPatch = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const body = projectVertex(give);
  material.onBeforeCompile = (shader, renderer) => {
    previousPatch.call(material, shader, renderer);
    Object.assign(shader.uniforms, field.uniforms);
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', body);
  };
  material.customProgramCacheKey = () => `${previousKey}|bending-${Object.values(give).join(',')}`;
  return material;
}
