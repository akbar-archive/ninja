const BANNER_SECONDS = 1.4;

const COPY = Object.freeze({
  title: 'ASCII SAMURAI',
  start: { touch: 'Tap to start', desktop: 'Press any key' },
  controls: {
    touch: 'Left thumb moves &middot; SLASH strikes &middot; DASH dodges',
    desktop: 'WASD move &middot; SPACE / click slash &middot; SHIFT / right-click dash &middot; M mute',
  },
  resume: { touch: 'Tap to resume', desktop: 'Press any key' },
  rotate: 'Rotate your phone for the best view',
});

/** Full-screen moments: title, wave banner, pause, game over, plus the rotate hint. */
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
      <p class="blink">${COPY.start[this.#device]}</p>
      ${best ? `<p class="hint">Best: ${describe(best)}</p>` : ''}
      <p class="hint">${COPY.controls[this.#device]}</p>`);
  }

  showPause() {
    this.#showPanel(`<h2>PAUSED</h2><p class="blink">${COPY.resume[this.#device]}</p>`);
  }

  showGameOver({ wave, defeated }, { isNewBest, best }, onPlayAgain) {
    this.#showPanel(`
      <h1>FALLEN</h1>
      <p>Waves survived: ${wavesSurvived(wave)}</p>
      <p>Foes defeated: ${defeated}</p>
      ${isNewBest ? '<p class="new-best">NEW BEST</p>' : `<p class="hint">Best: ${describe(best)}</p>`}
      <button type="button" class="play-again">Play again</button>`);
    const button = this.#panel.querySelector('.play-again');
    button.addEventListener('click', onPlayAgain, { once: true });
    button.focus({ preventScroll: true });
  }

  showWaveBanner(wave) {
    this.#banner.textContent = `WAVE ${wave}`;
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
const describe = ({ wave, defeated }) => `${wavesSurvived(wave)} waves &middot; ${defeated} foes`;
