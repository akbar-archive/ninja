const BANNER_SECONDS = 1.4;
const HINT_SECONDS = 6;

// Kept deliberately plain: a child or a grandparent should get it at a glance.
const COPY = Object.freeze({
  title: 'ASCII Ninja',
  play: { touch: 'Tap to play', desktop: 'Press any key to play' },
  controls: {
    touch: 'Left thumb to move. Sword button to strike. Arrow button to dodge.',
    desktop: 'WASD to move. Click to slash. Shift to dash, hold to run.',
  },
  // Shown once, the first time a run reaches the wave that introduces it (game/Hints.js).
  hints: {
    drawCut: {
      touch: 'Hold the sword button, then let go: a draw-cut through a whole line.',
      desktop: 'Hold the click, then let go: a draw-cut through a whole line.',
    },
  },
  rotate: 'Turn your phone sideways',
  // Required by the models' CC BY 4.0 licences (assets/katana/LICENSE.txt, assets/trees/LICENSE.txt).
  credit: 'Models (CC BY 4.0): katana by AtaTan; cherry trees by Jagobo',
});

/**
 * Full-screen moments: title, wave banner, pause, game over, plus the rotate hint.
 * Panels sit on the left over a fade, so the ninja stays visible beside them.
 */
export class Screens {
  #panel;
  #banner;
  #hint;
  #rotateHint;
  #device;
  #bannerTimer = null;
  #hintTimer = null;

  constructor(root, { isTouch }) {
    this.#device = isTouch ? 'touch' : 'desktop';
    this.#panel = this.#element(root, 'screen-panel');
    this.#banner = this.#element(root, 'wave-banner');
    this.#hint = this.#element(root, 'hint');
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

  /** @param {{wave:number, defeated:number, summary:string[]}} stats summary: the run's bests and powers (RunStats) */
  showGameOver({ wave, defeated, summary }, { isNewBest, best }, onPlayAgain) {
    this.#showPanel(`
      <h1>You fell</h1>
      <p class="prompt">${describe({ wave, defeated })}</p>
      ${summary.map((line) => `<p class="note">${line}</p>`).join('')}
      <p class="note">${isNewBest ? 'Your best ever!' : `Best: ${describe(best)}`}</p>
      <button type="button" class="play-again">Play again</button>`);
    const button = this.#panel.querySelector('.play-again');
    button.addEventListener('click', onPlayAgain, { once: true });
    button.focus({ preventScroll: true });
  }

  /** @param {boolean} boss a boss wave names its boss */
  showWaveBanner(wave, boss = false) {
    this.#banner.textContent = boss ? `Wave ${wave} · The Orc Warlord` : `Wave ${wave}`;
    this.#banner.hidden = false;
    clearTimeout(this.#bannerTimer);
    this.#bannerTimer = setTimeout(() => { this.#banner.hidden = true; }, BANNER_SECONDS * 1000);
  }

  /** @param {'drawCut'} id */
  showHint(id) {
    this.#hint.textContent = COPY.hints[id][this.#device];
    this.#hint.hidden = false;
    clearTimeout(this.#hintTimer);
    this.#hintTimer = setTimeout(() => { this.#hint.hidden = true; }, HINT_SECONDS * 1000);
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
