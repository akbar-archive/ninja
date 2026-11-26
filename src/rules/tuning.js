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
  // The Twin Fang power's echo slash reaches this share of the slash (0: no echo at base).
  echoReachShare: 0,
  echoDelaySeconds: 0.12,
  // Phantom Dash cuts an enemy whose body comes this close to his while dashing.
  dashCutMargin: 0.3,
  // A dash is a quick, untouchable burst: long enough to slip past a strike, too short to flee a wave.
  dash: Object.freeze({ speed: 17, seconds: 0.18, cooldownSeconds: 0.55, charges: 1 }),
  // Iai draw-cut: hold slash to crouch into the stance, release to blink forward through a line of enemies,
  // which fall apart together a moment later. The world slows while charging. The base blink is short (5): the
  // Long Cut power stretches it.
  drawCut: Object.freeze({
    chargeSeconds: 0.35, cooldownSeconds: 4, distance: 5, halfWidth: 1.1, splitDelaySeconds: 0.35, step: 0.25,
    // How long he holds the finishing pose (zanshin) after the blink, rising as the line falls.
    finishSeconds: 0.65,
  }),
});

// Playing well wins a heart back: every 10th kill of a chain, or a draw-cut that fells 3 or more at once.
export const HEART_REWARDS = Object.freeze({ comboEvery: 10, drawCutKills: 3 });

// Kills chained within this many seconds of each other count as one combo.
export const COMBO_WINDOW_SECONDS = 2;

// The boss (every 5th wave): huge and slow, 24 hits at wave 5 growing 8 a boss wave to 56 (a draw-cut takes 8), four telegraphed attacks chosen by distance
// and cooldown (rules/BossBrain.js). Below half health it is enraged: quicker wind-ups and recoveries, faster steps.
const bossAttack = (minRange, maxRange, windupSeconds, activeSeconds, recoverSeconds, cooldownSeconds) =>
  Object.freeze({ minRange, maxRange, windupSeconds, activeSeconds, recoverSeconds, cooldownSeconds });
export const BOSS = Object.freeze({
  // The first boss was too hard at 40 (the user): it starts at 24 and toughens with each boss wave, to a limit.
  hits: Object.freeze({ first: 24, perBossWave: 8, max: 56 }),
  speed: 2.4, enragedSpeed: 3.0, radius: 1.0, drawCutDamage: 8, enragedBelow: 0.5, enragedTempo: 0.75,
  // After each attack it walks this long before it may attack again (the user: it was too hard without a pause).
  restSeconds: 2,
  // A heavy step thuds every stride.
  strideLength: 2.2,
  attacks: Object.freeze({
    // A wide club sweep in front. Every attack has a cooldown and the ranges overlap, so which comes next is a
    // real roll (the user found it too predictable when the swipe was always ready up close).
    swipe: bossAttack(0, 3.8, 0.7, 0.25, 0.8, 2),
    // The club overhead, then a ring of force races out from the impact: dash through it.
    smash: bossAttack(0, 8, 1.2, 0.3, 1.2, 4),
    // Aimed when the wind-up starts (a red line shows it), then a rush; dazed after it.
    charge: bossAttack(5, 18, 1.0, 0.8, 1.6, 7),
    // A roar that raises goblins from the ground round it.
    summon: bossAttack(0, Infinity, 1.2, 0.3, 0.8, 16),
  }),
  swipe: Object.freeze({ reach: 3.6, halfAngle: 1.3 }),
  smash: Object.freeze({ ahead: 1.8, waveSpeed: 14, waveRadius: 4, waveBand: 0.8 }),
  charge: Object.freeze({ speed: 20, length: 16, contactMargin: 0.4, blockedShare: 0.5 }),
  summon: Object.freeze({ count: 3, radius: 3 }),
});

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
  // Keeps its distance and shoots: walks in until it sees the ninja within range, backs off when he comes close,
  // and draws its bow for a long, glowing second before it looses. One cut kills it.
  archer: Object.freeze({
    hits: 1, speed: 2.6, radius: 0.35, attackRange: 11, minRange: 4.5, reach: 0, halfAngle: 0,
    windupSeconds: 1.0, strikeSeconds: 0.15, recoverSeconds: 1.4, lungeSpeed: 0,
    shoots: true,
  }),
  boss: BOSS,
});

// The archer's arrow: slow enough to see and answer (he walks 5.5, runs 8.5), flat, breaking on walls. A slash cuts
// it out of the air; a dash slips through it. It leaves the bow `muzzle` in front of the archer.
// The ninja's footsteps: one every stepLength of ground (so running steps more often); a move longer than maxMove in
// one update is the draw-cut's blink, not a stride.
export const FOOTSTEPS = Object.freeze({ stepLength: 1.6, maxMove: 1 });

export const ARROW = Object.freeze({ speed: 9, range: 20, radius: 0.25, capacity: 16, muzzle: 0.5 });

// Enemies appear at a random open spot 12 to 20 from the ninja: from every side, but near enough that he fights
// instead of hunting (the edge, up to 34 away, left him searching). `clearance` keeps the spot clear of walls.
export const SPAWN = Object.freeze({ minDistance: 12, maxDistance: 20, margin: 1, clearance: 1.5 });

