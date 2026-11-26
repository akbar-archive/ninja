import { VOLUME_STEPS } from './Settings.js';

const ROWS = Object.freeze(['resume', 'volume', 'quality']);

/**
 * The pause menu: Resume, Volume and Quality. Up/down picks a row and left/right changes it (keys), or the
 * arrows and the Resume button are clicked or tapped. Each change is saved in Settings and reported through
 * `onChange(row)`, so Game can make it heard or seen at once.
 */
export class PauseMenu {
  #settings;
  #input;
  #view;
  #onChange;
  #selected = 0;
  #resumeAsked = false;

  /**
   * @param {{settings: import('./Settings.js').Settings,
   *          input: {consumeMenuRow(): number, consumeMenuValue(): number, consumeCardConfirm(): boolean},
   *          view: {showPause(handlers: {onResume(), onStep(row: string, delta: number)}), renderPause(state)},
   *          onChange: (row: 'volume'|'quality') => void}} deps
   */
  constructor({ settings, input, view, onChange }) {
    this.#settings = settings;
    this.#input = input;
    this.#view = view;
    this.#onChange = onChange;
  }

  open() {
    this.#selected = 0;
    this.#resumeAsked = false;
    this.#view.showPause({
      onResume: () => { this.#resumeAsked = true; },
      onStep: (row, delta) => this.#change(row, delta),
    });
    this.#render();
  }

  /** @returns {boolean} true when the player chose Resume */
  update() {
    const rows = this.#input.consumeMenuRow();
    if (rows !== 0) {
      this.#selected = (((this.#selected + rows) % ROWS.length) + ROWS.length) % ROWS.length;
      this.#render();
    }
    const values = this.#input.consumeMenuValue();
    if (values !== 0) this.#change(ROWS[this.#selected], values);
    if (this.#input.consumeCardConfirm() && ROWS[this.#selected] === 'resume') this.#resumeAsked = true;

    const resume = this.#resumeAsked;
    this.#resumeAsked = false;
    return resume;
  }

  #change(row, delta) {
    if (row === 'volume') this.#settings.stepVolume(delta);
    else if (row === 'quality') this.#settings.stepQuality(delta);
    else return;
    this.#render();
    this.#onChange(row);
  }

  #render() {
    this.#view.renderPause({
      selected: ROWS[this.#selected],
      volume: this.#settings.volume,
      volumeSteps: VOLUME_STEPS,
      quality: this.#settings.quality.name,
    });
  }
}
