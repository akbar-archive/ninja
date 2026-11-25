// Every gameplay number in one place, so balancing never means hunting through code.

export const PLAYER = Object.freeze({
  speed: 5.5,
  slashMoveFactor: 0.35,
  slashSeconds: 0.3,
  strikeWindow: Object.freeze([0.2, 0.7]),
  reach: 2.6,
  halfAngle: 1.75,
  aimAssistReach: 3.6,
  radius: 0.45,
  maxHealth: 5,
  invulnerableSeconds: 1.0,
  // A dash is a quick, untouchable burst: long enough to slip past a strike, too short to flee a wave.
  dash: Object.freeze({ speed: 17, seconds: 0.18, cooldownSeconds: 0.55 }),
});

// Kills chained within this many seconds of each other count as one combo.
export const COMBO_WINDOW_SECONDS = 2;

export const ENEMY_KINDS = Object.freeze({
  soldier: Object.freeze({
    hits: 1, speed: 2.6, radius: 0.45, attackRange: 1.6, reach: 2.0, halfAngle: 0.9,
    windupSeconds: 0.6, strikeSeconds: 0.25, recoverSeconds: 0.8, lungeSpeed: 0,
  }),
  dog: Object.freeze({
    hits: 2, speed: 4.0, radius: 0.4, attackRange: 2.2, reach: 1.3, halfAngle: 1.0,
    windupSeconds: 0.5, strikeSeconds: 0.3, recoverSeconds: 0.7, lungeSpeed: 9,
  }),
});

export const SPAWN = Object.freeze({ minDistance: 10, margin: 1 });
