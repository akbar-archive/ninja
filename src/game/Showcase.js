// How far to the right of the ninja (on screen) every enemy stands: one spot, centred under each, so switching
// between big and small ones grows or shrinks the figure in place (one distance per kind shifted it sideways).
// Far enough for the Orc Warlord to clear him.
const SPOT_OFFSET = 4;
// Its attack, shown over and over: a rest, a wind-up (the red glow rising), the strike.
const CYCLE = Object.freeze({ rest: 2.2, windup: 0.9, strike: 0.35 });
const CYCLE_SECONDS = CYCLE.rest + CYCLE.windup + CYCLE.strike;
// It turns gently to show its sides, but mostly faces the viewer.
const TURN = Object.freeze({ amplitude: 0.9, rate: 0.5 });
const POSES = Object.freeze({
  boss: Object.freeze({ windup: 'swipeWindup', strike: 'swipe' }),
  other: Object.freeze({ windup: 'windup', strike: 'strike' }),
});

/**
 * The Enemies page's showcase: the selected enemy stands beside the ninja in the village, the real model in the
 * real ASCII, turning slowly and showing its attack. One model per kind, made the first time it is shown.
 */
export class Showcase {
  #createModel;
  #basis;
  #scene;
  #models = new Map();
  #shown = null;
  #seconds = 0;

  /**
   * @param {{createModel(kind: string), basis(): {forward:{x,z}, right:{x,z}}, scene: {add(object)}}} deps
   *   basis: the camera's ground axes; scene: where each model is put when first made
   */
  constructor({ createModel, basis, scene }) {
    this.#createModel = createModel;
    this.#basis = basis;
    this.#scene = scene;
  }

  /** @param {string|null} kind the enemy to show, or null for none  @param {{x:number, z:number}} anchor the ninja */
  update(dt, kind, anchor) {
    if (kind !== this.#shown) this.#switchTo(kind);
    if (!kind) return;
    this.#seconds += dt;
    const model = this.#models.get(kind);
    const { forward, right } = this.#basis();
    model.root.position.set(anchor.x + right.x * SPOT_OFFSET, 0, anchor.z + right.z * SPOT_OFFSET);
    const towardViewer = Math.atan2(-forward.x, -forward.z);
    model.setFacing(towardViewer + Math.sin(this.#seconds * TURN.rate) * TURN.amplitude);
    const { action, progress, warning } = this.#phase(kind);
    model.setWarning(warning);
    model.animate(dt, 0, action, progress);
  }

  #switchTo(kind) {
    this.#models.get(this.#shown)?.setVisible(false);
    this.#shown = kind;
    this.#seconds = 0;
    if (!kind) return;
    if (!this.#models.has(kind)) this.#models.set(kind, this.#made(kind));
    this.#models.get(kind).setVisible(true);
  }

  #made(kind) {
    const model = this.#createModel(kind);
    this.#scene.add(model.root);
    return model;
  }

  #phase(kind) {
    const poses = POSES[kind] ?? POSES.other;
    const t = this.#seconds % CYCLE_SECONDS;
    if (t < CYCLE.rest) return { action: 'none', progress: 0, warning: 0 };
    const windup = (t - CYCLE.rest) / CYCLE.windup;
    if (windup < 1) return { action: poses.windup, progress: windup, warning: windup };
    return { action: poses.strike, progress: (t - CYCLE.rest - CYCLE.windup) / CYCLE.strike, warning: 1 };
  }
}
