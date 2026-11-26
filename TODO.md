# TODO

Next features for ASCII Ninja, in order. Read CLAUDE.md first. Work is committed locally (not pushed) after each step.

## 1. Performance first
- [ ] Debug FPS counter (hidden; toggle with a key, e.g. F), showing frame time too.
- [ ] Measure on a phone (the user opens http://<PC's LAN IP>:5173). Phone frame rate has never been checked.
- [ ] Find what lags behind trees and bamboo, if it still does (SeeThrough + OccluderShape per-frame test, the
      two-step faded fine pass in AsciiRenderer), by measuring, not guessing.
- [ ] Auto quality: if the frame rate stays low, lower TARGET_ROWS (quality.js), the grass count, and shadows.

## 2. Upgrade cards between levels
- [ ] After each level (every 2 waves), pause and offer 3 random upgrades; pick 1 (keys 1-3, click or tap).
- [ ] Upgrades (the user wants all of them): longer draw-cut, shorter draw-cut cooldown, faster dash, a second dash charge, wider slash, heal on kill
      streak, faster move. Numbers in tuning.js, choice logic pure in rules/ with tests.
- [ ] UI stays SIMPLE (big plain words, no decoration; see Visual rules in CLAUDE.md).
- [ ] Run summary on death: kills, best combo, biggest draw-cut, time.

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
