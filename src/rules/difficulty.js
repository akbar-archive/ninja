import { BOSS } from './tuning.js';

// Difficulty rises in levels of two waves: both waves of a level have the same strength and pace (each rolls its own
// mix, rollWave), the next level is harder.
const WAVES_PER_LEVEL = 2;
const ENEMIES = Object.freeze({ goblinsAtLevel1: 3, trollsAtLevel1: 0, perLevel: 1 });
// Archers join at level 2, one more each level; past a few the fight becomes dodging, not cutting.
const ARCHERS = Object.freeze({ fromLevel: 2, perLevel: 1, max: 4 });
// Every 5th wave the boss comes: alone the first time, then with a growing escort; from the 5th boss wave, two of them.
const BOSS_WAVES = Object.freeze({
  every: 5, twoBossesFrom: 5, escortGoblinsBase: 2, escortTrollsFrom: 2, escortArchersFrom: 4,
});
// Per level beyond the first, with a limit past which the game stops getting faster (only bigger).
const PACE = Object.freeze({
  speedPerLevel: 0.07, maxSpeedScale: 1.5,
  attackTimePerLevel: 0.06, minAttackTimeScale: 0.6,
  baseStaggerSeconds: 0.9, staggerPerLevel: 0.08, minStaggerSeconds: 0.35,
});

const round = (value) => Math.round(value * 1000) / 1000;

/**
 * What a wave throws at the ninja.
 * @returns {{level:number, goblins:number, trolls:number, archers:number, bosses:number, bossHits:number, speedScale:number, attackTimeScale:number, staggerSeconds:number}}
 *   speedScale multiplies enemy movement; attackTimeScale multiplies wind-up, strike and recovery times;
 *   staggerSeconds is the gap between arrivals
 */
// A rolled wave spends its level's strength (in goblins: a troll is worth 2.5, an archer 1.5) on a random mix, so no
// two runs meet the same waves. Only kinds the level already brings appear; trolls at most twice the usual number.
// The strength itself wobbles a little; goblins are picked more often than the heavier kinds.
const ROLL = Object.freeze({
  cost: Object.freeze({ goblins: 1, trolls: 2.5, archers: 1.5 }),
  weight: Object.freeze({ goblins: 3, trolls: 1, archers: 1 }),
  strengthWobble: 0.1, maxTrollsShare: 2,
});
const KINDS = Object.freeze(['goblins', 'trolls', 'archers']);

export const isBossWave = (wave) => wave % BOSS_WAVES.every === 0;

/** The wave as it is fought: the level's pace and bosses, with its other enemies mixed at random. */
export function rollWave(wave, random) {
  const usual = waveDifficulty(wave);
  return { ...usual, ...rollCrowd(usual, random) };
}

export function waveDifficulty(wave) {
  if (!Number.isInteger(wave) || wave < 1) throw new RangeError(`wave must be an integer >= 1, got ${wave}`);
  const level = Math.ceil(wave / WAVES_PER_LEVEL);
  const steps = level - 1;
  return {
    level,
    goblins: ENEMIES.goblinsAtLevel1 + steps * ENEMIES.perLevel,
    trolls: ENEMIES.trollsAtLevel1 + steps * ENEMIES.perLevel,
    archers: Math.min(ARCHERS.max, Math.max(0, (level - ARCHERS.fromLevel + 1) * ARCHERS.perLevel)),
    bosses: 0,
    bossHits: 0,
    ...(isBossWave(wave) ? bossWaveCrowd(wave / BOSS_WAVES.every) : {}),
    speedScale: round(Math.min(PACE.maxSpeedScale, 1 + steps * PACE.speedPerLevel)),
    attackTimeScale: round(Math.max(PACE.minAttackTimeScale, 1 - steps * PACE.attackTimePerLevel)),
    staggerSeconds: round(Math.max(PACE.minStaggerSeconds, PACE.baseStaggerSeconds - steps * PACE.staggerPerLevel)),
  };
}

/** The k-th boss wave's crowd: the boss (or two) and its escort, which grows with each boss wave. */
function bossWaveCrowd(k) {
  const { first, perBossWave, max } = BOSS.hits;
  const bossHits = Math.min(max, first + (k - 1) * perBossWave);
  if (k === 1) return { bosses: 1, bossHits, goblins: 0, trolls: 0, archers: 0 };
  return {
    bossHits,
    bosses: k >= BOSS_WAVES.twoBossesFrom ? 2 : 1,
    goblins: BOSS_WAVES.escortGoblinsBase + k,
    trolls: k - BOSS_WAVES.escortTrollsFrom + 1,
    archers: k < BOSS_WAVES.escortArchersFrom ? 0 : Math.min(ARCHERS.max, k - BOSS_WAVES.escortArchersFrom + 2),
  };
}

/** Spends the usual crowd's strength on a random mix of the kinds it holds (bosses are not part of it). */
function rollCrowd(usual, random) {
  const { cost, weight } = ROLL;
  const caps = { goblins: Infinity, trolls: usual.trolls * ROLL.maxTrollsShare, archers: usual.archers > 0 ? ARCHERS.max : 0 };
  let strength = KINDS.reduce((sum, kind) => sum + usual[kind] * cost[kind], 0);
  strength *= 1 + (random() * 2 - 1) * ROLL.strengthWobble;
  const crowd = { goblins: 0, trolls: 0, archers: 0 };
  for (;;) {
    const open = KINDS.filter((kind) => crowd[kind] < caps[kind] && cost[kind] <= strength);
    if (open.length === 0) return crowd;
    let roll = random() * open.reduce((sum, kind) => sum + weight[kind], 0);
    const kind = open.find((candidate) => (roll -= weight[candidate]) < 0) ?? open[open.length - 1];
    crowd[kind]++;
    strength -= cost[kind];
  }
}
