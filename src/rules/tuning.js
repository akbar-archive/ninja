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
  // Three hearts, as in most games; they come back only when earned (HEART_REWARDS), never for free.
  maxHealth: 3,
  invulnerableSeconds: 1.0,
  // A dash is a quick, untouchable burst: long enough to slip past a strike, too short to flee a wave.
  dash: Object.freeze({ speed: 17, seconds: 0.18, cooldownSeconds: 0.55 }),
  // Iai draw-cut: hold slash to crouch into the stance, release to blink forward through a line of enemies,
  // which fall apart together a moment later. The world slows while charging.
  drawCut: Object.freeze({
    chargeSeconds: 0.35, cooldownSeconds: 4, distance: 7, halfWidth: 1.1, splitDelaySeconds: 0.35, step: 0.25,
    // How long he holds the finishing pose (zanshin) after the blink, rising as the line falls.
    finishSeconds: 0.65,
  }),
});

// Playing well wins a heart back: every 10th kill of a chain, or a draw-cut that fells 3 or more at once.
export const HEART_REWARDS = Object.freeze({ comboEvery: 10, drawCutKills: 3 });

// Kills chained within this many seconds of each other count as one combo.
export const COMBO_WINDOW_SECONDS = 2;

export const ENEMY_KINDS = Object.freeze({
  // Small, quick and many: one cut kills, but they close fast and hop in with a short swipe.
  goblin: Object.freeze({
    hits: 1, speed: 3.0, radius: 0.35, attackRange: 1.3, reach: 1.6, halfAngle: 1.0,
    windupSeconds: 0.45, strikeSeconds: 0.2, recoverSeconds: 0.7, lungeSpeed: 6,
  }),
  // Half again the ninja's height: slow and tough (three cuts), with a long, clearly telegraphed overhead smash
  // that reaches far. Read the wind-up and step aside.
  troll: Object.freeze({
    hits: 3, speed: 1.9, radius: 0.85, attackRange: 2.4, reach: 2.9, halfAngle: 1.1,
    windupSeconds: 0.95, strikeSeconds: 0.3, recoverSeconds: 1.1, lungeSpeed: 0,
    // Its two-handed smash shakes the ground where it lands.
    slams: true,
  }),
});

// Enemies appear on the village edge, preferably no farther than maxDistance from the ninja.
export const SPAWN = Object.freeze({ minDistance: 10, maxDistance: 34, margin: 1 });
