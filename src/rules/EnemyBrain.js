const State = Object.freeze({ APPROACH: 'approach', WINDUP: 'windup', STRIKE: 'strike', RECOVER: 'recover' });
const NEXT_STATE = { windup: State.STRIKE, strike: State.RECOVER, recover: State.APPROACH };

/**
 * Attack rhythm shared by every enemy kind: approach, a readable wind-up,
 * a short strike, then a recovery window that gives the player a chance to counter.
 * Once the wind-up starts the attack is committed, so it is always telegraphed.
 */
export class EnemyBrain {
  #attackRange;
  #minRange;
  #baseDurations;
  #durations;
  #state = State.APPROACH;
  #elapsed = 0;
  #strikeId = 0;

  /** @param {{minRange?: number}} tuning minRange: closer than this it keeps moving (an archer backs off) */
  constructor({ attackRange, minRange = 0, windupSeconds, strikeSeconds, recoverSeconds }) {
    for (const seconds of [windupSeconds, strikeSeconds, recoverSeconds]) {
      if (!(seconds > 0)) throw new RangeError(`attack phase durations must be positive, got ${seconds}`);
    }
    this.#attackRange = attackRange;
    this.#minRange = minRange;
    this.#baseDurations = Object.freeze({ windup: windupSeconds, strike: strikeSeconds, recover: recoverSeconds });
    this.#durations = { ...this.#baseDurations };
  }

  /** Harder waves attack faster: every phase's duration is the base times `scale`. */
  setTempo(scale) {
    if (!(scale > 0)) throw new RangeError(`tempo scale must be positive, got ${scale}`);
    for (const phase of Object.keys(this.#baseDurations)) this.#durations[phase] = this.#baseDurations[phase] * scale;
  }

  get state() { return this.#state; }
  get wantsToMove() { return this.#state === State.APPROACH; }
  get isStriking() { return this.#state === State.STRIKE; }
  get strikeId() { return this.#strikeId; }

  get progress() {
    if (this.#state === State.APPROACH) return 0;
    return Math.min(1, this.#elapsed / this.#durations[this.#state]);
  }

  update(dt, distanceToTarget) {
    let remaining = dt;
    for (;;) {
      if (this.#state === State.APPROACH) {
        if (distanceToTarget > this.#attackRange || distanceToTarget < this.#minRange) return;
        this.#enter(State.WINDUP);
        continue;
      }
      const timeLeft = this.#durations[this.#state] - this.#elapsed;
      if (remaining < timeLeft) {
        this.#elapsed += remaining;
        return;
      }
      remaining -= timeLeft;
      this.#enter(NEXT_STATE[this.#state]);
      if (this.#state === State.APPROACH && remaining === 0) return;
    }
  }

  reset() {
    this.#state = State.APPROACH;
    this.#elapsed = 0;
  }

  #enter(state) {
    this.#state = state;
    this.#elapsed = 0;
    if (state === State.STRIKE) this.#strikeId++;
  }
}
