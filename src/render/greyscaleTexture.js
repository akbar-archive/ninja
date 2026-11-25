import * as THREE from 'three';

/**
 * Returns a black/white/grey copy of a loaded texture: the ronin must stay colourless
 * whatever the source artwork's palette. Runs once at load time.
 */
export function greyscaleTexture(texture) {
  const { width, height } = texture.image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(texture.image, 0, 0);
  const pixels = context.getImageData(0, 0, width, height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const grey = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    data[i] = data[i + 1] = data[i + 2] = grey;
  }
  context.putImageData(pixels, 0, 0);

  const grey = new THREE.CanvasTexture(canvas);
  // Keep the source's UV conventions (glTF textures are not flipped).
  grey.flipY = texture.flipY;
  grey.colorSpace = THREE.SRGBColorSpace;
  return grey;
}