// Powers picked from cards after each wave (rules/Powers.js). Each level lists the numbers it sets and the one plain
// line its card shows. A run starts at base (no card), then levels I-III; a power at its last level is never offered
// again.
export const POWERS = Object.freeze({
  longReach: Object.freeze({
    name: 'Long Reach',
    levels: Object.freeze([
      { reach: 3.0, line: 'Your slash reaches further.' },
      { reach: 3.4, line: 'Your slash reaches even further.' },
      { reach: 3.8, line: 'Your slash reaches very far.' },
    ]),
  }),
  shadowStep: Object.freeze({
    name: 'Shadow Step',
    levels: Object.freeze([
      { dashCooldownSeconds: 0.42, dashCharges: 1, line: 'Dash 30% more often.' },
      { dashCooldownSeconds: 0.32, dashCharges: 1, line: 'Dash 70% more often.' },
      { dashCooldownSeconds: 0.32, dashCharges: 2, line: 'Dash twice in a row.' },
    ]),
  }),
  swiftDraw: Object.freeze({
    name: 'Swift Draw',
    levels: Object.freeze([
      { drawCutCooldownSeconds: 3, drawCutChargeSeconds: 0.28, line: 'Draw-cut ready sooner.' },
      { drawCutCooldownSeconds: 2.2, drawCutChargeSeconds: 0.22, line: 'Draw-cut ready even sooner.' },
      { drawCutCooldownSeconds: 1.5, drawCutChargeSeconds: 0.16, line: 'Draw-cut almost always ready.' },
    ]),
  }),
  longCut: Object.freeze({
    name: 'Long Cut',
    levels: Object.freeze([
      { drawCutDistance: 7, line: 'Your draw-cut goes further.' },
      { drawCutDistance: 9, line: 'Your draw-cut goes even further.' },
      { drawCutDistance: 11, line: 'Your draw-cut goes very far.' },
    ]),
  }),
  // The one power with two levels: hearts start at PLAYER.maxHealth (3) and stop at 5.
  ironWill: Object.freeze({
    name: 'Iron Will',
    levels: Object.freeze([
      { maxHealth: 4, line: 'One more heart.' },
      { maxHealth: 5, line: 'One more heart.' },
    ]),
  }),
  bloodEdge: Object.freeze({
    name: 'Blood Edge',
    levels: Object.freeze([
      { healChance: 0.04, line: 'Kills sometimes give a heart back.' },
      { healChance: 0.08, line: 'Kills give a heart back more often.' },
      { healChance: 0.12, line: 'Kills often give a heart back.' },
    ]),
  }),
  // comboSlowEvery: every this many kills in a chain also slows time (0: never), for comboSlowSeconds: short, so it
  // marks the kill without dragging (slow motion on every combo was removed for firing too often).
  focus: Object.freeze({
    name: 'Focus',
    levels: Object.freeze([
      { slowMotionSeconds: 0.9, comboSlowEvery: 0, comboSlowSeconds: 0.35, line: 'Slow motion lasts longer.' },
      { slowMotionSeconds: 1.1, comboSlowEvery: 10, comboSlowSeconds: 0.35, line: 'Every 10th kill in a chain slows time.' },
      { slowMotionSeconds: 1.3, comboSlowEvery: 5, comboSlowSeconds: 0.35, line: 'Every 5th kill in a chain slows time.' },
    ]),
  }),
  // Batch B: new kinds of cut. Each of their cuts is one ordinary hit (a goblin falls, a troll loses one of its 3).
  twinFang: Object.freeze({
    name: 'Twin Fang',
    levels: Object.freeze([
      { echoReachShare: 0.7, line: 'A red echo follows every slash.' },
      { echoReachShare: 0.85, line: 'Your echo reaches further.' },
      { echoReachShare: 1, line: 'Your echo cuts as far as your slash.' },
    ]),
  }),
  phantomDash: Object.freeze({
    name: 'Phantom Dash',
    levels: Object.freeze([
      { dashCutsTrolls: false, dashKillRefunds: false, line: 'Dash through goblins to cut them.' },
      { dashCutsTrolls: true, dashKillRefunds: false, line: 'Your dash cuts trolls too.' },
      { dashCutsTrolls: true, dashKillRefunds: true, line: 'A dash kill gives the dash back.' },
    ]),
  }),
  // ghostRadius: how far each ghost's ring cuts.
  ghostTrail: Object.freeze({
    name: 'Ghost Trail',
    levels: Object.freeze([
      { ghostRadius: 1, line: 'Your dash leaves cutting ghosts.' },
      { ghostRadius: 1.4, line: 'Wider ghost cuts.' },
      { ghostRadius: 1.8, line: 'Even wider ghost cuts.' },
    ]),
  }),
  // waveLength: how far past the draw-cut's end the wave runs.
  crimsonWave: Object.freeze({
    name: 'Crimson Wave',
    levels: Object.freeze([
      { waveLength: 3, line: 'A red wave runs on after your draw-cut.' },
      { waveLength: 5, line: 'The wave runs further.' },
      { waveLength: 7, line: 'The wave runs very far.' },
    ]),
  }),
});

// Ghost Trail leaves a ghost every `spacing` units of a dash; each bursts as its afterimage fades.
export const GHOST_TRAIL = Object.freeze({ spacing: 1, burstAfterSeconds: 0.3 });
// Crimson Wave's speed, units per second: quick, but slow enough to watch it run.
export const CRIMSON_WAVE = Object.freeze({ speed: 20 });

// After each wave: how many cards are offered.
export const CARDS_OFFERED = 3;
