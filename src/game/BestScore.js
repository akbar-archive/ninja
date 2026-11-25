// Named before the game became ASCII Ninja; kept so players keep their best run.
const STORAGE_KEY = 'ascii-samurai.best';

/** The best run so far (furthest wave, then most foes), kept in the given Storage between visits. */
export class BestScore {
  #storage;
  #best;

  /** @param {{getItem(key:string):string|null, setItem(key:string, value:string):void}} storage */
  constructor(storage) {
    this.#storage = storage;
    this.#best = readBest(storage);
  }

  /** @returns {{wave:number, defeated:number} | null} */
  get best() { return this.#best; }

  /** Records a finished run. Returns true when it is a new best. */
  submit({ wave, defeated }) {
    const best = this.#best;
    const isBetter = !best || wave > best.wave || (wave === best.wave && defeated > best.defeated);
    if (!isBetter) return false;
    this.#best = { wave, defeated };
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify(this.#best));
    } catch (error) {
      console.warn('Could not save the best score (storage unavailable).', error);
    }
    return true;
  }
}

function readBest(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY));
    return Number.isInteger(parsed?.wave) && Number.isInteger(parsed?.defeated) ? parsed : null;
  } catch {
    // Corrupt or unreadable data is the same as no record yet.
    return null;
  }
}
