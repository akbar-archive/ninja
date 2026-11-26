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

/**
 * One atlas for all world styles: a row per style, each drawn at its own glyph size.
 * Returns the texture and, per style, a rect for the shader: (glyph width in u, row bottom in v, row height in v, glyph count).
 * @param {{cell:number, ramp:string}[]} looks
 * @param {number} finePixels the fine cell's size in device pixels, before ATLAS scaling
 */
export function createStyledGlyphAtlas(looks, finePixels, scale) {
  const rows = looks.map(({ cell, ramp }) => ({ characters: [...ramp], size: Math.max(1, Math.round(finePixels * cell * scale)) }));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(...rows.map(({ characters, size }) => characters.length * size));
  canvas.height = rows.reduce((sum, { size }) => sum + size, 0);

  const context = canvas.getContext('2d');
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const rects = [];
  let top = 0;
  for (const { characters, size } of rows) {
    context.font = `bold ${Math.round(size * 0.95)}px "Courier New", monospace`;
    characters.forEach((character, index) => context.fillText(character, (index + 0.5) * size, top + size * 0.55));
    // The texture is flipped vertically on upload, so a row's bottom in v is measured from the canvas bottom.
    rects.push([size / canvas.width, 1 - (top + size) / canvas.height, size / canvas.height, characters.length]);
    top += size;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { texture, rects };
}
