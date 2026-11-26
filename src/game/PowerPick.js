import { CARDS_OFFERED, PLAYER } from '../rules/tuning.js';

// After the choice the chosen card lingers (ui/PowerCards.js fades it), then the night comes back.
const OUTRO_SECONDS = 1.0;
const NO_CARD = -1;

/**
 * The pick after a cleared wave: offer the cards, wait for one click, tap or key 1-3, raise that power, retune the
 * ninja, and let the moment play out. Game holds the run still meanwhile; `effects` is how the moment looks and sounds.
 */
export class PowerPick {
  #powers;
  #random;
  #cards;
  #input;
  #player;
  #effects;
  #offered = [];
  #outroLeft = null;

  /**
   * @param {{powers: import('../rules/Powers.js').Powers, random: () => number,
   *          cards: {show(cards, onPick: (index: number) => void), choose(index: number), hide()},
   *          input: {consumeCardPick(): number, drain()}, player: {retune(tuning)},
   *          effects: {begin(), chosen(), end()}}} deps
   */
  constructor({ powers, random, cards, input, player, effects }) {
    this.#powers = powers;
    this.#random = random;
    this.#cards = cards;
    this.#input = input;
    this.#player = player;
    this.#effects = effects;
  }

  /** @returns {boolean} false when no power can level up: there is nothing to pick */
  begin() {
    this.#offered = this.#powers.offer(this.#random, CARDS_OFFERED);
    if (this.#offered.length === 0) return false;
    this.#outroLeft = null;
    // A press queued during the fight must not pick a card.
    this.#input.drain();
    this.#effects.begin();
    this.#cards.show(this.#offered, (index) => this.#choose(index));
    return true;
  }

  /** @returns {boolean} true once the moment is over and play can go on */
  update(dt) {
    if (this.#outroLeft === null) {
      const key = this.#input.consumeCardPick();
      if (key !== NO_CARD) this.#choose(key);
      return false;
    }
    this.#outroLeft -= dt;
    if (this.#outroLeft > 0) return false;
    this.#cards.hide();
    // Nothing pressed during the pick leaks into the fight.
    this.#input.drain();
    this.#effects.end();
    return true;
  }

  #choose(index) {
    if (this.#outroLeft !== null || index < 0 || index >= this.#offered.length) return;
    this.#powers.raise(this.#offered[index].id);
    this.#player.retune(this.#powers.playerTuning(PLAYER));
    this.#cards.choose(index);
    this.#effects.chosen();
    this.#outroLeft = OUTRO_SECONDS;
  }
}
