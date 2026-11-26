const NO_LEVEL = 0;
const LEVEL_NUMERALS = Object.freeze(['I', 'II', 'III']);
// Phantom Dash cuts these big bodies only from level II.
const BIG_KINDS = new Set(['troll', 'boss']);

/** How a level reads on a card and on the death screen: I, II, III. */
export function levelNumeral(level) {
  return LEVEL_NUMERALS[level - 1];
}

/**
 * The powers of one run, picked from cards after each wave (catalog: tuning.js POWERS).
 * A power starts at base (level 0, no card) and each pick raises it one level. Every question the game asks about
 * powers is answered here, so adding a power that only changes numbers is a catalog entry plus one getter.
 */
export class Powers {
  #catalog;
  #levels = new Map();

  /** @param {Object<string, {name: string, levels: object[]}>} catalog each level holds its numbers and its card line */
  constructor(catalog) {
    this.#catalog = catalog;
  }

  /** 0 (base) to the power's last level. */
  level(id) {
    return this.#levels.get(id) ?? NO_LEVEL;
  }

  raise(id) {
    const power = this.#catalog[id];
    if (!power) throw new RangeError(`unknown power: ${id}`);
    const level = this.level(id);
    if (level >= power.levels.length) throw new RangeError(`${id} is already at its last level`);
    this.#levels.set(id, level + 1);
  }

  reset() {
    this.#levels.clear();
  }

  /** The powers taken so far, for the run summary. */
  get taken() {
    return [...this.#levels].map(([id, level]) => ({ name: this.#catalog[id].name, level }));
  }

  /**
   * Up to `count` distinct cards, each the next level of a power that can still level up.
   * @param {() => number} random a [0, 1) source (the run's seeded one)
   * @returns {{id: string, name: string, level: number, line: string}[]}
   */
  offer(random, count) {
    const raisable = Object.keys(this.#catalog).filter((id) => this.level(id) < this.#catalog[id].levels.length);
    const picked = Math.min(count, raisable.length);
    // A partial shuffle: only the first `picked` places are drawn.
    for (let i = 0; i < picked; i++) {
      const j = i + Math.floor(random() * (raisable.length - i));
      [raisable[i], raisable[j]] = [raisable[j], raisable[i]];
    }
    return raisable.slice(0, picked).map((id) => {
      const { name, levels } = this.#catalog[id];
      const level = this.level(id) + 1;
      return { id, name, level, line: levels[level - 1].line };
    });
  }

  /** The ninja's tuning with every power applied on top of `base` (tuning.js PLAYER). */
  playerTuning(base) {
    return {
      ...base,
      reach: this.#value('longReach', 'reach', base.reach),
      maxHealth: this.#value('ironWill', 'maxHealth', base.maxHealth),
      echoReachShare: this.#value('twinFang', 'echoReachShare', base.echoReachShare),
      dash: {
        ...base.dash,
        cooldownSeconds: this.#value('shadowStep', 'dashCooldownSeconds', base.dash.cooldownSeconds),
        charges: this.#value('shadowStep', 'dashCharges', base.dash.charges),
      },
      drawCut: {
        ...base.drawCut,
        cooldownSeconds: this.#value('swiftDraw', 'drawCutCooldownSeconds', base.drawCut.cooldownSeconds),
        chargeSeconds: this.#value('swiftDraw', 'drawCutChargeSeconds', base.drawCut.chargeSeconds),
        distance: this.#value('longCut', 'drawCutDistance', base.drawCut.distance),
      },
    };
  }

  /** Blood Edge: the chance (0..1) that a kill gives a heart back. */
  get healChance() { return this.#value('bloodEdge', 'healChance', 0); }

  /** Focus: how long a draw-cut's split slows time. */
  slowMotionSeconds(baseSeconds) {
    return this.#value('focus', 'slowMotionSeconds', baseSeconds);
  }

  /** Focus: whether this kill of a chain slows time (for comboSlowSeconds). */
  slowsOnCombo(count) {
    const every = this.#value('focus', 'comboSlowEvery', 0);
    return every > 0 && count % every === 0;
  }

  get comboSlowSeconds() { return this.#value('focus', 'comboSlowSeconds', 0); }

  /** Phantom Dash: whether dashing through an enemy of this kind cuts it. */
  dashCuts(kind) {
    if (this.level('phantomDash') === NO_LEVEL) return false;
    return !BIG_KINDS.has(kind) || this.#value('phantomDash', 'dashCutsTrolls', false);
  }

  /** Phantom Dash III: a dash kill gives the dash back. */
  get dashKillRefunds() { return this.#value('phantomDash', 'dashKillRefunds', false); }

  /** Ghost Trail: how far each ghost's ring cuts (0: no ghosts). */
  get ghostRadius() { return this.#value('ghostTrail', 'ghostRadius', 0); }

  /** Crimson Wave: how far past a draw-cut's end the wave runs (0: no wave). */
  get waveLength() { return this.#value('crimsonWave', 'waveLength', 0); }

  /** The current level's `key`, or `fallback` at base. */
  #value(id, key, fallback) {
    const level = this.level(id);
    return level === NO_LEVEL ? fallback : this.#catalog[id].levels[level - 1][key];
  }
}
