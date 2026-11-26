/**
 * Hides the phone browser's address bar by going fullscreen, and holds the screen in landscape.
 * Browsers only allow fullscreen from a tap, so main.js calls enter() on every touch;
 * if the player leaves fullscreen (the back gesture), the next tap brings it back.
 */
export class PhoneFullscreen {
  #document;
  #orientation;

  constructor(document, orientation) {
    this.#document = document;
    this.#orientation = orientation;
  }

  enter() {
    const page = this.#document.documentElement;
    if (this.#document.fullscreenElement || !page.requestFullscreen) return;
    page.requestFullscreen({ navigationUI: 'hide' })
      .then(() => this.#orientation?.lock?.('landscape'))
      // Some browsers refuse fullscreen or the orientation lock (iPhone Safari has neither); the game still plays.
      .catch((error) => console.warn('Fullscreen not available:', error.message));
  }
}
