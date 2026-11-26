# TODO

Next features for ASCII Ninja, in order. Read CLAUDE.md first. Work is committed locally (not pushed) after each step.

Stages: ✅ done · 🚧 in progress · ⏳ not started.

## ✅ 1. Performance first
- [x] Debug FPS counter: F toggles it, `?fps` in the URL shows it on phones. Shows fps, frame time, worst frame,
      CPU time (frame far above CPU = the graphics chip is the bottleneck), draw calls, triangles and quality level.
- [x] Measured (2026-11-26). Galaxy S22+: 108-112 fps on its 120 Hz screen, cpu 4.4-4.8 ms, worst frame 17-25 ms,
      300-370 draws, quality 1/4 (never dropped). PC (Ryzen 7 5700U, integrated Radeon): 60 fps (screen cap), cpu 8.6 ms,
      411 draws. Triangles read 530-800k because every pass counts (world, depth, figures, shadows).
- [x] Find what lags behind trees and bamboo, if it still does (SeeThrough + OccluderShape per-frame test, the
      two-step faded fine pass in AsciiRenderer), by measuring, not guessing. The user found no lag there (2026-11-26).
- [x] Auto quality: a run averaging under 45 fps for 3 s steps down one level (quality.js QUALITY_LEVELS: fewer
      rows, then no shadows, then half and a quarter of the grass). It never steps back up.

## ✅ 2. Powers (upgrade cards)
Every run starts with no powers. After each wave, the game pauses and shows 3 random cards from the pool; the player
picks 1 (keys 1-3, click or tap). Picking a power you have levels it up. Each power has a base (no card) and levels
I-III; Iron Will is the exception with I-II (hearts 3, max 5). Design: docs/superpowers/specs/2026-11-26-power-cards-design.md.
- [x] Only offer cards that can still level up: a maxed power never shows (e.g. Iron Will is gone once the player
      has 5 hearts). If fewer than 3 are left, show fewer; if none, skip the pick.
- [x] A card shows the name, the next level and one plain line, e.g. "Shadow Step II: dash 30% more often".
      UI stays SIMPLE (big plain words, no decoration; see Visual rules in CLAUDE.md).
- [x] Pool, offer and level logic pure in rules/ with tests (seeded random); every number in tuning.js.
- [x] Each power gets its own visible effect where it fits (ASCII, red), so a pick feels big.

The pool (the user wants all of them). Batch A (number changes, build first):
- [x] Long Reach: the slash reaches further each level.
- [x] Shadow Step: shorter dash cooldown; level 3 adds a second dash charge.
- [x] Swift Draw: shorter draw-cut cooldown and faster charge.
- [x] Long Cut: draw-cut blinks further (base 5 -> 7 -> 9 -> 11 units).
- [x] Iron Will: +1 max heart (and fills it). Hearts start at 3, max 5, so 2 levels; never offered at 5 hearts.
- [x] Blood Edge: a chance per kill to heal a heart, higher each level.
- [x] Focus: slow motion lasts longer; higher levels also trigger it on big combos.
- Execution (weaker trolls) was removed: trolls stay 3 cuts, goblins 1.

Batch B (new effects):
- [x] Twin Fang: a second, weaker echo slash follows each slash; stronger each level.
- [x] Phantom Dash: dashing through an enemy cuts it.
- [x] Ghost Trail: dash afterimages burst in a small cutting ring as they fade.
- [x] Crimson Wave: after a draw-cut, a red wave carries on along the line and cuts enemies further out.

Also:
- [x] Run summary on death: kills, best combo, biggest draw-cut, time, and the powers taken with their levels.

## ⏳ 3. Archer enemy
- [ ] Keeps its distance, draws a bow with a visible wind-up, fires a slow, glowing arrow that the ninja can dash
      through or slash out of the air.
- [ ] Reuse goblin.glb: a bow built in code, its own tint, a draw-and-shoot pose (BonePoser).

## ⏳ 4. Boss every 5 waves
- [ ] Model: Azure Oni (CC BY 4.0, zgreenwood; assets/source/bosses/README.md lists all five downloads and why the
      others cannot ship). It is unrigged: the user auto-rigs it in Meshy (humanoid, walk + run), which gives the same
      24-bone rig as goblin.glb and troll.glb, then it is slimmed to assets/characters/oni.glb.
- [ ] Credit "Azure Oni by zgreenwood (CC BY 4.0)" on the title screen and in assets/characters/README.md.
- [ ] Rigged .glb with walk/run (same 24-bone rig as goblin/troll if possible); slim it with scripts/decimate-glb.mjs
      to about 30k triangles; credits in assets/characters/README.md and the title screen.
- [ ] About 5 units tall, an ASCII health bar with its name at the top of the screen.
- [ ] Attacks, all telegraphed (glow + wind-up): ground smash (big ring, dash through it), a charge along a shown red
      line, summoning a few goblins. A draw-cut through it does big damage.
- [ ] Fallback if no good model: troll.glb, bigger, crimson, with code-built horns and a club.

## ⏳ Later
- [ ] Every enemy attack gets a clear warning glow (trolls have one, goblins don't).
- [ ] Perfect dodge: dashing through an attack at the last moment slows time briefly or recharges the draw-cut.
- [ ] Music: a quiet generated drone (Synth, no audio files) that grows tenser with the waves.
- [ ] Footsteps that differ on grass, wood and stone.
- [ ] First-run tutorial that teaches the draw-cut by doing it.
- [ ] Pause menu with volume and quality settings.

## What the user provides
- Phone test results: which phone, and the FPS number once the counter exists.
- The rigged Azure Oni GLB from Meshy (walk + run), put in assets/source/bosses/1-azure-oni/. The archer reuses goblin.glb.
- The user wants every item on this list built.
