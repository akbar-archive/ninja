import * as THREE from 'three';

/** Draws `glyphs` left to right into one white-on-black strip, one square cell per glyph. */
export function createGlyphAtlas(glyphs, glyphPixels) {
  const characters = [...glyphs];
  const canvas = document.createElement('canvas');
  canvas.width = glyphPixels * characters.length;
  canvas.height = glyphPixels;

  const context = canvas.getContext('2d');
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = `bold ${Math.round(glyphPixels * 0.95)}px "Courier New", monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  characters.forEach((character, index) => {
    context.fillText(character, (index + 0.5) * glyphPixels, glyphPixels * 0.55);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { texture, count: characters.length };
}
