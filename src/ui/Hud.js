// A heart drawn in glyphs, sparse at the edges and dense in the middle, like the figures on screen.
const HEART = [
  ' .##. .##. ',
  '.#########.',
  " '#######' ",
  "   '###'   ",
  "     '     ",
].join('\n');

/** Hearts and wave number: the only information shown during play. */
export class Hud {
  #root;
  #hearts;
  #wave;
  #shown = '';
  #lastHearts = null;

  constructor({ root, hearts, wave }) {
    this.#root = root;
    this.#hearts = hearts;
    this.#wave = wave;
  }

  show(visible) {
    this.#root.hidden = !visible;
  }

  /** Touches the DOM only when something changed. */
  render(health, wave) {
    const key = `${health.current}/${health.max}/${wave}`;
    if (key === this.#shown) return;
    this.#shown = key;
    this.#renderHearts(health);
    this.#hearts.setAttribute('aria-label', `health ${health.current} of ${health.max}`);
    this.#wave.textContent = wave > 0 ? `Wave ${wave}` : '';
  }

  #renderHearts({ current, max }) {
    if (this.#hearts.childElementCount !== max) {
      this.#hearts.replaceChildren(...Array.from({ length: max }, () => {
        const heart = document.createElement('pre');
        heart.textContent = HEART;
        heart.setAttribute('aria-hidden', 'true');
        return heart;
      }));
    }
    // A heart won back pops (not at the start of a run, when every heart refills at once).
    const won = this.#lastHearts !== null && current === this.#lastHearts + 1 ? current - 1 : -1;
    this.#lastHearts = current;
    [...this.#hearts.children].forEach((heart, i) => {
      heart.className = `heart ${i < current ? 'full' : 'empty'}${i === won ? ' won' : ''}`;
    });
  }
}
