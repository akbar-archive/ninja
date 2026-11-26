# TODO

Next features for ASCII Ninja, in order. Read CLAUDE.md first. Work is committed locally (not pushed) after each step.

## 1. Performance first
- [ ] Debug FPS counter (hidden; toggle with a key, e.g. F), showing frame time too.
- [ ] Measure on a phone (the user opens http://<PC's LAN IP>:5173). Phone frame rate has never been checked.
- [ ] Find what lags behind trees and bamboo, if it still does (SeeThrough + OccluderShape per-frame test, the
      two-step faded fine pass in AsciiRenderer), by measuring, not guessing.
- [ ] Auto quality: if the frame rate stays low, lower TARGET_ROWS (quality.js), the grass count, and shadows.

## 2. Powers (upgrade cards)
Every run starts with no powers. After each wave, the game pauses and shows 3 random cards from the pool; the player
picks 1 (keys 1-3, click or tap). Picking a power you have levels it up. Each power has 3 levels (Iron Will: 2).
- [ ] Only offer cards that can still level up: a maxed power never shows (e.g. Iron Will is gone once the player
      has 5 hearts). If fewer than 3 are left, show fewer; if none, skip the pick.
- [ ] A card shows the name, the next level and one plain line, e.g. "Shadow Step II: dash 30% more often".
      UI stays SIMPLE (big plain words, no decoration; see Visual rules in CLAUDE.md).
- [ ] Pool, offer and level logic pure in rules/ with tests (seeded random); every number in tuning.js.
- [ ] Each power gets its own visible effect where it fits (ASCII, red), so a pick feels big.

The pool (the user wants all of them). Batch A (number changes, build first):
- [ ] Long Reach: the slash reaches further each level.
- [ ] Shadow Step: shorter dash cooldown; level 3 adds a second dash charge.
- [ ] Swift Draw: shorter draw-cut cooldown and faster charge.
- [ ] Long Cut: draw-cut blinks further (7 -> 9 -> 11 units).
- [ ] Iron Will: +1 max heart (and fills it). Hearts start at 3, max 5, so 2 levels; never offered at 5 hearts.
- [ ] Blood Edge: a chance per kill to heal a heart, higher each level.
- [ ] Execution: trolls need fewer hits (3 -> 2 -> 1... level 3 also makes goblins die from the slash's edge).
- [ ] Focus: slow motion lasts longer; higher levels also trigger it on big combos.

Batch B (new effects):
- [ ] Twin Fang: a second, weaker echo slash follows each slash; stronger each level.
- [ ] Phantom Dash: dashing through an enemy cuts it.
- [ ] Ghost Trail: dash afterimages burst in a small cutting ring as they fade.
- [ ] Crimson Wave: after a draw-cut, a red wave carries on along the line and cuts enemies further out.

Also:
- [ ] Run summary on death: kills, best combo, biggest draw-cut, time, and the powers taken with their levels.

## 3. Archer enemy
- [ ] Keeps its distance, draws a bow with a visible wind-up, fires a slow, glowing arrow that the ninja can dash
      through or slash out of the air.
- [ ] Reuse goblin.glb: a bow built in code, its own tint, a draw-and-shoot pose (BonePoser).

## 4. Boss every 5 waves
- [ ] Reuse troll.glb: much bigger, deep red, 2-3 telegraphed attack patterns, a health bar (ASCII, like the hearts).

## Later
- [ ] Every enemy attack gets a clear warning glow (trolls have one, goblins don't).
- [ ] Perfect dodge: dashing through an attack at the last moment slows time briefly or recharges the draw-cut.
- [ ] Music: a quiet generated drone (Synth, no audio files) that grows tenser with the waves.
- [ ] Footsteps that differ on grass, wood and stone.
- [ ] First-run tutorial that teaches the draw-cut by doing it.
- [ ] Pause menu with volume and quality settings.

## What the user provides
- Phone test results: which phone, and the FPS number once the counter exists.
- No new models needed: the archer and the boss reuse goblin.glb and troll.glb.
- The user wants every item on this list built.
