# Archer enemy (TODO stage 3)

The user said "do it" and asked to see the arrows. There is no arrow or bow model, so both are built in code. Every
detail below is the builder's *call* unless the TODO named it (keeps distance, visible bow draw, slow glowing arrow
that can be dashed through or slashed out of the air, goblin.glb with a code-built bow, own tint, BonePoser pose).

## Why
Every enemy today walks up and swings. The archer makes the ninja deal with a threat from afar: watch for the
glow, cut the arrow, dash through it, or close in on the archer, who backs away.

## Behaviour
- Kind `archer` (tuning ENEMY_KINDS): 1 hit, speed 2.6, radius 0.35. It walks (routes) toward the ninja until it is
  within 11 and **can see him** (Navigator `canSee`, so it never shoots into a wall). Closer than 4.5 it backs away
  instead of drawing.
- EnemyBrain gains an optional `minRange` (default 0): the wind-up starts only between minRange and attackRange.
  Windup 1.0 s is the draw (it turns to track him), strike 0.15 s is the loose, recover 1.4 s.
- `Enemy.takeShot(out)` reports the loose once per strike (as `takeSlam` does): origin a little in front of the chest,
  direction where it faces. A shooter never lands melee strikes.
- Arrows (`rules/FlyingArrows.js`, pooled, 16): fly flat at 9 units/s (the ninja walks 5.5, runs 8.5) for up to 20
  units; a wall or the village edge breaks them. Battle checks each one every step:
  - the slash (or Twin Fang's echo) catches it in its arc → it breaks, sparks and a high tink (`onArrowCut`);
  - it reaches his body → `receiveHit()`: a heart (`onPlayerHit`). While dashing (or blinking after a hit) it
    passes through and flies on.
- Waves (`rules/difficulty.js`): archers from level 2 (wave 3), one more per level, at most 4.
- Phantom Dash cuts archers from level I (they are not trolls).

## Look and sound
- Goblin model at 1.45 tall, tinted cold blue-grey (material colour before FigureShade remembers it), a faint glow.
- Bow (`render/Bow.js`): a curved limb and a string, held in the left hand (follows the hand each frame, upright,
  facing forward). While drawing, the arms rise forward, the string pulls back and a nocked arrow glows brighter.
- Arrow (`render/ArrowMeshes.js`, one pool, fine letters): a bright cyan shaft and head with a dimmer streak behind,
  turned along its flight. Cyan reads apart from the warm village and the ninja's red.
- Sounds: a bow twang on the loose (`GameAudio.arrowLoosed`), a tink when cut (`arrowCut`).
- Mini map: cyan `a`.

## Not in scope
Arrows arcing, archers dodging, arrows stuck in walls, a new model file.
