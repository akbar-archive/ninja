// The map redraws a few times a second: enough to follow the fight, cheap on phones.
const REDRAW_SECONDS = 0.1;
const MARKER = Object.freeze({
  goblin: { glyph: 'g', className: 'mm-goblin' },
  troll: { glyph: 'T', className: 'mm-troll' },
  archer: { glyph: 'a', className: 'mm-archer' },
  boss: { glyph: 'O', className: 'mm-boss' },
});
// Each kind of ground has its own colour, so the stream, bridges and buildings read at a glance.
const TERRAIN_CLASS = Object.freeze({
  '#': 'mm-building', '~': 'mm-water', '=': 'mm-bridge', ':': 'mm-plaza', i: 'mm-bamboo', '*': 'mm-tree',
  o: 'mm-well', n: 'mm-torii',
});
// Arrows for the ninja, by which way he faces on the north-up map (escaped: the map is set as HTML).
const ARROW = Object.freeze({ up: '^', down: 'v', left: '&lt;', right: '&gt;' });

/**
 * A small north-up map of the village in letters (top right): you are the white arrow,
 * goblins are red g's, trolls orange T's, skeleton archers cyan a's and the orc boss a crimson O.
 */
export class MiniMap {
  #root;
  #base;
  #cellOf;
  #sinceRedraw = REDRAW_SECONDS;
  #rows;

  /**
   * @param {HTMLElement} root a <pre> to draw into
   * @param {{terrain: string[], cellOf: (x: number, z: number) => ({col: number, row: number} | null)}} map
   */
  constructor(root, { terrain, cellOf }) {
    this.#root = root;
    this.#cellOf = cellOf;
    // Coloured once; each redraw copies these cells and drops the moving markers on top.
    this.#base = terrain.map((row) => [...row].map(colourOf));
    this.#rows = this.#base.map((row) => [...row]);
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

    this.#base.forEach((row, r) => {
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

function colourOf(glyph) {
  const className = TERRAIN_CLASS[glyph];
  return className ? `<span class="${className}">${glyph}</span>` : glyph;
}

/** Facing 0 is +z, which is down on a north-up map. */
function arrowFor(facing) {
  const x = Math.sin(facing);
  const z = Math.cos(facing);
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? ARROW.right : ARROW.left;
  return z > 0 ? ARROW.down : ARROW.up;
}
