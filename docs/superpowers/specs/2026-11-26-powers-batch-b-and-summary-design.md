# Power cards part 2: run summary and Batch B

Finishes TODO stage 2. Builds on `2026-11-26-power-cards-design.md` (catalog in tuning POWERS, `rules/Powers.js`,
`Player.retune`). The user approved the proposal below ("ok finish 2nd todo"); the details marked *call* are the
builder's.

## Run summary on death
The "You fell" panel shows, in big plain words (UI rules unchanged):
- `3 waves, 42 enemies` (as now)
- `Best combo 12 · Biggest draw-cut 4 · 3:45` (time as m:ss; a draw-cut part only when one felled anyone)
- `Long Reach II · Iron Will I` (powers taken with their levels; no line without powers)
- the best-score line and Play again (as now)

`rules/RunStats.js` (pure, tested) counts best combo, biggest draw-cut and time; `formatRunTime(seconds)` makes m:ss.
Battle owns one per run and hands it in `onPlayerDefeated`. BestScore stays on wave and enemies.

## Batch B powers (base -> I -> II -> III)
| Power | Base | I | II | III |
|---|---|---|---|---|
| Twin Fang: a red echo of each slash, 0.12 s later (*call*) | none | echo reaches 70% of the slash | 85% | 100% |
| Phantom Dash: dashing through an enemy cuts it (1 hit) | none | goblins | goblins and trolls | and a kill gives the dash back |
| Ghost Trail: the dash leaves ghosts that burst into cutting rings | none | ring 1.0 wide (*call*) | 1.4 | 1.8 |
| Crimson Wave: after a draw-cut a red wave runs on along the line | none | 3 more units | 5 | 7 |

Calls:
- Every Batch B cut is one ordinary hit (`Enemy.takeHit`): a goblin dies, a troll loses one of its 3. Only the
  draw-cut itself fells trolls outright.
- Twin Fang: `rules/EchoSlash.js` times the echo (start, live window like the slash's strike window). Player strikes
  with it through `tryEchoStrike(enemy)` (its own tracker, the slash's arc at the echo's reach). The model shows it
  with a second, red SlashTrail scaled to the echo's reach.
- Phantom Dash: `Player.tryDashCut(enemy)` once per enemy per dash when bodies touch (radii + 0.3). Powers decides
  which kinds (`dashCuts(kind)`) and the refund (`dashKillRefunds`); `Dash.refund()` gives one charge back.
- Ghost Trail: `rules/GhostTrail.js` drops a ghost every 1.0 unit of dash travel (by distance, like the
  afterimages) and bursts each 0.3 s later (when its afterimage fades). Battle cuts every enemy within the radius
  once per burst; Game rings the ground there.
- Crimson Wave: `rules/CrimsonWave.js` starts where the draw-cut lands, heading the same way, and travels 20 units/s
  until it has covered its length. Each step Battle cuts enemies the new segment passes (half width as the
  draw-cut's), once per wave; Game hangs red mist along each new segment (Dust.mistAlong), so the wave is seen
  travelling. It passes through walls (*call*: it is spirit, not steel; stopping it would need the blink's wall
  test per step).
- Card lines (plain): Twin Fang "A red echo follows every slash." / "Your echo reaches further." / "Your echo cuts as
  far as your slash."; Phantom Dash "Dash through goblins to cut them." / "Your dash cuts trolls too." (a troll's body still stops the dash) / "A dash kill
  gives the dash back."; Ghost Trail "Your dash leaves cutting ghosts." / "Wider ghost cuts." / "Even wider ghost
  cuts."; Crimson Wave "A red wave runs on after your draw-cut." / "The wave runs further." / "The wave runs very far."

## Not in scope
Red colours for the existing ImpactRings and Sparks (a deferred minor from part 1).
