// Difficulty rises in levels of two waves: both waves of a level are identical, the next level is harder.
const WAVES_PER_LEVEL = 2;
const ENEMIES = Object.freeze({ goblinsAtLevel1: 3, trollsAtLevel1: 0, perLevel: 1 });
// Archers join at level 2, one more each level; past a few the fight becomes dodging, not cutting.
const ARCHERS = Object.freeze({ fromLevel: 2, perLevel: 1, max: 4 });
// Per level beyond the first, with a limit past which the game stops getting faster (only bigger).
const PACE = Object.freeze({
  speedPerLevel: 0.07, maxSpeedScale: 1.5,
  attackTimePerLevel: 0.06, minAttackTimeScale: 0.6,
  baseStaggerSeconds: 0.9, staggerPerLevel: 0.08, minStaggerSeconds: 0.35,
});

const round = (value) => Math.round(value * 1000) / 1000;

/**
 * What a wave throws at the ninja.
 * @returns {{level:number, goblins:number, trolls:number, archers:number, speedScale:number, attackTimeScale:number, staggerSeconds:number}}
 *   speedScale multiplies enemy movement; attackTimeScale multiplies wind-up, strike and recovery times;
 *   staggerSeconds is the gap between arrivals
 */
export function waveDifficulty(wave) {
  if (!Number.isInteger(wave) || wave < 1) throw new RangeError(`wave must be an integer >= 1, got ${wave}`);
  const level = Math.ceil(wave / WAVES_PER_LEVEL);
  const steps = level - 1;
  return {
    level,
    goblins: ENEMIES.goblinsAtLevel1 + steps * ENEMIES.perLevel,
    trolls: ENEMIES.trollsAtLevel1 + steps * ENEMIES.perLevel,
    archers: Math.min(ARCHERS.max, Math.max(0, (level - ARCHERS.fromLevel + 1) * ARCHERS.perLevel)),
    speedScale: round(Math.min(PACE.maxSpeedScale, 1 + steps * PACE.speedPerLevel)),
    attackTimeScale: round(Math.max(PACE.minAttackTimeScale, 1 - steps * PACE.attackTimePerLevel)),
    staggerSeconds: round(Math.max(PACE.minStaggerSeconds, PACE.baseStaggerSeconds - steps * PACE.staggerPerLevel)),
  };
}
