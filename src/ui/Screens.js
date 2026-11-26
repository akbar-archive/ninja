const BANNER_SECONDS = 1.4;
// Holding a < > button keeps stepping: the first repeat after HOLD_DELAY_MS, then one every HOLD_REPEAT_MS.
const HOLD_DELAY_MS = 350;
const HOLD_REPEAT_MS = 80;
const HINT_SECONDS = 6;

// Kept deliberately plain: a child or a grandparent should get it at a glance.
const COPY = Object.freeze({
  title: 'ASCII Ninja',
  // How to play, one plain line each.
  controls: {
    touch: [
      'Left thumb: move. Push all the way to run.',
      'Sword button: strike. Hold it, then let go: a draw-cut.',
      'Arrow button: dash through danger.',
    ],
    desktop: [
      'WASD: move. Hold Shift to run.',
      'Click or Space: slash. Hold, then let go: a draw-cut.',
      'Shift or right click: dash through danger.',
      'Esc: pause. M: sound on or off.',
    ],
  },
  // Shown once, the first time a run reaches the wave that introduces it (game/Hints.js).
  hints: {
    drawCut: {
      touch: 'Hold the sword button, then let go: a draw-cut through a whole line.',
      desktop: 'Hold the click, then let go: a draw-cut through a whole line.',
    },
  },
  headings: {
    pause: 'Paused', over: 'You fell', settings: 'Settings', guide: 'Guide', howTo: 'How to play', enemies: 'Enemies',
  },
  // The Enemies page: each foe's row shows its map letter (in its mini map colour) and name; the selected one stands
  // in the village (game/Showcase.js) with this line under the list.
  enemies: {
    goblin: { mark: 'g', look: 'mm-goblin', name: 'Goblin', line: 'Small and quick. One cut fells it.' },
    troll: { mark: 'T', look: 'mm-troll', name: 'Troll', line: 'Huge and slow, three cuts. When it glows red, step away from its smash.' },
    archer: { mark: 'a', look: 'mm-archer', name: 'Archer', line: 'Keeps away and shoots glowing arrows. Slash them or dash through.' },
    boss: { mark: 'O', look: 'mm-boss', name: 'Orc Warlord', line: 'Every 5th wave. Swipes, smashes the ground, charges and calls goblins. Draw-cuts bite deep.' },
  },
  rows: {
    play: 'Play', settings: 'Settings', resume: 'Resume', quit: 'Quit to title', playAgain: 'Play again',
    title: 'Back to title', guide: 'Guide', howTo: 'How to play', enemies: 'Enemies', back: 'Back', volume: 'Volume',
    quality: 'Quality',
  },
  // The key line under each page; phones tap the rows instead, so they get none.
  keys: {
    title: '↑↓ choose   Enter select',
    pause: '↑↓ choose   Enter select   Esc resume',
    over: '↑↓ choose   Enter select',
    settings: '↑↓ choose   ←→ change   Esc back',
    guide: '↑↓ choose   Enter select   Esc back',
    howTo: 'Esc back',
    enemies: '↑↓ look   Esc back',
  },
  rotate: 'Turn your phone sideways',
  // Required by the models' CC BY 4.0 licences (assets/katana/LICENSE.txt, assets/trees/LICENSE.txt).
  credit: 'Models (CC BY 4.0): katana by AtaTan; cherry trees by Jagobo',
});
const SETTING_ROWS = new Set(['volume', 'quality']);
// How a page arrives: a fresh one sweeps in from the left; a deeper page slides in from the right, going back from the left.
const MOTION_CLASSES = Object.freeze({ open: 'menu-open', forward: 'menu-forward', back: 'menu-back' });

