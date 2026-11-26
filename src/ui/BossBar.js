// The bar is this many letters wide: '#' health left, '=' just lost (a pale trail that catches up), '.' gone.
const CELLS = 30;
const GLYPH = Object.freeze({ health: '#', lost: '=', gone: '.' });
// The pale trail waits a moment after a hit, then drains this share of the bar per second.
const TRAIL = Object.freeze({ holdSeconds: 0.45, drainPerSecond: 0.6 });

/**
 * The boss's name and an ASCII health bar at the top of the screen, one row per living boss (two at most).
 * A hit drops the bar at once and leaves a pale trail that catches up, so every blow reads.
 */
export class BossBar {
  #root;
  #name;
  #rows = [];
  #shown = '';

  /** @param {HTMLElement} root starts hidden  @param {string} name what the boss is called on the bar */
  constructor(root, name) {
    this.#root = root;
    this.#name = name;
  }

  /** @param {Iterable<{kind: string, isAlive: boolean, healthShare: number}>} enemies every enemy; bosses are picked out */
  update(dt, enemies) {
    let count = 0;
    for (const enemy of enemies) {
      if (enemy.kind !== 'boss' || !enemy.isAlive) continue;
      this.#rows[count] ??= { trail: 1, holdFor: 0, share: 1 };
      this.#follow(this.#rows[count++], enemy.healthShare, dt);
    }
    this.#rows.length = count;
    this.#render();
  }

  hide() {
    this.#rows.length = 0;
    this.#render();
  }

  #follow(row, share, dt) {
    if (share < row.share) row.holdFor = TRAIL.holdSeconds;
    // A fresh boss (more health than the row knew): the trail starts full with it.
    if (share > row.share) row.trail = share;
    row.share = share;
    row.holdFor = Math.max(0, row.holdFor - dt);
    if (row.holdFor === 0) row.trail = Math.max(share, row.trail - TRAIL.drainPerSecond * dt);
  }

  /** Touches the DOM only when a letter changed; the health is red, the trail pale. */
  #render() {
    const text = this.#rows.map(({ share, trail }) => {
      const health = Math.ceil(share * CELLS);
      const lost = Math.max(0, Math.ceil(trail * CELLS) - health);
      return `<span class="boss-name">${this.#name}</span>\n[<span class="boss-health">${GLYPH.health.repeat(health)}</span>`
        + `<span class="boss-lost">${GLYPH.lost.repeat(lost)}</span>${GLYPH.gone.repeat(CELLS - health - lost)}]`;
    }).join('\n');
    if (text === this.#shown) return;
    this.#shown = text;
    // Fixed markup and the name from the code: nothing anyone typed goes in.
    this.#root.innerHTML = text;
    this.#root.hidden = text === '';
  }
}
