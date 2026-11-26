/**
 * Input source interface, implemented by every input class:
 *   moveAxis(): {x, y}   screen-relative, +y = up, length <= 1
 *   consumeSlash(): boolean
 *   isSlashHeld(): boolean   whether slash is down right now (holding charges the draw-cut)
 *   isRunHeld(): boolean
 *   aimScreen(): {x, y} | null   where the player aims, in normalized device coordinates; null when not aiming
 *   consumeStart(): boolean
 *   consumePause(): boolean
 *   consumeDash(): boolean
 *   consumeMute(): boolean
 *   consumeZoom(): number   wheel steps since the last call
 *   consumeCardPick(): number   0..2 for a power card chosen by key since the last call, -1 for none
 *   consumeCardStep(): number   net moves of the card selection since the last call (+1 next, -1 previous)
 *   consumeCardConfirm(): boolean   take the selected card (or, in the pause menu, the selected row)
 *   consumeMenuRow(): number   net moves of the pause menu's row since the last call (+1 down, -1 up)
 *   consumeMenuValue(): number   net changes of the selected row's value since the last call (+1 right, -1 left)
 *
 * CombinedInput merges several sources (keyboard + touch) behind the same interface.
 */
const NO_CARD = -1;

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

  consumeCardPick() {
    // Asks every source, so none keeps a stale pick for the next card screen.
    let pick = NO_CARD;
    for (const source of this.#sources) {
      const sourcePick = source.consumeCardPick();
      if (pick === NO_CARD) pick = sourcePick;
    }
    return pick;
  }

  consumeCardStep() {
    return this.#sources.reduce((steps, source) => steps + source.consumeCardStep(), 0);
  }

  consumeCardConfirm() { return this.#any((source) => source.consumeCardConfirm()); }

  consumeMenuRow() {
    return this.#sources.reduce((steps, source) => steps + source.consumeMenuRow(), 0);
  }

  consumeMenuValue() {
    return this.#sources.reduce((steps, source) => steps + source.consumeMenuValue(), 0);
  }

  /** Drains every pending press so nothing buffered leaks into the next game state. */
  drain() {
    this.consumeSlash();
    this.consumeStart();
    this.consumePause();
    this.consumeDash();
    this.consumeZoom();
    this.consumeCardPick();
    this.consumeCardStep();
    this.consumeCardConfirm();
    this.consumeMenuRow();
    this.consumeMenuValue();
  }

  // Asks every source (no short-circuit) so each one's queued press is consumed.
  #any(consume) {
    let pressed = false;
    for (const source of this.#sources) pressed = consume(source) || pressed;
    return pressed;
  }
}
