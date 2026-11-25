import * as THREE from 'three';

// Dark, muted night colours; only lit windows, lanterns and embers glow warm.
export const COLORS = Object.freeze({
  ground: 0x403c5c,
  // Old Japan at night: pale plaster between dark timber, red-lacquered pillars, dark tile and straw thatch.
  plaster: 0x6e6c82,
  timber: 0x2c2228,
  thatch: 0x5c4c3c,
  stoneBase: 0x4a4858,
  bronze: 0x7a6a48,
  maple: 0xb04a30,
  mapleLeaf: 0xc85a3a,
  path: 0x4c4862,
  plaza: 0x55516c,
  roof: 0x2a2e48,
  window: 0xffa04a,
  door: 0x241d38,
  fence: 0x5e5698,
  lantern: 0xffd27a,
  stone: 0x5a5868,
  pine: 0x48b49a,
  cherry: 0xa8687e,
  bamboo: 0x3e7a5c,
  trunk: 0x2a2026,
  grass: 0x3c3c46,
  water: 0x0e1830,
  wood: 0x3a2c30,
  torii: 0x7a2a2e,
  pillar: 0x241c26,
  porch: 0x3a3048,
  leaf: 0xd8a640,
  petal: 0xd89ab0,
  ember: 0xffb050,
});

const NOISE_TEXTURE_SIZE = 128;

/** Every material in the village, created once and shared. */
export function createMaterials() {
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  return {
    ground: lambert(COLORS.ground, { map: createNoiseTexture(60) }),
    path: lambert(COLORS.path, { map: createNoiseTexture(4) }),
    plaza: lambert(COLORS.plaza, { map: createNoiseTexture(8) }),
    plaster: lambert(COLORS.plaster, { map: createNoiseTexture(3) }),
    timber: lambert(COLORS.timber),
    // Roofs are open shells, so the underside of the eaves shows from below.
    roof: lambert(COLORS.roof, { map: createNoiseTexture(5), side: THREE.DoubleSide }),
    thatch: lambert(COLORS.thatch, { map: createNoiseTexture(9), side: THREE.DoubleSide }),
    stoneBase: lambert(COLORS.stoneBase, { map: createNoiseTexture(2) }),
    bronze: lambert(COLORS.bronze, { emissive: COLORS.bronze, emissiveIntensity: 0.25 }),
    // Paper screens (shoji) lit from inside.
    glass: new THREE.MeshBasicMaterial({ color: COLORS.window }),
    door: lambert(COLORS.door, { emissive: COLORS.fence, emissiveIntensity: 0.15 }),
    fence: lambert(COLORS.fence, { emissive: COLORS.fence, emissiveIntensity: 0.2 }),
    lanternGlow: new THREE.MeshBasicMaterial({ color: COLORS.lantern }),
    stone: lambert(COLORS.stone),
    pine: lambert(COLORS.pine, { flatShading: true }),
    cherry: lambert(COLORS.cherry, { flatShading: true, emissive: COLORS.cherry, emissiveIntensity: 0.15 }),
    maple: lambert(COLORS.maple, { flatShading: true, emissive: COLORS.maple, emissiveIntensity: 0.2 }),
    bamboo: lambert(COLORS.bamboo, { emissive: COLORS.bamboo, emissiveIntensity: 0.15 }),
    trunk: lambert(COLORS.trunk),
    grass: lambert(COLORS.grass, { map: createNoiseTexture(20) }),
    blade: lambert(COLORS.grass),
    fallenLeaf: lambert(COLORS.leaf, { emissive: COLORS.leaf, emissiveIntensity: 0.3 }),
    // The water's speckle scrolls (Village.update), so the stream flows in glyphs.
    water: lambert(COLORS.water, { map: createNoiseTexture(30), emissive: 0x16244a, emissiveIntensity: 0.5 }),
    wood: lambert(COLORS.wood),
    torii: lambert(COLORS.torii, { emissive: COLORS.torii, emissiveIntensity: 0.25 }),
    pillar: lambert(COLORS.pillar),
    porch: lambert(COLORS.porch),
  };
}

/** Speckled grey noise: gives flat surfaces varied glyphs instead of one repeated character. */
function createNoiseTexture(repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = NOISE_TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(NOISE_TEXTURE_SIZE, NOISE_TEXTURE_SIZE);
  for (let i = 0; i < NOISE_TEXTURE_SIZE * NOISE_TEXTURE_SIZE; i++) {
    const shade = 150 + Math.random() * 105;
    image.data.set([shade, shade, shade, 255], i * 4);
  }
  context.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
