import { levelNumeral } from '../rules/Powers.js';

// The chosen card stays lit this long after the others have gone, so the player sees what they took, while play
// already goes on (game/PowerPick.js does not wait); then it fades (styles.css .power-card opacity, 350 ms) and the
// panel hides.
const CHOSEN_HOLD_SECONDS = 0.8;
const FADE_SECONDS = 0.35;
const TITLE = 'Choose a power';

/**
 * The power cards after a wave: a big plain title and up to three cards on the left, like the other panels.
 * A card is a button (click or tap picks it); on desktop it also shows its key, 1-3, and the selected one is lit.
 */
export class PowerCards {
  #panel;
  #keyboard;
  #buttons = [];
  #holdTimer = null;
  #hideTimer = null;

  constructor(root, { isTouch }) {
    this.#keyboard = !isTouch;
    this.#panel = document.createElement('div');
    this.#panel.className = 'screen-panel power-pick';
    this.#panel.hidden = true;
    root.append(this.#panel);
  }

  /**
   * @param {{name: string, level: number, line: string}[]} cards
   * @param {(index: number) => void} onPick called for a click or tap on a card
   */
  show(cards, onPick) {
    this.#clearTimers();
    const title = document.createElement('h1');
    title.textContent = TITLE;
    this.#buttons = cards.map((card, index) => this.#button(card, index, onPick));
    this.#panel.replaceChildren(title, ...this.#buttons);
    this.#panel.classList.remove('picked');
    this.#panel.hidden = false;
  }

  /** Lights the card the keyboard would take. Not DOM focus: a focused button would also take Space itself. */
  select(index) {
    // Phones have no keys to move it: there a lit card would only look already taken.
    if (!this.#keyboard) return;
    this.#buttons.forEach((button, i) => button.classList.toggle('selected', i === index));
  }

  /** The others fade at once; the chosen card stays lit (disabled: only shown), then fades too and the panel hides. */
  choose(index) {
    this.#panel.classList.add('picked');
    this.#buttons.forEach((button, i) => {
      button.disabled = true;
      button.classList.add(i === index ? 'chosen' : 'fading');
    });
    this.#clearTimers();
    this.#holdTimer = setTimeout(() => this.#buttons[index].classList.add('fading'), CHOSEN_HOLD_SECONDS * 1000);
    this.#hideTimer = setTimeout(() => this.hide(), (CHOSEN_HOLD_SECONDS + FADE_SECONDS) * 1000);
  }

  hide() {
    this.#clearTimers();
    this.#panel.hidden = true;
  }

  #clearTimers() {
    clearTimeout(this.#holdTimer);
    clearTimeout(this.#hideTimer);
  }

  #button({ name, level, line }, index, onPick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'power-card';
    const heading = document.createElement('span');
    heading.className = 'power-card-name';
    if (this.#keyboard) heading.append(span('power-card-key', `${index + 1}`));
    heading.append(name, span('power-card-level', levelNumeral(level)));
    button.append(heading, span('power-card-line', line));
    button.addEventListener('click', () => onPick(index), { once: true });
    return button;
  }
}

function span(className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}
