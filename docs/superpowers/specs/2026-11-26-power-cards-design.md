# Power cards (TODO item 2, part 1: the cards and Batch A)

## Intent
Runs should grow. Every run starts plain; after each wave the player picks one power from up to three cards, and picking
it again levels it up. A pick must feel like a big moment (dramatic, "gamified"), not a menu. The code must stay easy for
a future agent to read and extend without hunting through files: adding a number power should mean one catalog entry
and one getter.

This spec covers the card system and the 7 Batch A powers (Execution was dropped: the user wants enemies to stay
as strong as they are, trolls 3 cuts and goblins 1). The death summary and Batch B (Twin Fang, Phantom Dash,
Ghost Trail, Crimson Wave) come after, each with its own short design.

## Goals
- Every run starts at base. A power has a base (no card taken, not shown anywhere), then levels I, II and III (max).
  The one exception is Iron Will: hearts start at 3 and stop at 5, so it has I and II only.
- After each cleared wave the game stops and shows up to 3 random cards, only for powers that can still level up.
  Fewer left: fewer cards. None left: no pick, the next wave just comes.
- One click, tap, or key 1-3 picks. No confirm step.
- A card shows the power's name, the level it gives (I, II, III) and one plain line.
- Picking: the other cards fade at once; the chosen one stays lit a moment, then fades too, so the player sees what they took.
- All pool, offer and level logic is pure (rules/, seeded random, unit tested); every number is in tuning.js.

## Non-goals / anti-goals
- No reroll, no banish, no rarity, no shop, no confirm button, no tooltips.
- No on-screen list of owned powers during play (simple UI). The death summary will list them (part 2).
- Anti-goals: a pick screen with decoration (seals, frames, tables: rejected before); numbers that pump the look; a pick
  that can be made by accident from a slash press that was already queued; scattered `if (power)` checks across files.

## Constraints (from CLAUDE.md)
- UI simple: big serif words, bone #e9e5dc and ash #8d8a84, panels on the left sliding in, ninja stays visible.
- ASCII everywhere, red for drama. No eye-straining flicker.
- Class-based, small classes, injected dependencies, named constants, comments say why. Pure logic in rules/ with tests.
- No allocation per frame in hot paths (picks happen once a wave, so the offer may allocate).

## The 7 Batch A powers (base -> I -> II -> III)
| Power | Changes | Base | I | II | III |
|---|---|---|---|---|---|
| Long Reach | slash reach | 2.6 | 3.0 | 3.4 | 3.8 |
| Shadow Step | dash cooldown (s); III adds a 2nd dash charge | 0.55 | 0.42 | 0.32 | 0.32, 2 charges |
| Swift Draw | draw-cut cooldown / charge (s) | 4 / 0.35 | 3 / 0.28 | 2.2 / 0.22 | 1.5 / 0.16 |
| Long Cut | draw-cut distance (units) | **5** (was 7) | 7 | 9 | 11 |
| Iron Will | max hearts (+1 fills it) | 3 | 4 | 5 (max: the exception) | none |
| Blood Edge | chance per kill to heal a heart | 0 | 4% | 8% | 12% |
| Focus | draw-cut slow motion (s); II/III also slow time every Nth chain kill | 0.6 | 0.9 | 1.1, every 10th | 1.3, every 5th |

Focus chain slow motion (builder call): the same slow (scale 0.3) as the draw-cut split, but short, 0.35 s
(`comboSlowSeconds` in the catalog), so it marks the kill without dragging. CLAUDE.md records that combo slow motion
was removed for firing too often; here it is something the player chose, and only from II. On the 10th kill it lands
with the combo heart; both happen.

PLAYER.drawCut.distance becomes 5 in tuning.js. The uncommitted draft catalog and tests on the branch are the starting
point, corrected to this table (its Long Cut said 9, 11, 13).

Iron Will stops at II (the user: 3 hearts, max 5) and is never offered once the player has 5 hearts.