/**
 * Full-screen moments: the menu pages (game/Menus.js decides which and what is selected; this draws them and reports
 * clicks and taps), the wave banner and hints, plus the rotate hint.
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

  /**
   * @param {{page: 'title'|'pause'|'over'|'settings'|'howTo', info: object|null, rows: string[],
   *          motion: 'open'|'forward'|'back'}} menu info: title {best}; over {stats, isNewBest, best}
   * @param {{onChoose(row: string), onStep(row: string, delta: number), onSelect(row: string)}} handlers
   *   onSelect: the mouse moved onto a row, or a finger pressed a settings row
   */
  showMenu({ page, info, rows, motion }, { onChoose, onStep, onSelect }) {
    const rowsHtml = rows.map((row) => (SETTING_ROWS.has(row) ? settingRow(row) : actionRow(row))).join('');
    this.#panel.innerHTML = `${this.#pageTop(page, info)}
      <div class="menu-rows">${rowsHtml}</div>
      ${this.#pageBottom(page, info)}`;
    for (const button of this.#panel.querySelectorAll('[data-choose]')) {
      button.addEventListener('click', () => {
        // Off the button again, so Space or Enter afterwards goes to the menu, not to this button.
        button.blur();
        onChoose(button.dataset.choose);
      });
    }
    for (const row of this.#panel.querySelectorAll('.menu-row')) {
      // The highlight follows the mouse, so only one row ever looks selected.
      row.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') onSelect(row.dataset.row);
      });
      if (!row.dataset.choose) row.addEventListener('pointerdown', () => onSelect(row.dataset.row));
    }
    for (const button of this.#panel.querySelectorAll('.menu-step')) {
      const row = button.closest('.menu-row').dataset.row;
      repeatWhileHeld(button, () => onStep(row, Number(button.dataset.step)));
    }
    this.#play(MOTION_CLASSES[motion]);
  }

  /** @param {{rows:string[], selected:string, volume:number, volumeSteps:number, quality:string}} state */
  renderMenu({ selected, volume, volumeSteps, quality }) {
    for (const row of this.#panel.querySelectorAll('.menu-row')) {
      row.classList.toggle('selected', row.dataset.row === selected);
    }
    const volumeValue = this.#panel.querySelector('[data-row="volume"] .menu-value');
    // An ASCII bar, like the boss's: one # per step of volume.
    if (volumeValue) volumeValue.textContent = `[${'#'.repeat(volume)}${'-'.repeat(volumeSteps - volume)}]`;
    const qualityValue = this.#panel.querySelector('[data-row="quality"] .menu-value');
    if (qualityValue) qualityValue.textContent = quality;
    const enemyDetail = this.#panel.querySelector('.enemy-detail');
    if (enemyDetail) enemyDetail.textContent = COPY.enemies[selected]?.line ?? '';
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

  #pageTop(page, info) {
    if (page === 'title') return `<h1>${COPY.title}</h1>`;
    if (page !== 'over') return `<h1>${COPY.headings[page]}</h1>`;
    const { stats, isNewBest, best } = info;
    return `<h1>${COPY.headings.over}</h1>
      <p class="prompt">${describe(stats)}</p>
      ${stats.summary.map((line) => `<p class="note">${line}</p>`).join('')}
      <p class="note">${isNewBest ? 'Your best ever!' : `Best: ${describe(best)}`}</p>`;
  }

  #pageBottom(page, info) {
    const keys = this.#device === 'desktop' ? `<p class="menu-keys">${COPY.keys[page]}</p>` : '';
    if (page === 'howTo') return `${COPY.controls[this.#device].map((line) => `<p class="note">${line}</p>`).join('')}${keys}`;
    if (page === 'enemies') return `<p class="note enemy-detail"></p>${keys}`;
    if (page !== 'title') return keys;
    const best = info?.best ? `<p class="note">Best: ${describe(info.best)}</p>` : '';
    return `${best}${keys}<p class="credit">${COPY.credit}</p>`;
  }

  /** Restarts the panel's arrival animation (un-hiding it plays the first one). */
  #play(motionClass) {
    const panel = this.#panel;
    panel.classList.remove(...Object.values(MOTION_CLASSES));
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add(motionClass);
  }

  #element(root, className) {
    const element = document.createElement('div');
    element.className = className;
    element.hidden = true;
    root.append(element);
    return element;
  }
}

/** Steps once on press, then keeps stepping while the button is held (a mouse button or a finger). */
function repeatWhileHeld(button, step) {
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    timer = null;
  };
  const repeat = (delay) => {
    step();
    timer = setTimeout(() => repeat(HOLD_REPEAT_MS), delay);
  };
  button.addEventListener('pointerdown', (event) => {
    // No focus (Space and Enter stay the menu's) and no emulated mouse click after a touch.
    event.preventDefault();
    stop();
    repeat(HOLD_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, stop);
}

/** A row that does something when chosen: one big button. */
const actionRow = (row) => {
  const enemy = COPY.enemies[row];
  const label = enemy ? `<span class="enemy-mark ${enemy.look}">${enemy.mark}</span>${enemy.name}` : COPY.rows[row];
  return `
  <button type="button" class="menu-row" data-row="${row}" data-choose="${row}">
    <span class="menu-label">${label}</span>
  </button>`;
};

/** A settings row: its name, then < value > buttons. */
const settingRow = (row) => `
  <div class="menu-row" data-row="${row}">
    <span class="menu-label">${COPY.rows[row]}</span>
    <button type="button" class="menu-step" data-step="-1" aria-label="Less">&lt;</button>
    <span class="menu-value"></span>
    <button type="button" class="menu-step" data-step="1" aria-label="More">&gt;</button>
  </div>`;

const wavesSurvived = (wave) => Math.max(0, wave - 1);
const describe = ({ wave, defeated }) => `${wavesSurvived(wave)} waves, ${defeated} enemies`;
