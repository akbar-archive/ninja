/**
 * Where the grass has been walked flat: a grid over the meadows, each cell 0 (standing) to 1 (flattened). Bodies
 * press it down as they pass and it rises back on its own over `recoverSeconds`, so a run leaves trails that fade.
 * `cells` holds the same values as bytes (255 = flat), row by row from minZ, for the grass shader's texture.
 */
export class TrampleMap {
  #area;
  #cellSize;
  #recoverPerSecond;
  #amount;
  #pressed = false;
  cells;
  columns;
  rows;

  /** @param {{area: {minX:number, maxX:number, minZ:number, maxZ:number}, cellSize: number, recoverSeconds: number}} spec */
  constructor({ area, cellSize, recoverSeconds }) {
    this.#area = area;
    this.#cellSize = cellSize;
    this.#recoverPerSecond = 1 / recoverSeconds;
    this.columns = Math.ceil((area.maxX - area.minX) / cellSize);
    this.rows = Math.ceil((area.maxZ - area.minZ) / cellSize);
    this.#amount = new Float32Array(this.columns * this.rows);
    this.cells = new Uint8Array(this.columns * this.rows);
  }

  /** A body standing at x, z flattens the cells within `radius`, fully at its middle, softening to its edge. */
  press(x, z, radius) {
    const fromColumn = this.#column(x - radius);
    const toColumn = this.#column(x + radius);
    const fromRow = this.#row(z - radius);
    const toRow = this.#row(z + radius);
    for (let row = fromRow; row <= toRow; row++) {
      for (let column = fromColumn; column <= toColumn; column++) {
        const gap = Math.hypot(this.#centerX(column) - x, this.#centerZ(row) - z);
        const depth = 1 - smoothstep(radius * 0.6, radius, gap);
        if (depth <= 0) continue;
        const i = row * this.columns + column;
        if (depth > this.#amount[i]) {
          this.#amount[i] = depth;
          this.cells[i] = Math.round(depth * 255);
        }
        this.#pressed = true;
      }
    }
  }

  /** The grass rises back a little. @returns {boolean} whether any cell changed (the texture needs sending) */
  update(dt) {
    let changed = this.#pressed;
    this.#pressed = false;
    const recover = dt * this.#recoverPerSecond;
    const amount = this.#amount;
    for (let i = 0; i < amount.length; i++) {
      if (amount[i] === 0) continue;
      changed = true;
      amount[i] = Math.max(0, amount[i] - recover);
      this.cells[i] = Math.round(amount[i] * 255);
    }
    return changed;
  }

  /** 0..1 how flat the grass is at a point (the cell holding it). */
  at(x, z) {
    return this.#amount[this.#row(z) * this.columns + this.#column(x)];
  }

  #column(x) { return clampIndex(Math.floor((x - this.#area.minX) / this.#cellSize), this.columns); }
  #row(z) { return clampIndex(Math.floor((z - this.#area.minZ) / this.#cellSize), this.rows); }
  #centerX(column) { return this.#area.minX + (column + 0.5) * this.#cellSize; }
  #centerZ(row) { return this.#area.minZ + (row + 0.5) * this.#cellSize; }
}

const clampIndex = (index, count) => Math.min(count - 1, Math.max(0, index));

function smoothstep(from, to, value) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
