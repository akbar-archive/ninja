import { rollWave } from './difficulty.js';

const State = Object.freeze({ BREAK: 'break', ACTIVE: 'active' });

/**
 * Paces the waves: a calm break, then the wave's enemies arrive one by one
 * (never more than `maxAlive` at once), and the wave clears once all are spawned and defeated.
 * How many come, how fast and how far apart is the wave's difficulty.
 */
export class WaveDirector {
  #random;
  #events;
  #difficultyOf;
  #difficulty = null;
  #breakSeconds;
  #maxAlive;
  #state = State.BREAK;
  #timer;
  #wave = 0;
  #queue = [];

  /**
   * @param {{onWaveStart(wave:number), onWaveCleared(wave:number), onSpawn(kind:string, difficulty:object)}} events
   * @param {(wave:number, random:() => number) => ReturnType<typeof rollWave>} difficultyOf what each wave throws at him
   */
  constructor({ random, events, difficultyOf = rollWave, breakSeconds = 2, maxAlive = 12 }) {
    this.#random = random;
    this.#events = events;
    this.#difficultyOf = difficultyOf;
    this.#breakSeconds = breakSeconds;
    this.#maxAlive = maxAlive;
    this.#timer = breakSeconds;
  }

  get wave() { return this.#wave; }

  /** `aliveCount` is the number of enemies alive before this update's spawns. */
  update(dt, aliveCount) {
    this.#timer -= dt;
    if (this.#state === State.BREAK) {
      if (this.#timer <= 0) this.#startWave(aliveCount);
      return;
    }
    if (this.#queue.length === 0) {
      if (aliveCount === 0) this.#clearWave();
      return;
    }
    if (this.#timer <= 0) this.#trySpawn(aliveCount);
  }

  #startWave(aliveCount) {
    this.#wave++;
    this.#state = State.ACTIVE;
    this.#difficulty = this.#difficultyOf(this.#wave, this.#random);
    this.#queue = this.#shuffledQueue(this.#difficulty);
    this.#events.onWaveStart(this.#wave);
    this.#trySpawn(aliveCount);
  }

  #trySpawn(aliveCount) {
    // At the cap the timer stays expired, so the spawn retries as soon as there is room.
    if (aliveCount >= this.#maxAlive) return;
    this.#events.onSpawn(this.#queue.pop(), this.#difficulty);
    this.#timer = this.#difficulty.staggerSeconds;
  }

  #clearWave() {
    this.#state = State.BREAK;
    this.#timer = this.#breakSeconds;
    this.#events.onWaveCleared(this.#wave);
  }

  /** The escort shuffled, then the bosses on top: the queue pops from the end, so they come first. */
  #shuffledQueue({ goblins, trolls, archers = 0, bosses = 0 }) {
    const queue = [...Array(goblins).fill('goblin'), ...Array(trolls).fill('troll'), ...Array(archers).fill('archer')];
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(this.#random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    queue.push(...Array(bosses).fill('boss'));
    return queue;
  }
}
