// Same prefix as BestScore's key (from the game's first name), so all saved data sits together.
const STORAGE_KEY = 'ascii-samurai.hints-seen';
// The special moves are hidden behind a hold and a combo, so each is explained once, early in a run.
const SCHEDULE = Object.freeze([
  Object.freeze({ wave: 2, id: 'drawCut' }),
  Object.freeze({ wave: 3, id: 'whirl' }),
]);

/** First-time tips: which one (if any) to show at the start of a wave. Remembered between visits. */
export class Hints {
  #storage;
  #seen;

  /** @param {{getItem(key:string):string|null, setItem(key:string, value:string):void}} storage */
  constructor(storage) {
    this.#storage = storage;
    this.#seen = new Set(readSeen(storage));
  }

  /** @returns {string|null} the id of the tip to show now */
  forWave(wave) {
    const hint = SCHEDULE.find((entry) => entry.wave === wave && !this.#seen.has(entry.id));
    if (!hint) return null;
    this.#seen.add(hint.id);
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify([...this.#seen]));
    } catch (error) {
      console.warn('Could not save which hints were seen (storage unavailable).', error);
    }
    return hint.id;
  }
}

function readSeen(storage) {
  try {
    const seen = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(seen) ? seen : [];
  } catch {
    return [];
  }
}
