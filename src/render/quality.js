// The cell size is the figures' fine glyph; world glyphs are WORLD_CELL_FACTOR times larger.
const PIXELS_PER_CELL_DIVISOR = 180;
const MIN_CELL_SIZE = 3;
const MAX_CELL_SIZE = 7;
const MAX_PIXEL_RATIO = 2;

/**
 * Render settings for a device. Cell size follows the short screen side so a phone
 * shows a similar number of character rows in either orientation.
 */
export function chooseQuality({ isTouch, width, height, devicePixelRatio }) {
  const idealCellSize = Math.round(Math.min(width, height) / PIXELS_PER_CELL_DIVISOR);
  return {
    cellSize: Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, idealCellSize)),
    pixelRatio: Math.min(devicePixelRatio, MAX_PIXEL_RATIO),
    shadows: !isTouch,
  };
}
