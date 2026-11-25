const FULL_HEART = '❤️';
const EMPTY_HEART = '🖤';

/** Hearts and wave number: the only information shown during play. */
export class Hud {
  #root;
  #hearts;
  #wave;
  #shown = '';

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
    this.#hearts.textContent = FULL_HEART.repeat(health.current) + EMPTY_HEART.repeat(health.max - health.current);
    this.#wave.textContent = wave > 0 ? `WAVE ${wave}` : '';
  }
}
