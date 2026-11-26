// The cell size is the figures' fine glyph; world glyphs are larger, by a factor that depends on the surface (glyphStyles.js).
// Every screen shows about this many fine rows on its short side, whatever its size, density or zoom.
// Lower levels are taken one by one when the frame rate stays low (rules/AutoQuality.js): fewer rows mean
// smaller render targets, then the moon's shadow map goes, then most of the grass.
const QUALITY_LEVELS = Object.freeze([
  { rows: 270, shadows: true, grassShare: 1 },
  { rows: 230, shadows: false, grassShare: 1 },
  { rows: 200, shadows: false, grassShare: 0.5 },
  { rows: 170, shadows: false, grassShare: 0.25 },
]);
export const QUALITY_LEVEL_COUNT = QUALITY_LEVELS.length;
// Below this a glyph is no longer a letter, just a dot.
const MIN_CELL_DEVICE_PIXELS = 3;
const MAX_PIXEL_RATIO = 2;

/**
 * Render settings for a device. The grid is sized in physical (device) pixels, so browser
 * zoom, high-DPI screens and phones all get the same fine detail; cellSize is returned in CSS pixels.
 * @param {{level?: number}} options level: 0 (full) to QUALITY_LEVEL_COUNT - 1 (lightest)
 */
export function chooseQuality({ isTouch, width, height, devicePixelRatio, level = 0 }) {
  const { rows, shadows, grassShare } = QUALITY_LEVELS[level];
  const pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  const shortSideDevicePixels = Math.min(width, height) * pixelRatio;
  const cellDevicePixels = Math.max(MIN_CELL_DEVICE_PIXELS, Math.round(shortSideDevicePixels / rows));
  return {
    cellSize: cellDevicePixels / pixelRatio,
    pixelRatio,
    shadows: shadows && !isTouch,
    grassShare,
  };
}
