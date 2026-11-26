const State = Object.freeze({ WALK: 'walk', WINDUP: 'windup', ATTACK: 'attack', RECOVER: 'recover' });
const NEXT_STATE = Object.freeze({ windup: State.ATTACK, attack: State.RECOVER, recover: State.WALK });
const PHASE_SECONDS = Object.freeze({ windup: 'windupSeconds', attack: 'activeSeconds', recover: 'recoverSeconds' });
// Wind-ups and recoveries speed up with the tempo and the enrage; an attack's own length is fixed (the charge's rush
// covers its distance at its speed).
const TEMPO_PHASES = new Set([State.WINDUP, State.RECOVER]);

/**
 * When the boss walks and which attack it makes: from the ones whose range holds the ninja and whose cooldown is
 * over, a seeded roll picks one, never the one it just made while another is ready; then wind-up (telegraphed), the attack, a recovery, and a rest (it walks, attacking
 * nothing) that gives him room to breathe. Every cooldown starts full, so it arrives walking.
 */
export class BossBrain {
  #attacks;
  #enragedTempo;
  #restSeconds;
  #restLeft = 0;
  #random;
  #names;
  #cooldowns = {};
  #ready = [];
  #tempo = 1;
  #enraged = false;
  #state = State.WALK;
  #attack = null;
  #lastAttack = null;
  #elapsed = 0;
  #attackId = 0;

  /**
   * @param {{attacks: {[name:string]: {minRange, maxRange, windupSeconds, activeSeconds, recoverSeconds,
   *          cooldownSeconds}}, enragedTempo:number, restSeconds:number}} tuning
   * @param {() => number} random 0..1
   */
  constructor({ attacks, enragedTempo, restSeconds }, random) {
    this.#attacks = attacks;
    this.#enragedTempo = enragedTempo;
    this.#restSeconds = restSeconds;
    this.#random = random;
    this.#names = Object.keys(attacks);
    this.#fillCooldowns();
  }

  get state() { return this.#state; }
  /** @returns {'swipe'|'smash'|'charge'|'summon'|null} the attack being made (null while walking) */
  get attack() { return this.#attack; }
  get attackId() { return this.#attackId; }
  get wantsToWalk() { return this.#state === State.WALK; }

  get progress() {
    if (this.#state === State.WALK) return 0;
    return Math.min(1, this.#elapsed / this.#phaseSeconds());
  }

  /** Harder waves: every wind-up and recovery is the base times `scale`. */
  setTempo(scale) {
    if (!(scale > 0)) throw new RangeError(`tempo scale must be positive, got ${scale}`);
    this.#tempo = scale;
  }

  setEnraged(enraged) {
    this.#enraged = enraged;
  }

  /** Ends the running attack now (a charge stopped by a wall); it recovers from here. */
  finishAttack() {
    if (this.#state === State.ATTACK) this.#enter(State.RECOVER);
  }

  update(dt, distance) {
    for (const name of this.#names) this.#cooldowns[name] = Math.max(0, this.#cooldowns[name] - dt);
    if (this.#state === State.WALK) {
      this.#restLeft = Math.max(0, this.#restLeft - dt);
      if (this.#restLeft === 0) this.#tryStartAttack(distance);
      return;
    }
    this.#elapsed += dt;
    if (this.#elapsed >= this.#phaseSeconds()) this.#enter(NEXT_STATE[this.#state]);
  }

  reset() {
    this.#enter(State.WALK);
    this.#restLeft = 0;
    this.#lastAttack = null;
    this.#enraged = false;
    this.#fillCooldowns();
  }

  #fillCooldowns() {
    for (const name of this.#names) this.#cooldowns[name] = this.#attacks[name].cooldownSeconds;
  }

  #tryStartAttack(distance) {
    this.#ready.length = 0;
    for (const name of this.#names) {
      const { minRange, maxRange } = this.#attacks[name];
      if (this.#cooldowns[name] === 0 && distance >= minRange && distance <= maxRange) this.#ready.push(name);
    }
    if (this.#ready.length === 0) return;
    // Variety: the last attack waits its turn while there is another to make.
    const last = this.#ready.indexOf(this.#lastAttack);
    if (last !== -1 && this.#ready.length > 1) this.#ready.splice(last, 1);
    const roll = Math.floor(this.#random() * this.#ready.length);
    this.#attack = this.#ready[Math.min(this.#ready.length - 1, roll)];
    this.#cooldowns[this.#attack] = this.#attacks[this.#attack].cooldownSeconds;
    this.#lastAttack = this.#attack;
    this.#enter(State.WINDUP);
  }

  #enter(state) {
    this.#state = state;
    this.#elapsed = 0;
    if (state === State.ATTACK) this.#attackId++;
    if (state !== State.WALK) return;
    this.#attack = null;
    this.#restLeft = this.#restSeconds * this.#paceScale();
  }

  #phaseSeconds() {
    const seconds = this.#attacks[this.#attack][PHASE_SECONDS[this.#state]];
    return TEMPO_PHASES.has(this.#state) ? seconds * this.#paceScale() : seconds;
  }

  #paceScale() {
    return this.#tempo * (this.#enraged ? this.#enragedTempo : 1);
  }
}
