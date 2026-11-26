const STORAGE_KEY = 'ascii-ninja.settings';
export const VOLUME_STEPS = 10;
// Auto lets AutoQuality step down while the game lags; the others hold one level of render/quality.js QUALITY_LEVELS
// (Medium skips level 1, which only drops the shadows, so each choice looks different).
const QUALITY_CHOICES = Object.freeze([
  Object.freeze({ name: 'Auto', level: null }),
  Object.freeze({ name: 'High', level: 0 }),
  Object.freeze({ name: 'Medium', level: 2 }),
  Object.freeze({ name: 'Low', level: 3 }),
]);
const DEFAULTS = Object.freeze({ volume: VOLUME_STEPS, quality: 0 });

/** The player's volume and quality, kept in the given Storage between visits (like BestScore). */
export class Settings {
  #storage;
  #volume;
  #quality;

  /** @param {{getItem(key:string):string|null, setItem(key:string, value:string):void}} storage */
  constructor(storage) {
    this.#storage = storage;
    const { volume, quality } = readSettings(storage);
    this.#volume = volume;
    this.#quality = quality;
  }

  /** @returns {number} 0 (silent) to VOLUME_STEPS (full) */
  get volume() { return this.#volume; }
  get volumeShare() { return this.#volume / VOLUME_STEPS; }
  /** @returns {{name:string, level:number|null}} level null: automatic */
  get quality() { return QUALITY_CHOICES[this.#quality]; }

  stepVolume(delta) {
    this.#volume = Math.min(VOLUME_STEPS, Math.max(0, this.#volume + delta));
    this.#save();
  }

  /** Goes round the choices: after Low comes Auto again. */
  stepQuality(delta) {
    const count = QUALITY_CHOICES.length;
    this.#quality = (((this.#quality + delta) % count) + count) % count;
    this.#save();
  }

  #save() {
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify({ volume: this.#volume, quality: this.quality.name }));
    } catch (error) {
      console.warn('Could not save the settings (storage unavailable).', error);
    }
  }
}

function readSettings(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY));
    const volume = Number.isInteger(parsed?.volume) && parsed.volume >= 0 && parsed.volume <= VOLUME_STEPS
      ? parsed.volume : DEFAULTS.volume;
    const quality = QUALITY_CHOICES.findIndex((choice) => choice.name === parsed?.quality);
    return { volume, quality: quality === -1 ? DEFAULTS.quality : quality };
  } catch {
    // Corrupt or unreadable data is the same as nothing saved yet.
    return DEFAULTS;
  }
}
