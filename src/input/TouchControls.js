// How far the stick must be pushed (0..1) to run instead of walk.
const RUN_TILT = 0.95;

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
  #dashHeld = false;

  constructor(root, stick) {
    this.#root = root;
    this.#stick = stick;
    this.#base = this.#element('div', 'stick-base');
    this.#knob = this.#element('div', 'stick-knob', this.#base);
    this.#button('touch-slash', 'SLASH', 'slash');
    this.#button('touch-dash', 'DASH', 'dash');
    this.#button('touch-pause', 'II', 'pause');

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
  // Thumbs aim with the stick: the samurai faces the way he moves.
  aimScreen() { return null; }
  isDashHeld() { return this.#dashHeld; }
  consumeStart() { return this.#pending.delete('start'); }
  consumePause() { return this.#pending.delete('pause'); }
  consumeDash() { return this.#pending.delete('dash'); }
  // Phones have hardware volume; there is no mute button.
  consumeMute() { return false; }
  consumeZoom() { return 0; }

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

  #button(className, label, action) {
    const button = this.#element('button', className);
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-label', action);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.#pending.add(action).add('start');
      this.#setHeld(action, true);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      button.addEventListener(type, () => this.#setHeld(action, false));
    }
  }

  #setHeld(action, held) {
    if (action === 'slash') this.#slashHeld = held;
    if (action === 'dash') this.#dashHeld = held;
  }

  #element(tag, className, parent = this.#root) {
    const element = document.createElement(tag);
    element.className = className;
    parent.append(element);
    return element;
  }
}
