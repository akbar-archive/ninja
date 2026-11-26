// Surface detail drawn in world space, so a roof shows tile courses, a wall its plaster and dirt, a bridge its
// planks, whatever the mesh's UVs. Flat colours made every cell pick the same glyph, and the surface read as
// a grid of repeated marks; the patterns give the glyphs real structure to follow (and cost no textures).

/** Pattern ids, one per kind of surface. */
export const SURFACE_PATTERN = Object.freeze({
  roofTiles: 1, thatch: 2, plaster: 3, planks: 4, stoneBlocks: 5, earth: 6, gravel: 7, flagstones: 8, timber: 9,
});

const vertexHead = /* glsl */ `
  varying vec3 vSurfacePosition;
  varying vec3 vSurfaceNormal;
`;

const vertexBody = /* glsl */ `
  #include <project_vertex>
  #ifdef USE_INSTANCING
    mat4 surfaceMatrix = modelMatrix * instanceMatrix;
  #else
    mat4 surfaceMatrix = modelMatrix;
  #endif
  vSurfacePosition = (surfaceMatrix * vec4(transformed, 1.0)).xyz;
  vSurfaceNormal = (surfaceMatrix * vec4(objectNormal, 0.0)).xyz;
`;

// Every pattern returns a brightness factor around 1, multiplied into the surface colour.
const fragmentHead = /* glsl */ `
  varying vec3 vSurfacePosition;
  varying vec3 vSurfaceNormal;

  float surfaceHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float surfaceNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(surfaceHash(cell), surfaceHash(cell + vec2(1.0, 0.0)), f.x),
      mix(surfaceHash(cell + vec2(0.0, 1.0)), surfaceHash(cell + vec2(1.0, 1.0)), f.x), f.y);
  }

  float surfaceFbm(vec2 p) {
    return 0.55 * surfaceNoise(p) + 0.3 * surfaceNoise(p * 2.1 + 3.7) + 0.15 * surfaceNoise(p * 4.3 + 9.1);
  }

  // Staggered bricks of size 'size': returns (tone of this brick, 0 in the joints .. 1 inside).
  vec2 surfaceBricks(vec2 p, vec2 size, float joint) {
    float row = floor(p.y / size.y);
    vec2 q = vec2(p.x / size.x + row * 0.5, p.y / size.y);
    vec2 inside = fract(q);
    float edge = min(min(inside.x, 1.0 - inside.x) * size.x, min(inside.y, 1.0 - inside.y) * size.y);
    return vec2(surfaceHash(floor(q)), smoothstep(0.0, joint, edge));
  }

  float surfacePattern(vec3 position, vec3 normal) {
    // Along a wall or slope: u runs horizontally across it, v is height. Floors use x and z.
    vec2 across = normalize(vec2(-normal.z, normal.x) + vec2(1e-4, 0.0));
    vec2 wall = vec2(dot(position.xz, across), position.y);
    bool floorLike = abs(normal.y) > 0.75;
    vec2 plane = floorLike ? position.xz : wall;

    #if SURFACE_PATTERN == ${SURFACE_PATTERN.roofTiles}
      // Courses of round tiles: a dark groove under each row, each tile its own tone.
      vec2 tile = surfaceBricks(wall, vec2(0.3, 0.24), 0.05);
      float groove = smoothstep(0.0, 0.35, fract(wall.y / 0.24));
      return (0.7 + 0.5 * tile.x) * mix(0.35, 1.0, tile.y * groove);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.thatch}
      // Straw: fine streaks down the slope, in layered bands.
      float straw = surfaceNoise(vec2(wall.x * 10.0, wall.y * 1.4));
      float band = smoothstep(0.0, 0.25, fract(wall.y / 0.55));
      return (0.55 + 0.75 * straw) * mix(0.55, 1.0, band);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.plaster}
      // Mottled plaster, darker where rain splashes it near the ground.
      float mottle = 0.8 + 0.35 * surfaceFbm(wall * 1.6);
      return mottle * mix(0.55, 1.0, smoothstep(0.2, 1.4, position.y));
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.planks}
      // Boards with dark gaps and a grain along them.
      float along = floorLike ? position.z : wall.y;
      float plank = floor(along / 0.32);
      float gap = smoothstep(0.0, 0.12, min(fract(along / 0.32), 1.0 - fract(along / 0.32)) * 2.0);
      float grain = 0.85 + 0.25 * surfaceNoise(vec2((floorLike ? position.x : wall.x) * 1.5, along * 12.0));
      return (0.7 + 0.5 * surfaceHash(vec2(plank, 7.0))) * grain * mix(0.35, 1.0, gap);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.stoneBlocks}
      vec2 block = surfaceBricks(plane, vec2(0.55, 0.32), 0.05);
      return (0.65 + 0.6 * block.x) * (0.85 + 0.25 * surfaceNoise(plane * 6.0)) * mix(0.3, 1.0, block.y);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.earth}
      // Broad patches of lighter and darker earth with the odd pale pebble: the ground is not one even tone.
      float patches = surfaceFbm(position.xz * 0.18);
      float pebble = step(0.965, surfaceHash(floor(position.xz * 2.2)));
      return mix(0.35, 1.6, patches) + pebble * 0.9;
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.gravel}
      return 0.7 + 0.6 * surfaceNoise(position.xz * 5.0) * surfaceFbm(position.xz * 0.7 + 2.0);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.flagstones}
      vec2 stone = surfaceBricks(position.xz, vec2(1.1, 0.8), 0.06);
      return (0.6 + 0.6 * stone.x) * (0.85 + 0.25 * surfaceNoise(position.xz * 3.0)) * mix(0.25, 1.0, stone.y);
    #elif SURFACE_PATTERN == ${SURFACE_PATTERN.timber}
      return 0.75 + 0.4 * surfaceNoise(vec2(wall.x * 2.5, wall.y * 14.0));
    #else
      return 1.0;
    #endif
  }
`;

/**
 * Patches a Lambert material to multiply its colour by a world-space pattern. Keeps any patch it already has
 * (copy onBeforeCompile and customProgramCacheKey when cloning, as SeeThrough does).
 */
export function markSurfacePattern(material, pattern) {
  const previousPatch = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previousPatch.call(material, shader, renderer);
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', vertexBody);
    shader.fragmentShader = `#define SURFACE_PATTERN ${pattern}\n${fragmentHead}${shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n  diffuseColor.rgb *= surfacePattern(vSurfacePosition, normalize(vSurfaceNormal));')}`;
  };
  material.customProgramCacheKey = () => `${previousKey}|surface-pattern-${pattern}`;
  return material;
}
