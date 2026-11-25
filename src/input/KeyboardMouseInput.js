const KEYS = Object.freeze({
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  slash: ['Space'],
  dash: ['ShiftLeft', 'ShiftRight'],
  mute: ['KeyM'],
  pause: ['Escape', 'KeyP'],
});
const SCROLL_KEYS = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;

/** Keyboard and mouse, behind the input source interface (see CombinedInput). */
export class KeyboardMouseInput {
  #held = new Set();
  #pending = new Set();
  #axis = { x: 0, y: 0 };
  #zoomSteps = 0;

  constructor(target) {
    target.addEventListener('keydown', (event) => this.#onKeyDown(event));
    target.addEventListener('keyup', (event) => this.#held.delete(event.code));
    target.addEventListener('blur', () => this.#held.clear());
    target.addEventListener('mousedown', (event) => {
      if (event.button === PRIMARY_BUTTON) this.#pending.add('slash').add('start');
      if (event.button === SECONDARY_BUTTON) this.#pending.add('dash');
    });
    // Right click dashes, so it must not open the browser menu.
    target.addEventListener('contextmenu', (event) => event.preventDefault());
    target.addEventListener('wheel', (event) => { this.#zoomSteps += Math.sign(event.deltaY); }, { passive: true });
  }

  moveAxis() {
    this.#axis.x = this.#direction(KEYS.left, KEYS.right);
    this.#axis.y = this.#direction(KEYS.down, KEYS.up);
    return this.#axis;
  }

  consumeSlash() { return this.#pending.delete('slash'); }
  consumeStart() { return this.#pending.delete('start'); }
  consumePause() { return this.#pending.delete('pause'); }
  consumeDash() { return this.#pending.delete('dash'); }
  consumeMute() { return this.#pending.delete('mute'); }

  consumeZoom() {
    const steps = this.#zoomSteps;
    this.#zoomSteps = 0;
    return steps;
  }

  #onKeyDown(event) {
    if (SCROLL_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.#held.add(event.code);
    this.#pending.add('start');
    if (KEYS.slash.includes(event.code)) this.#pending.add('slash');
    if (KEYS.pause.includes(event.code)) this.#pending.add('pause');
    if (KEYS.dash.includes(event.code)) this.#pending.add('dash');
    if (KEYS.mute.includes(event.code)) this.#pending.add('mute');
  }

  #direction(negativeKeys, positiveKeys) {
    const isHeld = (keys) => keys.some((code) => this.#held.has(code));
    return (isHeld(positiveKeys) ? 1 : 0) - (isHeld(negativeKeys) ? 1 : 0);
  }
}
