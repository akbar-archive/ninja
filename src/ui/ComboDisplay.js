// A chain of one is not a combo.
const MIN_SHOWN = 2;

/** The big "×N" that pops up while kills are chained, then fades on its own (CSS animation). */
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
