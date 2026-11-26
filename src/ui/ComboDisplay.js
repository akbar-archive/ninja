// A chain of one is not a combo.
const MIN_SHOWN = 2;
// The chain at which the counter is at its most dramatic (biggest, reddest, shaking hardest).
const FULL_HEAT_AT = 15;

/** 0 (calm, at x2) to 1 (at FULL_HEAT_AT and beyond): how dramatic the counter looks. */
export function comboHeat(count) {
  return Math.min(1, Math.max(0, (count - MIN_SHOWN) / (FULL_HEAT_AT - MIN_SHOWN)));
}

/**
 * The big "×N" that pops up while kills are chained, then fades on its own (CSS animation). It grows, reddens,
 * glows and shakes more with every kill of the chain (the CSS reads --heat), while the game itself never pauses.
 */
export class ComboDisplay {
  #element;

  constructor(root) {
    this.#element = document.createElement('div');
    this.#element.className = 'combo';
    this.#element.hidden = true;
    root.append(this.#element);
  }

  show(count) {
    if (count < MIN_SHOWN) return;
    this.#element.textContent = `×${count}`;
    this.#element.style.setProperty('--heat', comboHeat(count).toFixed(3));
    this.#element.hidden = false;
    // Restart the pop-and-fade animation on every kill.
    this.#element.classList.remove('pop');
    void this.#element.offsetWidth;
    this.#element.classList.add('pop');
  }

  hide() {
    this.#element.hidden = true;
  }
}
