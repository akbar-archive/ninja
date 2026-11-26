import { levelNumeral } from './Powers.js';

const SECONDS_PER_MINUTE = 60;
const SEPARATOR = ' · ';

/** What one run achieved beyond waves and kills, for the death screen: best combo, biggest draw-cut, time. */
export class RunStats {
  #best = { combo: 0, drawCut: 0, seconds: 0 };

  get best() { return this.#best; }

  update(dt) {
    this.#best.seconds += dt;
  }

  recordCombo(count) {
    this.#best.combo = Math.max(this.#best.combo, count);
  }

  /** @param {number} fallen enemies one draw-cut felled */
  recordDrawCut(fallen) {
    this.#best.drawCut = Math.max(this.#best.drawCut, fallen);
  }
}

/** m:ss, the way a clock reads. */
export function formatRunTime(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  return `${minutes}:${String(whole % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

/**
 * The death screen's extra lines: the run's bests and time, then the powers taken. Parts with nothing to say are
 * left out, so a plain run gets one short line.
 * @param {{combo: number, drawCut: number, seconds: number}} best
 * @param {{name: string, level: number}[]} taken
 */
export function summaryLines({ combo, drawCut, seconds }, taken) {
  const bests = [`Best combo ${combo}`];
  if (drawCut > 0) bests.push(`Biggest draw-cut ${drawCut}`);
  bests.push(formatRunTime(seconds));
  const lines = [bests.join(SEPARATOR)];
  if (taken.length > 0) lines.push(taken.map(({ name, level }) => `${name} ${levelNumeral(level)}`).join(SEPARATOR));
  return lines;
}
