// The cell size is the figures' fine glyph; world glyphs are larger, by a factor that depends on the surface (glyphStyles.js).
// Every screen shows about this many fine rows on its short side, whatever its size, density or zoom.
const TARGET_ROWS = 270;
// Below this a glyph is no longer a letter, just a dot.
const MIN_CELL_DEVICE_PIXELS = 3;
const MAX_PIXEL_RATIO = 2;

/**
 * Render settings for a device. The grid is sized in physical (device) pixels, so browser
 * zoom, high-DPI screens and phones all get the same fine detail; cellSize is returned in CSS pixels.
 */
export function chooseQuality({ isTouch, width, height, devicePixelRatio }) {
  const pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  const shortSideDevicePixels = Math.min(width, height) * pixelRatio;
  const cellDevicePixels = Math.max(MIN_CELL_DEVICE_PIXELS, Math.round(shortSideDevicePixels / TARGET_ROWS));
  return {
    cellSize: cellDevicePixels / pixelRatio,
    pixelRatio,
    shadows: !isTouch,
  };
}
