// Every gameplay number in one place, so balancing never means hunting through code.

export const PLAYER = Object.freeze({
  speed: 5.5,
  // Holding Shift (or the stick pushed all the way) runs.
  runSpeed: 8.5,
  // Moving while swinging stays close to full pace, so attacking never feels like being stuck.
  slashMoveFactor: 0.7,
  // In the draw-cut stance the feet barely move.
  stanceMoveFactor: 0.3,
  slashSeconds: 0.3,
  strikeWindow: Object.freeze([0.2, 0.7]),
  reach: 2.6,
  halfAngle: 1.75,
  radius: 0.45,
  maxHealth: 5,
  invulnerableSeconds: 1.0,
  // A dash is a quick, untouchable burst: long enough to slip past a strike, too short to flee a wave.
  dash: Object.freeze({ speed: 17, seconds: 0.18, cooldownSeconds: 0.55 }),
  // Iai draw-cut: hold slash to crouch into the stance, release to blink forward through a line of enemies,
  // which fall apart together a moment later. The world slows while charging.
  drawCut: Object.freeze({
    chargeSeconds: 0.35, cooldownSeconds: 4, distance: 7, halfWidth: 1.1, splitDelaySeconds: 0.35, step: 0.25,
  }),
  // Whirlwind: strike while walking or running, then stop within `stopWindowSeconds`: the samurai plants his feet
  // and spins once, cutting everything around; survivors are thrown back. Keep moving and it never comes.
  whirl: Object.freeze({
    stopWindowSeconds: 1, seconds: 0.38, cooldownSeconds: 3, reach: 3.2, strikeWindow: Object.freeze([0.1, 0.85]), knockback: 2.2,
  }),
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
