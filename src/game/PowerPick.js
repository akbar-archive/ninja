import { CARDS_OFFERED, PLAYER } from '../rules/tuning.js';

// After the choice the chosen card lingers briefly (ui/PowerCards.js fades it), then the night comes back: quick, so
// the pick never holds up the fight.
const OUTRO_SECONDS = 0.6;
const NO_CARD = -1;

/**
 * The pick after a cleared wave: offer the cards with the first one selected (arrows or WASD move the selection,
 * wrapping round; Space takes it), or take one at once with a click, tap or key 1-3; raise that power, retune the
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
  #selected = 0;
  #outroLeft = null;

  /**
   * @param {{powers: import('../rules/Powers.js').Powers, random: () => number,
   *          cards: {show(cards, onPick: (index: number) => void), select(index: number), choose(index: number), hide()},
   *          input: {consumeCardPick(): number, consumeCardStep(): number, consumeCardConfirm(): boolean, drain()},
   *          player: {retune(tuning)},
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
    this.#selected = 0;
    this.#cards.select(this.#selected);
    return true;
  }

  /** @returns {boolean} true once the moment is over and play can go on */
  update(dt) {
    if (this.#outroLeft === null) {
      this.#readChoice();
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

  #readChoice() {
    const key = this.#input.consumeCardPick();
    if (key !== NO_CARD) {
      this.#choose(key);
      return;
    }
    const step = this.#input.consumeCardStep();
    if (step !== 0) {
      const count = this.#offered.length;
      this.#selected = (((this.#selected + step) % count) + count) % count;
      this.#cards.select(this.#selected);
    }
    if (this.#input.consumeCardConfirm()) this.#choose(this.#selected);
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
