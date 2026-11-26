import { HEART_REWARDS } from './tuning.js';

// Hearts are not handed out for surviving a wave (that made the game nearly impossible to lose):
// they are earned by playing well.

/** A long kill chain earns a heart at every `comboEvery` kills (10, 20, ...). */
export function comboEarnsHeart(comboCount, rewards = HEART_REWARDS) {
  return comboCount > 0 && comboCount % rewards.comboEvery === 0;
}

/** A draw-cut that fells at least `drawCutKills` enemies at once earns a heart. */
export function drawCutEarnsHeart(fallen, rewards = HEART_REWARDS) {
  return fallen >= rewards.drawCutKills;
}

/**
 * Blood Edge: a kill gives a heart back when its roll lands under the power's chance.
 * @param {number} roll a [0, 1) draw from the run's random
 * @param {number} healChance 0 without the power
 */
export function killEarnsHeart(roll, healChance) {
  return roll < healChance;
}
