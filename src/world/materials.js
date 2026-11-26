import * as THREE from 'three';
import { GLYPH_STYLE, markGlyphStyle } from '../render/glyphStyles.js';
import { SURFACE_PATTERN, markSurfacePattern } from '../render/surfacePatterns.js';
import { WaterSurface } from './water.js';

// A warm night: every surface keeps its own colour (beige plaster, red-brown timber, blue-grey tile) so the scene
// has contrast, but the earth is dark, so most ground cells stay empty (an even grid of glyphs tired players' eyes).
// Bamboo is drawn in fine letters, which come out brighter, so its colour is kept deep (trees: assets/trees).
export const COLORS = Object.freeze({
  ground: 0x1e1a14,
  // Old Japan at night: pale plaster between dark timber, red-lacquered pillars, dark tile and straw thatch.
  plaster: 0x9a8a70,
  timber: 0x3e2618,
  thatch: 0x7c6440,
  stoneBase: 0x5c5850,
  bronze: 0x7a6a48,
  path: 0x3a3026,
  plaza: 0x4a4640,
  roof: 0x36424e,
  window: 0xffa04a,
  door: 0x3c2a1e,
  fence: 0x6a5236,
  lantern: 0xffd27a,
  stone: 0x6c675e,
  bamboo: 0x4a7a3c,
  grass: 0x1a2414,
  wood: 0x4c3424,
  torii: 0x9e3426,
  pillar: 0x4a1e18,
  porch: 0x4c3a28,
  leaf: 0xd8a640,
  petal: 0xd89ab0,
  ember: 0xffb050,
  // Grass tufts shade from dark roots to lighter tips.
  grassRoot: 0x141c0e,
  grassTip: 0x4e6a34,
});

const BUILDING_GLOW = 0.3;

// Which glyph style draws each material (render/glyphStyles.js). Glowing panes and lantern fire stay unmarked: LIGHT.
// The structure each surface shows (render/surfacePatterns.js), drawn in world space so it is the same scale everywhere.
const PATTERN_OF = Object.freeze({
  ground: SURFACE_PATTERN.earth, grass: SURFACE_PATTERN.earth, path: SURFACE_PATTERN.gravel, plaza: SURFACE_PATTERN.flagstones,
  plaster: SURFACE_PATTERN.plaster, timber: SURFACE_PATTERN.timber, pillar: SURFACE_PATTERN.timber, door: SURFACE_PATTERN.planks,
  porch: SURFACE_PATTERN.planks, wood: SURFACE_PATTERN.planks, fence: SURFACE_PATTERN.timber, torii: SURFACE_PATTERN.timber,
  roof: SURFACE_PATTERN.roofTiles, thatch: SURFACE_PATTERN.thatch,
  stone: SURFACE_PATTERN.stoneBlocks, stoneBase: SURFACE_PATTERN.stoneBlocks,
});

const STYLE_OF = Object.freeze({
  ground: GLYPH_STYLE.ground, path: GLYPH_STYLE.ground, plaza: GLYPH_STYLE.ground, fallenLeaf: GLYPH_STYLE.ground,
  grass: GLYPH_STYLE.grass,
  plaster: GLYPH_STYLE.wall, timber: GLYPH_STYLE.wall, door: GLYPH_STYLE.wall, pillar: GLYPH_STYLE.wall, porch: GLYPH_STYLE.wall,
  roof: GLYPH_STYLE.roof, thatch: GLYPH_STYLE.roof,
  wood: GLYPH_STYLE.wood, fence: GLYPH_STYLE.wood, torii: GLYPH_STYLE.wood,
  water: GLYPH_STYLE.water,
  stone: GLYPH_STYLE.stone, stoneBase: GLYPH_STYLE.stone, bronze: GLYPH_STYLE.stone,
  // Trees and bamboo stay unmarked: they draw in the fine letters, whose pass needs alpha 1 (opaque) to show them.
});

/** Every material in the village, created once and shared. */
export function createMaterials() {
  const water = new WaterSurface();
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const materials = {
    ground: lambert(COLORS.ground),
    path: lambert(COLORS.path),
    plaza: lambert(COLORS.plaza),
    // Buildings glow faintly from within, so they stand out from the dark earth without lighting it.
    plaster: lambert(COLORS.plaster, { emissive: COLORS.plaster, emissiveIntensity: BUILDING_GLOW }),
    timber: lambert(COLORS.timber, { emissive: COLORS.timber, emissiveIntensity: BUILDING_GLOW }),
    // Roofs are open shells, so the underside of the eaves shows from below.
    roof: lambert(COLORS.roof, { side: THREE.DoubleSide, emissive: COLORS.roof, emissiveIntensity: BUILDING_GLOW }),
    thatch: lambert(COLORS.thatch, { side: THREE.DoubleSide, emissive: COLORS.thatch, emissiveIntensity: BUILDING_GLOW }),
    stoneBase: lambert(COLORS.stoneBase),
    bronze: lambert(COLORS.bronze, { emissive: COLORS.bronze, emissiveIntensity: 0.25 }),
    // Paper screens (shoji) lit from inside.
    glass: new THREE.MeshBasicMaterial({ color: COLORS.window }),
    door: lambert(COLORS.door, { emissive: COLORS.fence, emissiveIntensity: 0.15 }),
    fence: lambert(COLORS.fence, { emissive: COLORS.fence, emissiveIntensity: 0.2 }),
    lanternGlow: new THREE.MeshBasicMaterial({ color: COLORS.lantern }),
    stone: lambert(COLORS.stone),
    bamboo: lambert(COLORS.bamboo, { emissive: COLORS.bamboo, emissiveIntensity: 0.15 }),
    grass: lambert(COLORS.grass),
    fallenLeaf: lambert(COLORS.leaf, { emissive: COLORS.leaf, emissiveIntensity: 0.3 }),
    // Flowing water (world/water.js): Village.update lets it flow.
    water: water.material,
    wood: lambert(COLORS.wood),
    torii: lambert(COLORS.torii, { emissive: COLORS.torii, emissiveIntensity: 0.25 }),
    pillar: lambert(COLORS.pillar),
    porch: lambert(COLORS.porch, { emissive: COLORS.porch, emissiveIntensity: BUILDING_GLOW }),
  };
  for (const [name, pattern] of Object.entries(PATTERN_OF)) markSurfacePattern(materials[name], pattern);
  for (const [name, style] of Object.entries(STYLE_OF)) markGlyphStyle(materials[name], style);
  return { ...materials, waterSurface: water };
}
