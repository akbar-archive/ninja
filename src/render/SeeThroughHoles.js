import * as THREE from 'three';

// Fading a whole tree when only one branch stood in front of the ninja blanked far more than needed. So trees and
// bamboo turn see-through only in a soft hole around each line of sight, from the camera to a figure behind them.
// Every figure the scenery might hide: the ninja plus this many enemies (the shader loops over every slot).
const MAX_FIGURES = 16;
// The hole around a line of sight, in world units: fully see-through inside, back to solid at the outer edge.
const HOLE_INNER = 1.4;
const HOLE_OUTER = 2.8;
// Unused slots sit far off the map, so they never cut anything.
const NOWHERE = 1e5;

const fixed = (value) => value.toFixed(4);

/** Where the figures are this frame, for every holed material (one shared set of uniforms). */
export class SeeThroughHoles {
  uniforms = {
    holeCameraWorld: { value: null },
    holeTargets: { value: Array.from({ length: MAX_FIGURES }, () => new THREE.Vector3(NOWHERE, NOWHERE, NOWHERE)) },
  };
  #used = 0;

  /** @param {THREE.Camera} camera its world matrix is read at draw time, so the holes never lag the camera */
  constructor(camera) {
    this.uniforms.holeCameraWorld.value = camera.matrixWorld;
  }

  /** Call before adding this frame's figures. */
  clear() {
    this.#used = 0;
  }

  /** @param {THREE.Vector3} target the point the line of sight aims at (a figure's chest) */
  add(target) {
    if (this.#used === MAX_FIGURES) return;
    this.uniforms.holeTargets.value[this.#used++].copy(target);
  }

  /** Call after the figures: empties the slots no figure used. */
  finish() {
    for (let i = this.#used; i < MAX_FIGURES; i++) this.uniforms.holeTargets.value[i].setScalar(NOWHERE);
  }

  /**
   * Makes a material's alpha the hole's: 1 (solid) outside every hole, down to `fadedOpacity` inside one,
   * scaled by `amount` (a per-material uniform: how far this piece of scenery has faded, 0..1).
   * Holes stop `inFrontBy` short of the figure, so scenery behind it is never cut.
   */
  cut(material, amount, { fadedOpacity, inFrontBy }) {
    const previousPatch = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previousPatch.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms, { holeAmount: amount });
      shader.fragmentShader = fragmentHead(fadedOpacity, inFrontBy) + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n  gl_FragColor.a = seeThroughAlpha((holeCameraWorld * vec4(-vViewPosition, 1.0)).xyz);',
      );
    };
    material.customProgramCacheKey = () => `${previousKey}|see-through-hole`;
  }
}

function fragmentHead(fadedOpacity, inFrontBy) {
  return /* glsl */ `
    uniform float holeAmount;
    uniform mat4 holeCameraWorld;
    uniform vec3 holeTargets[${MAX_FIGURES}];

    float seeThroughAlpha(vec3 point) {
      if (holeAmount <= 0.0) return 1.0;
      float hole = 0.0;
      for (int i = 0; i < ${MAX_FIGURES}; i++) {
        vec3 sight = holeTargets[i] - cameraPosition;
        float length2 = dot(sight, sight);
        float along = dot(point - cameraPosition, sight) / length2;
        float stopAt = 1.0 - ${fixed(inFrontBy)} / sqrt(length2);
        float gap = length(point - cameraPosition - sight * along);
        float inFront = step(0.0, along) * (1.0 - smoothstep(stopAt - 0.05, stopAt, along));
        hole = max(hole, inFront * (1.0 - smoothstep(${fixed(HOLE_INNER)}, ${fixed(HOLE_OUTER)}, gap)));
      }
      return 1.0 - holeAmount * hole * ${fixed(1 - fadedOpacity)};
    }
  `;
}
