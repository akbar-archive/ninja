const KEYS = Object.freeze({
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  slash: ['Space'],
  // Shift: a tap dashes, holding it runs (the run starts as soon as the dash ends).
  dash: ['ShiftLeft', 'ShiftRight'],
  mute: ['KeyM'],
  pause: ['Escape', 'KeyP'],
});
// Keys 1-3 (top row or numpad) pick the power card in that place.
const CARD_KEYS = Object.freeze([['Digit1', 'Numpad1'], ['Digit2', 'Numpad2'], ['Digit3', 'Numpad3']]);
const NO_CARD = -1;
// The card selection: down/right (S, D) is next, up/left (W, A) previous; Space or Enter takes the selected card.
const CARD_NEXT_KEYS = Object.freeze([...KEYS.down, ...KEYS.right]);
const CARD_PREVIOUS_KEYS = Object.freeze([...KEYS.up, ...KEYS.left]);
// The menus: up/down (W, S) picks a row, left/right (A, D) changes a setting.
const CARD_CONFIRM_KEYS = Object.freeze([...KEYS.slash, 'Enter', 'NumpadEnter']);
const SCROLL_KEYS = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;

/** Keyboard and mouse, behind the input source interface (see CombinedInput). */
export class KeyboardMouseInput {
  #held = new Set();
  #pending = new Set();
  #axis = { x: 0, y: 0 };
  #zoomSteps = 0;
  #cardPick = NO_CARD;
  #cardStep = 0;
  #menuRow = 0;
  #menuValue = 0;
  #mouseHeld = false;
  // The cursor in normalized device coordinates (-1..1, +y up); null until the mouse first moves.
  #pointer = null;
  // Clicks aim at the cursor; Space strikes the way the ninja faces (the cursor may sit anywhere, unseen).
  #aimWithMouse = false;
  // Phones copy each tap into mouse events (a tap on Play, on the left, once aimed every later strike left).
  // Pointer events come first and say what made them, so the mouse events that follow a touch are ignored.
  #pointerIsMouse = true;

  constructor(target) {
    for (const type of ['pointerdown', 'pointermove']) {
      target.addEventListener(type, (event) => { this.#pointerIsMouse = event.pointerType === 'mouse'; }, { capture: true });
    }
    target.addEventListener('keydown', (event) => this.#onKeyDown(event));
    target.addEventListener('keyup', (event) => this.#held.delete(event.code));
    target.addEventListener('blur', () => {
      this.#held.clear();
      this.#mouseHeld = false;
    });
    target.addEventListener('mousedown', (event) => {
      if (!this.#pointerIsMouse || event.button !== PRIMARY_BUTTON) return;
      this.#pending.add('slash');
      this.#mouseHeld = true;
      this.#aimWithMouse = true;
    });
    target.addEventListener('mousemove', (event) => {
      if (!this.#pointerIsMouse) return;
      this.#pointer ??= { x: 0, y: 0 };
      this.#pointer.x = (event.clientX / target.innerWidth) * 2 - 1;
      this.#pointer.y = 1 - (event.clientY / target.innerHeight) * 2;
    });
    target.addEventListener('mouseup', (event) => {
      if (event.button === PRIMARY_BUTTON) this.#mouseHeld = false;
    });
    target.addEventListener('mousedown', (event) => {
      if (this.#pointerIsMouse && event.button === SECONDARY_BUTTON) this.#pending.add('dash');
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
  isSlashHeld() { return this.#mouseHeld || this.#isHeld(KEYS.slash); }
  isRunHeld() { return this.#isHeld(KEYS.dash); }
  aimScreen() { return this.#aimWithMouse ? this.#pointer : null; }
  consumePause() { return this.#pending.delete('pause'); }
  consumeDash() { return this.#pending.delete('dash'); }
  consumeMute() { return this.#pending.delete('mute'); }

  consumeCardPick() {
    const pick = this.#cardPick;
    this.#cardPick = NO_CARD;
    return pick;
  }

  consumeCardStep() {
    const step = this.#cardStep;
    this.#cardStep = 0;
    return step;
  }

  consumeCardConfirm() { return this.#pending.delete('cardConfirm'); }

  consumeMenuRow() {
    const step = this.#menuRow;
    this.#menuRow = 0;
    return step;
  }

  consumeMenuValue() {
    const step = this.#menuValue;
    this.#menuValue = 0;
    return step;
  }

  consumeZoom() {
    const steps = this.#zoomSteps;
    this.#zoomSteps = 0;
    return steps;
  }

  #onKeyDown(event) {
    if (SCROLL_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) {
      // Holding left or right keeps changing a menu setting (the volume runs up or down).
      if (KEYS.right.includes(event.code)) this.#menuValue++;
      if (KEYS.left.includes(event.code)) this.#menuValue--;
      return;
    }
    this.#held.add(event.code);
    if (KEYS.slash.includes(event.code)) {
      this.#pending.add('slash');
      this.#aimWithMouse = false;
    }
    if (KEYS.pause.includes(event.code)) this.#pending.add('pause');
    if (KEYS.dash.includes(event.code)) this.#pending.add('dash');
    if (KEYS.mute.includes(event.code)) this.#pending.add('mute');
    const card = CARD_KEYS.findIndex((codes) => codes.includes(event.code));
    if (card !== NO_CARD) this.#cardPick = card;
    if (CARD_NEXT_KEYS.includes(event.code)) this.#cardStep++;
    if (CARD_PREVIOUS_KEYS.includes(event.code)) this.#cardStep--;
    if (KEYS.down.includes(event.code)) this.#menuRow++;
    if (KEYS.up.includes(event.code)) this.#menuRow--;
    if (KEYS.right.includes(event.code)) this.#menuValue++;
    if (KEYS.left.includes(event.code)) this.#menuValue--;
    if (CARD_CONFIRM_KEYS.includes(event.code)) this.#pending.add('cardConfirm');
  }

  #direction(negativeKeys, positiveKeys) {
    return (this.#isHeld(positiveKeys) ? 1 : 0) - (this.#isHeld(negativeKeys) ? 1 : 0);
  }

  #isHeld(keys) {
    return keys.some((code) => this.#held.has(code));
  }
}
