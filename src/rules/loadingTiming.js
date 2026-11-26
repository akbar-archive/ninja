// The loading screen must never flash. Its contents fade in only once loading has taken APPEAR_AFTER_MS
// (styles.css waits the same before showing them); a fast load never shows them at all. Once they have
// appeared they stay at least MIN_VISIBLE_MS, so they never blink on and off.
export const LOADING_TIMING = Object.freeze({ appearAfterMs: 350, minVisibleMs: 700 });

/**
 * How long to wait before dismissing the loading screen.
 * @param {number} readyAt milliseconds since the page began loading, when the game is ready
 * @returns {{waitMs: number, shown: boolean}} shown: whether the contents had appeared
 */
export function loadingDismissal(readyAt, timing = LOADING_TIMING) {
  if (readyAt < timing.appearAfterMs) return { waitMs: 0, shown: false };
  return { waitMs: Math.max(0, timing.appearAfterMs + timing.minVisibleMs - readyAt), shown: true };
}

// The ensō never jumps: what it shows chases the real progress, closing most of the gap each second,
// but never slower than a steady crawl, so the last bit does not drag.
const CHASE = Object.freeze({ ratePerSecond: 3.5, minPerSecond: 0.25 });

/** The next shown progress, moving smoothly from `shown` toward `target` over `dt` seconds (never past it). */
export function chaseProgress(shown, target, dt, chase = CHASE) {
  if (shown >= target) return target;
  const step = Math.max((target - shown) * (1 - Math.exp(-chase.ratePerSecond * dt)), chase.minPerSecond * dt);
  return Math.min(target, shown + step);
}
