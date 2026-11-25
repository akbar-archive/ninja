/**
 * Input source interface, implemented by every input class:
 *   moveAxis(): {x, y}   screen-relative, +y = up, length <= 1
 *   consumeSlash(): boolean
 *   isSlashHeld(): boolean   whether slash is down right now (holding charges the draw-cut)
 *   isRunHeld(): boolean
 *   isDashHeld(): boolean   whether dash is down right now (attacking while it is held whirls)
 *   aimScreen(): {x, y} | null   where the player aims, in normalized device coordinates; null when not aiming
 *   consumeStart(): boolean
 *   consumePause(): boolean
 *   consumeDash(): boolean
 *   consumeMute(): boolean
 *   consumeZoom(): number   wheel steps since the last call
 *
 * CombinedInput merges several sources (keyboard + touch) behind the same interface.
 */
export class CombinedInput {
  #sources;
  #axis = { x: 0, y: 0 };

  constructor(sources) {
    this.#sources = sources;
  }

  moveAxis() {
    let x = 0;
    let y = 0;
    for (const source of this.#sources) {
      const axis = source.moveAxis();
      x += axis.x;
      y += axis.y;
    }
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    this.#axis.x = x * scale;
    this.#axis.y = y * scale;
    return this.#axis;
  }

  consumeSlash() { return this.#any((source) => source.consumeSlash()); }
  isSlashHeld() { return this.#sources.some((source) => source.isSlashHeld()); }
  isRunHeld() { return this.#sources.some((source) => source.isRunHeld()); }
  isDashHeld() { return this.#sources.some((source) => source.isDashHeld()); }

  aimScreen() {
    for (const source of this.#sources) {
      const aim = source.aimScreen();
      if (aim) return aim;
    }
    return null;
  }
  consumeStart() { return this.#any((source) => source.consumeStart()); }
  consumePause() { return this.#any((source) => source.consumePause()); }
  consumeDash() { return this.#any((source) => source.consumeDash()); }
  consumeMute() { return this.#any((source) => source.consumeMute()); }

  consumeZoom() {
    return this.#sources.reduce((steps, source) => steps + source.consumeZoom(), 0);
  }

  /** Drains every pending press so nothing buffered leaks into the next game state. */
  drain() {
    this.consumeSlash();
    this.consumeStart();
    this.consumePause();
    this.consumeDash();
    this.consumeZoom();
  }

  // Asks every source (no short-circuit) so each one's queued press is consumed.
  #any(consume) {
    let pressed = false;
    for (const source of this.#sources) pressed = consume(source) || pressed;
    return pressed;
  }
}
