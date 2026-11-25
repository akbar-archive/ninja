const BANNER_SECONDS = 1.4;

// Each control row: the keys (any of them works) and what they do.
const CONTROLS = Object.freeze({
  desktop: [
    [['W', 'A', 'S', 'D'], 'move'],
    [['Space', 'Click'], 'slash'],
    [['Shift', 'Right-click'], 'dash'],
    [['Esc'], 'pause'],
    [['M'], 'mute'],
  ],
  touch: [
    [['Left thumb'], 'move'],
    [['SLASH'], 'strike'],
    [['DASH'], 'dodge'],
  ],
});

const COPY = Object.freeze({
  title: 'ASCII Samurai',
  seal: '侍',
  tagline: 'They come from every side.',
  start: { touch: 'Tap to begin', desktop: 'Press any key to begin' },
  resume: { touch: 'Tap to resume', desktop: 'Press any key to resume' },
  rotate: 'Rotate your phone for the best view',
});

/**
 * Full-screen moments: title, wave banner, pause, game over, plus the rotate hint.
 * Panels sit in a left column over a fade, so the samurai stays visible beside them.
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
      <div class="title-mark">
        <span class="seal" aria-hidden="true">${COPY.seal}</span>
        <h1>${COPY.title}</h1>
      </div>
      <p class="tagline">${COPY.tagline}</p>
      <p class="prompt">${COPY.start[this.#device]}</p>
      ${this.#controlsTable()}
      ${best ? `<p class="record">Best run: ${describe(best)}</p>` : ''}`);
  }

  showPause() {
    this.#showPanel(`
      <h2>Paused</h2>
      <p class="prompt">${COPY.resume[this.#device]}</p>
      ${this.#controlsTable()}`);
  }

  showGameOver({ wave, defeated }, { isNewBest, best }, onPlayAgain) {
    this.#showPanel(`
      <div class="title-mark">
        <span class="seal" aria-hidden="true">${COPY.seal}</span>
        <h1>Fallen</h1>
      </div>
      <dl class="tally">
        <dt>Waves survived</dt><dd>${wavesSurvived(wave)}</dd>
        <dt>Foes defeated</dt><dd>${defeated}</dd>
      </dl>
      <p class="record">${isNewBest ? 'A new best run.' : `Best run: ${describe(best)}`}</p>
      <button type="button" class="play-again">Fight again</button>`);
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

  #controlsTable() {
    const rows = CONTROLS[this.#device].map(([keys, action]) => `
      <dt>${keys.map((key) => `<kbd>${key}</kbd>`).join('')}</dt><dd>${action}</dd>`);
    return `<dl class="controls">${rows.join('')}</dl>`;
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
const describe = ({ wave, defeated }) => `${wavesSurvived(wave)} waves, ${defeated} foes`;
