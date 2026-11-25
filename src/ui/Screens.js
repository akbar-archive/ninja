const BANNER_SECONDS = 1.4;

// Kept deliberately plain: a child or a grandparent should get it at a glance.
const COPY = Object.freeze({
  title: 'ASCII Samurai',
  play: { touch: 'Tap to play', desktop: 'Press any key to play' },
  controls: {
    touch: 'Left thumb to move. SLASH to strike. DASH to dodge.',
    desktop: 'WASD to move. Space to slash. Shift to dash.',
  },
  rotate: 'Turn your phone sideways',
  // Required by the katana model's CC BY 4.0 licence (assets/katana/LICENSE.txt).
  credit: 'Katana model by AtaTan (CC BY 4.0)',
});

/**
 * Full-screen moments: title, wave banner, pause, game over, plus the rotate hint.
 * Panels sit on the left over a fade, so the samurai stays visible beside them.
 */
export class Screens {
  #panel;
  #banner;
  #rotateHint;
  #device;
  #bannerTimer = null;

  constructor(root, { isTouch }) {
    this.#device = isTouch ? 'touch' : 'desktop';
    this.#panel = this.#element(root, 'screen-panel');
    this.#banner = this.#element(root, 'wave-banner');
    this.#rotateHint = this.#element(root, 'rotate-hint');
    this.#rotateHint.textContent = COPY.rotate;
  }

  /** @param {{wave:number, defeated:number}|null} best */
  showTitle(best) {
    this.#showPanel(`
      <h1>${COPY.title}</h1>
      <p class="prompt">${COPY.play[this.#device]}</p>
      <p class="note">${COPY.controls[this.#device]}</p>
      ${best ? `<p class="note">Best: ${describe(best)}</p>` : ''}
      <p class="credit">${COPY.credit}</p>`);
  }

  showPause() {
    this.#showPanel(`
      <h1>Paused</h1>
      <p class="prompt">${COPY.play[this.#device]}</p>`);
  }

  showGameOver({ wave, defeated }, { isNewBest, best }, onPlayAgain) {
    this.#showPanel(`
      <h1>You fell</h1>
      <p class="prompt">${describe({ wave, defeated })}</p>
      <p class="note">${isNewBest ? 'Your best ever!' : `Best: ${describe(best)}`}</p>
      <button type="button" class="play-again">Play again</button>`);
    const button = this.#panel.querySelector('.play-again');
    button.addEventListener('click', onPlayAgain, { once: true });
    button.focus({ preventScroll: true });
  }

  showWaveBanner(wave) {
    this.#banner.textContent = `Wave ${wave}`;
    this.#banner.hidden = false;
    clearTimeout(this.#bannerTimer);
    this.#bannerTimer = setTimeout(() => { this.#banner.hidden = true; }, BANNER_SECONDS * 1000);
  }

  hide() {
    this.#panel.hidden = true;
  }

  setRotateHint(visible) {
    this.#rotateHint.hidden = !visible;
  }

  #showPanel(html) {
    this.#panel.innerHTML = html;
    this.#panel.hidden = false;
  }

  #element(root, className) {
    const element = document.createElement('div');
    element.className = className;
    element.hidden = true;
    root.append(element);
    return element;
  }
}

const wavesSurvived = (wave) => Math.max(0, wave - 1);
const describe = ({ wave, defeated }) => `${wavesSurvived(wave)} waves, ${defeated} enemies`;
