import * as THREE from 'three';

// Trees and bamboo turn see-through leaf by leaf: each connected piece of the model (a leaf card, a bamboo leaf, a
// culm) fades as a whole if it stands in front of a figure, near the line of sight from the camera to it. Each piece
// reaches a little further or less than its neighbours, so the opening has a ragged, leafy edge, not a round hole
// (a per-pixel round hole was tried and rejected). The test runs per vertex, not per pixel, so it costs next to nothing.

// Every figure the scenery might hide: the ninja plus this many enemies (the shader loops over every slot).
const MAX_FIGURES = 16;
// How far from a line of sight a piece's centre may be and still fade: fully within NEAR, not at all past FAR.
const NEAR = 1.6;
const FAR = 3.2;
// Each piece's reach is scaled by 1 ± this (a hash of where it is), for the ragged edge.
const RAGGED = 0.35;
// Unused slots sit far off the map, so they never touch a piece.
const NOWHERE = 1e5;
// Corners closer than 1/WELD are joined into one piece (leaf cards are stored as loose triangles).
const WELD = 1e4;
const PIECE_ATTRIBUTE = 'leafPiece';

const fixed = (value) => value.toFixed(4);

/** Where the figures are this frame, shared by every fading material. */
export class LeafFade {
  uniforms = {
    leafTargets: { value: Array.from({ length: MAX_FIGURES }, () => new THREE.Vector3(NOWHERE, NOWHERE, NOWHERE)) },
  };
  #used = 0;

  /** Call before adding this frame's figures. */
  clear() {
    this.#used = 0;
  }

  /** @param {THREE.Vector3} target the point a line of sight aims at (a figure's chest) */
  add(target) {
    if (this.#used === MAX_FIGURES) return;
    this.uniforms.leafTargets.value[this.#used++].copy(target);
  }

  /** Call after the figures: empties the slots no figure used. */
  finish() {
    for (let i = this.#used; i < MAX_FIGURES; i++) this.uniforms.leafTargets.value[i].setScalar(NOWHERE);
  }

  /** Gives each mesh's geometry its piece centres (once per shared geometry). */
  preparePieces(root) {
    root.traverse((object) => {
      if (object.isMesh && !object.geometry.attributes[PIECE_ATTRIBUTE]) {
        object.geometry.setAttribute(PIECE_ATTRIBUTE, pieceCentres(object.geometry));
      }
    });
  }

  /**
   * Makes a material's alpha its pieces' fade: 1 (solid), down to `fadedOpacity` for pieces in front of a figure,
   * scaled by `amount` (a per-material uniform: how far this scenery has faded, 0..1).
   * Pieces less than `inFrontBy` before the figure stay solid, so nothing behind it fades.
   */
  fade(material, amount, { fadedOpacity, inFrontBy }) {
    const previousPatch = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previousPatch.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms, { leafAmount: amount });
      shader.vertexShader = vertexHead(fadedOpacity, inFrontBy) + shader.vertexShader.replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\n  vLeafAlpha = leafAlpha();',
      );
      shader.fragmentShader = 'varying float vLeafAlpha;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n  gl_FragColor.a = vLeafAlpha;',
      );
    };
    material.customProgramCacheKey = () => `${previousKey}|leaf-fade`;
  }
}

function vertexHead(fadedOpacity, inFrontBy) {
  return /* glsl */ `
    attribute vec3 ${PIECE_ATTRIBUTE};
    uniform float leafAmount;
    uniform vec3 leafTargets[${MAX_FIGURES}];
    varying float vLeafAlpha;

    float leafAlpha() {
      if (leafAmount <= 0.0) return 1.0;
      vec4 local = vec4(${PIECE_ATTRIBUTE}, 1.0);
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
      #endif
      vec3 centre = (modelMatrix * local).xyz;
      float jitter = fract(sin(dot(centre, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 2.0 - 1.0;
      float reach = 1.0 + ${fixed(RAGGED)} * jitter;
      float fade = 0.0;
      for (int i = 0; i < ${MAX_FIGURES}; i++) {
        vec3 sight = leafTargets[i] - cameraPosition;
        float length2 = dot(sight, sight);
        float along = dot(centre - cameraPosition, sight) / length2;
        float stopAt = 1.0 - ${fixed(inFrontBy)} / sqrt(length2);
        float inFront = step(0.0, along) * (1.0 - smoothstep(stopAt - 0.05, stopAt, along));
        float gap = length(centre - cameraPosition - sight * along) / reach;
        fade = max(fade, inFront * (1.0 - smoothstep(${fixed(NEAR)}, ${fixed(FAR)}, gap)));
      }
      return 1.0 - leafAmount * fade * ${fixed(1 - fadedOpacity)};
    }
  `;
}

/** For every vertex, the centre of the connected piece it belongs to (corners welded by position). */
function pieceCentres(geometry) {
  const position = geometry.attributes.position;
  const parent = Int32Array.from({ length: position.count }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const join = (a, b) => { parent[find(a)] = find(b); };
  const welded = new Map();
  const weld = (value) => Math.round(value * WELD);
  for (let i = 0; i < position.count; i++) {
    const key = `${weld(position.getX(i))},${weld(position.getY(i))},${weld(position.getZ(i))}`;
    if (welded.has(key)) join(i, welded.get(key));
    else welded.set(key, i);
  }
  const index = geometry.index;
  const corners = index ? index.count : position.count;
  const corner = (i) => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < corners; i += 3) {
    join(corner(i), corner(i + 1));
    join(corner(i), corner(i + 2));
  }
  const sums = new Map();
  for (let i = 0; i < position.count; i++) {
    const piece = find(i);
    if (!sums.has(piece)) sums.set(piece, [0, 0, 0, 0]);
    const sum = sums.get(piece);
    sum[0] += position.getX(i);
    sum[1] += position.getY(i);
    sum[2] += position.getZ(i);
    sum[3] += 1;
  }
  const centres = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z, count] = sums.get(find(i));
    centres.set([x / count, y / count, z / count], i * 3);
  }
  return new THREE.BufferAttribute(centres, 3);
}
