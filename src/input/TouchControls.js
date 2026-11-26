// How far the stick must be pushed (0..1) to run instead of walk.
const RUN_TILT = 0.95;

// Bold, filled icons, so a thumb knows each button at a glance without reading.
const icon = (paths) => `<svg class="touch-icon" viewBox="0 0 48 48" aria-hidden="true">${paths}</svg>`;
const ICONS = Object.freeze({
  // A katana cutting up to the right through a fiery arc, with a glint at its point.
  slash: icon(`
    <path d="M5 33 C7 14 21 4 41 5 C26 9 14 18 9 36 Z" fill="#ffb35c" opacity="0.9"/>
    <path d="M8 31 C11 17 22 9 35 8 C24 12 15 19 11 33 Z" fill="#fff3d6" opacity="0.7"/>
    <path d="M17 32 L40 7 L44 4 L42 9 L19 34 Z" fill="currentColor"/>
    <circle cx="17" cy="33.5" r="3.4" fill="#1e1410" stroke="currentColor" stroke-width="1.4"/>
    <path d="M14.5 36 L7 43.5" stroke="#3a2a22" stroke-width="5" stroke-linecap="round"/>
    <path d="M13 37.5 L11 39.5 M10.5 40 L8.5 42" stroke="#c9a46a" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M42 1 L43.2 4.8 L47 6 L43.2 7.2 L42 11 L40.8 7.2 L37 6 L40.8 4.8 Z" fill="#ffffff"/>`),
  // Charging chevrons with wind streaks tearing off behind them.
  dash: icon(`
    <path d="M2 15 L19 18 L2 20 Z M0 23 L17 24 L0 26 Z M3 30 L18 30.5 L3 33 Z" fill="currentColor" opacity="0.55"/>
    <path d="M16 10 L28 24 L16 38 L20 24 Z" fill="currentColor" opacity="0.6"/>
    <path d="M26 8 L42 24 L26 40 L31 24 Z" fill="currentColor"/>`),
  pause: icon('<rect x="13" y="10" width="7" height="28" rx="1.5" fill="currentColor"/><rect x="28" y="10" width="7" height="28" rx="1.5" fill="currentColor"/>'),
});

/**
 * On-screen touch controls behind the input source interface (see CombinedInput):
 * a floating joystick wherever the left thumb lands, big slash and dash buttons and a pause button.
 */
export class TouchControls {
  #root;
  #stick;
  #base;
  #knob;
  #pending = new Set();
  #slashHeld = false;

  constructor(root, stick) {
    this.#root = root;
    this.#stick = stick;
    this.#base = this.#element('div', 'stick-base');
    this.#knob = this.#element('div', 'stick-knob', this.#base);
    this.#button('touch-slash', 'slash');
    this.#button('touch-dash', 'dash');
    this.#button('touch-pause', 'pause');

    root.addEventListener('pointerdown', (event) => this.#onStickDown(event));
    root.addEventListener('pointermove', (event) => this.#onStickMove(event));
    root.addEventListener('pointerup', (event) => this.#onStickUp(event));
    root.addEventListener('pointercancel', (event) => this.#onStickUp(event));
  }

  show(visible) {
    this.#root.hidden = !visible;
  }

  moveAxis() { return this.#stick.vector; }
  consumeSlash() { return this.#pending.delete('slash'); }
  isSlashHeld() { return this.#slashHeld; }
  // Pushing the stick all the way out runs.
  isRunHeld() { return Math.hypot(this.#stick.vector.x, this.#stick.vector.y) >= RUN_TILT; }
  // Thumbs aim with the stick: the ninja faces the way he moves.
  aimScreen() { return null; }
  consumeStart() { return this.#pending.delete('start'); }
  consumePause() { return this.#pending.delete('pause'); }
  consumeDash() { return this.#pending.delete('dash'); }
  // Phones have hardware volume; there is no mute button.
  consumeMute() { return false; }
  consumeZoom() { return 0; }
  // Taps pick a card through its button (ui/PowerCards.js).
  consumeCardPick() { return -1; }
  consumeCardStep() { return 0; }
  consumeCardConfirm() { return false; }
  // Taps use the pause menu's own buttons (Screens.showPause).
  consumeMenuRow() { return 0; }
  consumeMenuValue() { return 0; }

  #onStickDown(event) {
    // preventDefault stops the browser from also firing a mouse click (which would slash twice).
    event.preventDefault();
    this.#pending.add('start');
    if (event.clientX > this.#root.clientWidth / 2) return;
    if (!this.#stick.press(event.pointerId, event.clientX, event.clientY)) return;
    this.#root.setPointerCapture(event.pointerId);
    this.#placeStick(event.clientX, event.clientY);
  }

  #onStickMove(event) {
    this.#stick.move(event.pointerId, event.clientX, event.clientY);
    const { origin, vector, radius } = this.#stick;
    if (!origin) return;
    this.#knob.style.transform = `translate(${vector.x * radius}px, ${-vector.y * radius}px)`;
  }

  #onStickUp(event) {
    this.#stick.release(event.pointerId);
    if (this.#stick.origin) return;
    this.#base.classList.remove('active');
    this.#knob.style.transform = '';
  }

  #placeStick(x, y) {
    this.#base.style.left = `${x}px`;
    this.#base.style.top = `${y}px`;
    this.#base.classList.add('active');
  }

  #button(className, action) {
    const button = this.#element('button', className);
    button.type = 'button';
    button.innerHTML = ICONS[action];
    button.setAttribute('aria-label', action);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.#pending.add(action).add('start');
      if (action === 'slash') this.#slashHeld = true;
    });
    if (action !== 'slash') return;
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      button.addEventListener(type, () => { this.#slashHeld = false; });
    }
  }

  #element(tag, className, parent = this.#root) {
    const element = document.createElement(tag);
    element.className = className;
    parent.append(element);
    return element;
  }
}