The user chose base 5 for the draw-cut knowing it makes the base draw-cut catch fewer enemies (and earn the 3+ heart
reward less often) until Long Cut is picked.

## Approaches
1. **Data catalog + one Powers class (chosen).** tuning.js POWERS lists each power's levels: the numbers each level sets
   and its card line. `rules/Powers.js` holds the levels of the run and answers the questions the game asks
   (`playerTuning(base)`, `healChance`, `slowMotionSeconds(base)`, `slowsOnCombo(count)`) and
   makes the offer. Player gets a whole new tuning object after a pick (`Player.retune`). One place to look for every
   power; adding a number power is a catalog entry plus one getter.
2. A class per power with hooks (onKill, onSlash, modifyTuning). Open for new kinds of effect, but 8 tiny classes and a
   hook dispatcher for what are mostly number changes; harder to follow. Batch B may still give each new *effect* its
   own class, which reads the level from Powers.
3. `if (powers.level('x'))` checks inside Player, Battle and Game. Fewest files now, spaghetti later. Rejected.

## How it is built (decided)
- `rules/Powers.js`: `level(id)`, `raise(id)` (throws past the last level or for an unknown id), `reset()`, `taken`
  ([{name, level}] for the summary), `offer(random, count)` -> [{id, name, level, line}] (distinct, only raisable), plus
  the getters above. Constructor takes the catalog (tests pass a small one).
- `rules/Dash.js` gains `charges` (default 1): charges refill one per cooldown; cannot start while a dash is active.
- `rules/Health.js` gains `setMax(max)`: growing fills the new hearts, shrinking clamps current.
- `Player.retune(tuning)`: rebuilds dash, draw charge and draw-cut cooldown from the tuning, sets max health, tells the
  model the reach (the slash trail scales so it still matches the hit reach), and exposes `drawCutDistance` (the aim
  stroke uses it). Called at run start (base) and after each pick.
- Battle: Blood Edge rolls the run's seeded random on each kill (heals like other earned hearts); reports
  `onWaveCleared(wave)`; the WaveDirector's break before the next wave only starts counting after the pick, because
  Battle is not updated while picking.
- Game: new state `picking`. A small `game/PowerPick.js` runs it (offer -> show -> wait for pick -> apply -> effects ->
  done), so Game.js only switches state. Pause on blur/Esc is ignored while picking (the run is already stopped).
- `ui/PowerCards.js`: the card DOM and its fade sequence (kept out of Screens). CSS in styles.css.
- Input interface gains `consumeCardPick()` -> 0..2 or -1 (keys 1-3 and numpad on keyboard; touch returns -1, taps go
  through the card buttons). Pending input is drained when the cards appear and after the pick, so a queued slash or
  digit never picks or attacks.

## The drama (decided as proposal; the user asked for dramatic and gamified)
Cards appear:
- The world eases to a stop under the red gloom of the draw-cut stance (`Village.setGloom`), the camera eases back
  (`CameraRig.setPaused`), one deep drum hit.
- "Choose a power" slides in from the left, then the cards one after another (staggered, as panel lines do now).
- A card: big name, its level numeral in red (I, II, III), one ash line under it. Keys 1-3 shown only on desktop.
  Hover or focus brightens the card's edge.
On pick:
- The chosen card flashes red-white; the others fade out at once; the chosen one holds about 0.6 s, then fades.
- At the ninja: a big red ground ring, red sparks thrown up around him, the blade glow flares, a camera punch, a
  sharp ring of steel over the drum.
- Then the gloom lifts, the camera eases in and the break before the next wave starts.
Lasting signs where they come naturally: the slash trail grows with Long Reach, the aim stroke with Long Cut, the HUD
heart pops in for Iron Will, a Blood Edge heal pops a heart with the existing chime, Focus is felt as slow motion.

## Left to the builder
Exact timings, colours and sound recipes of the drama (within the rules above); file split inside ui/ and game/
beyond what is named; test cases.
