import { VOLUME_STEPS } from './Settings.js';

/**
 * Every menu page and its rows, top to bottom. A row is an action Game answers (play, resume, quit, playAgain,
 * title), a page to open (settings, guide, howTo, enemies), `back`, or a setting changed with left/right (volume, quality).
 * `onBack` is what Esc does on a page that has nothing to go back to (pause: resume).
 */
const PAGES = Object.freeze({
  title: Object.freeze({ rows: Object.freeze(['play', 'guide', 'settings']) }),
  pause: Object.freeze({ rows: Object.freeze(['resume', 'guide', 'settings', 'quit']), onBack: 'resume' }),
  over: Object.freeze({ rows: Object.freeze(['playAgain', 'title']) }),
  settings: Object.freeze({ rows: Object.freeze(['volume', 'quality', 'back']) }),
  guide: Object.freeze({ rows: Object.freeze(['howTo', 'enemies', 'back']) }),
  howTo: Object.freeze({ rows: Object.freeze(['back']) }),
  enemies: Object.freeze({ rows: Object.freeze(['goblin', 'troll', 'archer', 'boss', 'back']) }),
});
// Rows on the Enemies page: selecting one shows that enemy (Game's Showcase); choosing it does nothing more.
const ENEMY_ROWS = new Set(['goblin', 'troll', 'archer', 'boss']);
const SUBPAGES = new Set(['settings', 'guide', 'howTo', 'enemies']);

/**
 * The menus, PlayStation style: a stack of pages (title, pause or game over at the root; Settings and How to play
 * slide in over them). Up/down picks a row, left/right changes a setting, Space/Enter chooses, Esc goes back a page.
 * Clicks and taps choose rows and step settings through the view. Settings are saved as they change and reported
 * through `onSettingChanged(row)`; actions are returned from update() for Game to carry out.
 */
export class Menus {
  #settings;
  #input;
  #view;
  #sound;
  #onSettingChanged;
  // {page, selected, info} from the root page to the one shown.
  #stack = [];
  #action = null;

  /**
   * @param {{settings: import('./Settings.js').Settings,
   *          input: {consumeMenuRow(): number, consumeMenuValue(): number, consumeCardConfirm(): boolean,
   *                  consumePause(): boolean},
   *          view: {showMenu(page: {page: string, info: object|null, rows: string[], motion: 'open'|'forward'|'back'},
   *                          handlers: {onChoose(row: string), onStep(row: string, delta: number)}), renderMenu(state)},
   *          sound: {move(), select()},
   *          onSettingChanged: (row: 'volume'|'quality') => void}} deps
   */
  constructor({ settings, input, view, sound, onSettingChanged }) {
    this.#settings = settings;
    this.#input = input;
    this.#view = view;
    this.#sound = sound;
    this.#onSettingChanged = onSettingChanged;
  }

  /** Shows a root page afresh. @param {object} info what the page shows beside its rows (best score, results) */
  open(page, info = null) {
    this.#stack = [{ page, selected: 0, info }];
    this.#action = null;
    this.#show('open');
  }

  /** @returns {string|null} the action chosen since the last call, if any */
  update() {
    const input = this.#input;
    const rows = input.consumeMenuRow();
    if (rows !== 0) this.#moveSelection(rows);
    const values = input.consumeMenuValue();
    if (values !== 0) this.#step(this.#selectedRow, values);
    if (input.consumeCardConfirm()) this.#choose(this.#selectedRow);
    if (input.consumePause()) this.#back();

    const action = this.#action;
    this.#action = null;
    return action;
  }

  /** @returns {string|null} the enemy kind selected on the Enemies page, to stand in the village beside the menu */
  get showcase() {
    const row = this.#stack.length > 0 && this.#top.page === 'enemies' ? this.#selectedRow : null;
    return ENEMY_ROWS.has(row) ? row : null;
  }

  get #top() { return this.#stack.at(-1); }
  get #selectedRow() { return PAGES[this.#top.page].rows[this.#top.selected]; }

  #moveSelection(delta) {
    const count = PAGES[this.#top.page].rows.length;
    this.#top.selected = (((this.#top.selected + delta) % count) + count) % count;
    this.#sound.move();
    this.#render();
  }

  #select(row) {
    const top = this.#top;
    const index = PAGES[top.page].rows.indexOf(row);
    if (index === top.selected) return;
    top.selected = index;
    this.#sound.move();
    this.#render();
  }

  #choose(row) {
    const top = this.#top;
    const index = PAGES[top.page].rows.indexOf(row);
    // A click may land on another row than the selected one: the highlight moves there, as the keys go on from it.
    if (index !== top.selected) {
      top.selected = index;
      this.#render();
    }
    // Enter on Quality steps it, so the keyboard alone can change it; Enter on Volume does nothing.
    if (row === 'quality') return this.#step(row, 1);
    if (row === 'volume' || ENEMY_ROWS.has(row)) return;
    this.#sound.select();
    if (row === 'back') return this.#back();
    if (SUBPAGES.has(row)) {
      this.#stack.push({ page: row, selected: 0, info: null });
      return this.#show('forward');
    }
    this.#action = row;
  }

  #back() {
    if (this.#stack.length > 1) {
      this.#stack.pop();
      return this.#show('back');
    }
    this.#action = PAGES[this.#top.page].onBack ?? null;
  }

  #step(row, delta) {
    if (row === 'volume') this.#settings.stepVolume(delta);
    else if (row === 'quality') this.#settings.stepQuality(delta);
    else return;
    this.#render();
    this.#onSettingChanged(row);
    // After the change, so the volume's chime sounds at its new level.
    if (row === 'volume') this.#sound.volume();
    else this.#sound.move();
  }

  #show(motion) {
    const { page, info } = this.#top;
    this.#view.showMenu({ page, info, rows: PAGES[page].rows, motion }, {
      onChoose: (row) => this.#choose(row),
      onStep: (row, delta) => this.#step(row, delta),
      onSelect: (row) => this.#select(row),
    });
    this.#render();
  }

  #render() {
    const { page, selected, info } = this.#top;
    const rows = PAGES[page].rows;
    this.#view.renderMenu({
      page,
      rows,
      selected: rows[selected],
      info,
      volume: this.#settings.volume,
      volumeSteps: VOLUME_STEPS,
      quality: this.#settings.quality.name,
    });
  }
}
