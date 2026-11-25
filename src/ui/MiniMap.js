// The map redraws a few times a second: enough to follow the fight, cheap on phones.
const REDRAW_SECONDS = 0.1;
const MARKER = Object.freeze({
  soldier: { glyph: 'x', className: 'mm-soldier' },
  dog: { glyph: 'd', className: 'mm-dog' },
});
// Arrows for the samurai, by which way he faces on the north-up map (escaped: the map is set as HTML).
const ARROW = Object.freeze({ up: '^', down: 'v', left: '&lt;', right: '&gt;' });

/**
 * A small north-up map of the village in letters (top right): you are the white arrow,
 * soldiers are red x's and dogs orange d's.
 */
export class MiniMap {
  #root;
  #terrain;
  #cellOf;
  #sinceRedraw = REDRAW_SECONDS;
  #rows;

  /**
   * @param {HTMLElement} root a <pre> to draw into
   * @param {{terrain: string[], cellOf: (x: number, z: number) => ({col: number, row: number} | null)}} map
   */
  constructor(root, { terrain, cellOf }) {
    this.#root = root;
    this.#terrain = terrain;
    this.#cellOf = cellOf;
    this.#rows = terrain.map((row) => row.split(''));
    root.setAttribute('aria-hidden', 'true');
    root.hidden = true;
  }

  show(visible) {
    this.#root.hidden = !visible;
  }

  /** @param {{position, facing: number}} player  @param {Iterable<{isAlive: boolean, kind: string, position}>} enemies */
  update(dt, player, enemies) {
    this.#sinceRedraw += dt;
    if (this.#sinceRedraw < REDRAW_SECONDS) return;
    this.#sinceRedraw = 0;

    this.#terrain.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) this.#rows[r][c] = row[c];
    });
    for (const enemy of enemies) {
      if (!enemy.isAlive) continue;
      const marker = MARKER[enemy.kind];
      this.#place(enemy.position, marker.className, marker.glyph);
    }
    this.#place(player.position, 'mm-player', arrowFor(player.facing));
    this.#root.innerHTML = this.#rows.map((row) => row.join('')).join('\n');
  }

  #place({ x, z }, className, glyph) {
    const cell = this.#cellOf(x, z);
    if (cell) this.#rows[cell.row][cell.col] = `<span class="${className}">${glyph}</span>`;
  }
}

/** Facing 0 is +z, which is down on a north-up map. */
function arrowFor(facing) {
  const x = Math.sin(facing);
  const z = Math.cos(facing);
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? ARROW.right : ARROW.left;
  return z > 0 ? ARROW.down : ARROW.up;
}
