import { chaseProgress, loadingDismissal } from '../rules/loadingTiming.js';

// What the line under the ensō says as loading goes on (share of progress at which each line starts).
const STAGES = Object.freeze([
  Object.freeze({ from: 0, text: 'Sharpening the blade…' }),
  Object.freeze({ from: 0.35, text: 'Waking the village…' }),
  Object.freeze({ from: 0.75, text: 'Lighting the lanterns…' }),
]);
const FAILED = 'Something went wrong. Reload the page to try again.';
// How long the loader takes to dissolve: slower when it was seen (a farewell), quicker when it never showed
// (then it is only the black fading into the village).
const LEAVE_MS = Object.freeze({ shown: 900, unseen: 450 });
const FULL = 1;

/**
 * The first screen: an ASCII ensō that fills clockwise as the game downloads, then dissolves into the village.
 * Its markup and idle look live in index.html and styles.css, so it shows before any script has loaded.
 * The brush never jumps: each frame it moves toward the real progress (chaseProgress), and it finishes
 * the circle before leaving.
 */
export class LoadingScreen {
  #root;
  #status;
  #clock;
  #stage = 0;
  #target = 0;
  #shown = 0;
  #lastFrame = null;
  #onFull = null;
  #requestFrame;

  /**
   * @param {HTMLElement} root
   * @param {{now(): number}} clock milliseconds since the page began loading
   * @param {(step: (time: number) => void) => void} requestFrame the browser's requestAnimationFrame
   */
  constructor(root, clock, requestFrame) {
    this.#root = root;
    this.#status = root.querySelector('.loader-status');
    this.#clock = clock;
    this.#requestFrame = requestFrame;
    requestFrame((time) => this.#animate(time));
  }

  /** @param {number} share 0..1 of the loading done (it only ever grows) */
  progress(share) {
    this.#target = Math.max(this.#target, Math.min(FULL, Math.max(0, share)));
  }

  /** The game is on screen beneath: dissolve into it (never flashing, never blinking; see loadingTiming.js). */
  finish() {
    this.progress(FULL);
    // A fast load never showed the ensō: leave at once. Otherwise let the brush close the circle first.
    if (!loadingDismissal(this.#clock.now()).shown) {
      this.#leave(false);
      return;
    }
    this.#onFull = () => setTimeout(() => this.#leave(true), loadingDismissal(this.#clock.now()).waitMs);
  }

  fail() {
    this.#status.textContent = FAILED;
    this.#root.classList.add('failed');
  }

  #animate(time) {
    if (!this.#root.isConnected) return;
    const dt = this.#lastFrame === null ? 0 : (time - this.#lastFrame) / 1000;
    this.#lastFrame = time;
    this.#shown = chaseProgress(this.#shown, this.#target, dt);
    this.#root.style.setProperty('--progress', String(this.#shown));
    this.#showStage();
    if (this.#shown >= FULL && this.#onFull) {
      this.#onFull();
      this.#onFull = null;
    }
    this.#requestFrame((next) => this.#animate(next));
  }

  #showStage() {
    let stage = 0;
    while (stage + 1 < STAGES.length && this.#shown >= STAGES[stage + 1].from) stage++;
    if (stage === this.#stage) return;
    this.#stage = stage;
    this.#status.textContent = STAGES[stage].text;
  }

  #leave(wasShown) {
    this.#root.classList.add('leaving', wasShown ? 'was-shown' : 'unseen');
    // The title slides in as the loader dissolves, not hidden behind it.
    document.body.classList.add('loaded');
    setTimeout(() => this.#root.remove(), wasShown ? LEAVE_MS.shown : LEAVE_MS.unseen);
  }
}
