# Run Summary and Batch B Powers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The death screen sums up the run, and four new powers (Twin Fang, Phantom Dash, Ghost Trail, Crimson Wave) join the card pool.

**Architecture:** Each new effect gets one small pure rule in `rules/` (RunStats, EchoSlash, GhostTrail, CrimsonWave) with tests; Powers answers the level questions; Player and Battle wire them; Game only draws.

**Tech Stack:** Plain ES modules, Three.js r170 (vendored), node:test.

**Spec:** `docs/superpowers/specs/2026-11-26-powers-batch-b-and-summary-design.md`

## Global Constraints
- Branch `todo-features`, commit locally, never push. `npm test` only, no browser.
- Every number in tuning.js (POWERS levels; base values in PLAYER); pure logic in rules/ with tests.
- Every Batch B cut is one `Enemy.takeHit()`; kills go through Battle `#reportKill`.

## Review Focus
- A dead ninja must not cut with any new effect (echo, dash cut, ghosts, wave) → each guarded by `player.isAlive` (Task 3/4 tests).
- An enemy is hit at most once per echo, per dash, per ghost burst and per wave (tests in each rule / Player test).
- Retune between waves must not carry a half-finished echo or wave into the next wave → reset on retune / run start.
- The summary with no powers and no draw-cut kills shows no empty lines (Task 1 test on the line builder).

---

### Task 1: Run summary
**Files:** Create `src/rules/RunStats.js`, `tests/runStats.test.js`; modify `src/game/Battle.js`, `src/ui/Screens.js`.
**Produces:** `new RunStats()`, `update(dt)`, `recordCombo(count)`, `recordDrawCut(fallen)`, `best: {combo, drawCut, seconds}`; `formatRunTime(seconds): string` (`'3:45'`, `'0:07'`); `summaryLines({combo, drawCut, seconds}, taken): string[]` (the two extra lines, empty parts left out).
- [ ] Tests: best combo/draw-cut keep the max; time adds up; `formatRunTime(225) === '3:45'`, `formatRunTime(7) === '0:07'`; `summaryLines` with no draw-cut kills and no powers gives `['Best combo 0 · 0:07']`; with powers adds `'Long Reach II · Iron Will I'`.
- [ ] Watch them fail; implement; pass.
- [ ] Battle: owns a RunStats, updates it in `update(dt)` while the ninja is alive, records combos and draw-cut splits; `onPlayerDefeated(stats)` adds `{summary: summaryLines(runStats.best, powers.taken)}`. Screens.showGameOver prints each summary line as a `.note` under the prompt.
- [ ] `npm test` green; commit `feat: the death screen sums up the run`.

### Task 2: Batch B catalog and Powers getters
**Files:** `src/rules/tuning.js` (POWERS twinFang, phantomDash, ghostTrail, crimsonWave per the spec; PLAYER gains `echoReachShare: 0`), `src/rules/Powers.js`, `src/rules/Dash.js`, `tests/powers.test.js`, `tests/dash.test.js`.
**Produces:** `playerTuning(base).echoReachShare`; `dashCuts(kind): boolean`; `dashKillRefunds: boolean`; `ghostRadius: number` (0 = none); `waveLength: number` (0 = none); `Dash#refund()` (one charge back, never above the max).
- [ ] Tests for each getter at base and each level, and for `refund` (after a dash, refund lets the next dash start at once; refund at full does nothing).
- [ ] Watch fail; implement; pass; commit `feat: Batch B powers in the catalog`.

### Task 3: Twin Fang and Phantom Dash (Player)
**Files:** Create `src/rules/EchoSlash.js`, `tests/echoSlash.test.js`; modify `src/actors/Player.js`, `src/render/GltfNinjaModel.js`, `src/render/HumanoidModel.js`, `src/game/Battle.js`, `tests/player.test.js`.
**Produces:** `new EchoSlash({delaySeconds: 0.12, slashSeconds, strikeWindow})`, `start()`, `update(dt)`, `isLive: boolean`, `progress: number|null` (0..1 of the echo swing, null when idle), `cancel()`; `Player#tryEchoStrike(enemy)`, `Player#tryDashCut(enemy, cuts: boolean)`, `Player#refundDash()`; model `showEcho(progress|null, dt)` and `setEchoReach(reach)`.
- [ ] EchoSlash tests: not live before the delay; live inside the window; idle after; start during an echo restarts it.
- [ ] Player tests: with Twin Fang I an echo hits a target in reach × 0.7 once, and nothing without the power; a dash through a touching enemy cuts it once (`cuts` true), not when `cuts` false; nothing when dead.
- [ ] Implement. Battle `#resolvePlayerStrikes` also tries the echo and the dash cut (`powers.dashCuts(enemy.kind)`); a dash kill with `powers.dashKillRefunds` calls `player.refundDash()`.
- [ ] Models: a second SlashTrail in red (`0xff2a1a`) scaled by `setEchoReach`.
- [ ] `npm test` green; commit `feat: Twin Fang echo slash and Phantom Dash`.

### Task 4: Ghost Trail and Crimson Wave (Battle)
**Files:** Create `src/rules/GhostTrail.js`, `src/rules/CrimsonWave.js` with tests; modify `src/game/Battle.js`, `src/game/Game.js`.
**Produces:** `new GhostTrail({spacing: 1.0, burstAfterSeconds: 0.3})`, `update(dt, position, dashing): {x, z}[]` (bursts this step; reused array), `reset()`; `new CrimsonWave({speed: 20})`, `start(from, direction, length)`, `update(dt): {from, to}|null` (the segment covered this step), `isRunning`, `reset()`. Battle events `onGhostBurst(at, radius)` and `onCrimsonWave(from, to)`.
- [ ] GhostTrail tests: a dash of 3 units drops 3 ghosts; each bursts 0.3 s after it was dropped; nothing while not dashing.
- [ ] CrimsonWave tests: segments add up to the length and stop; direction kept; no segment before start.
- [ ] Battle: with `powers.ghostRadius > 0`, bursts cut enemies within radius + their radius (once per burst); with `powers.waveLength > 0`, a draw-cut starts the wave from `cut.to` along the cut; each segment cuts enemies within `PLAYER.drawCut.halfWidth + radius`, once per wave (a Set cleared on start). Both only while the ninja is alive.
- [ ] Game: `onGhostBurst` → `rings.burst(at, GHOST_RING_STRENGTH, radius)`; `onCrimsonWave` → `dust.mistAlong(from, to, CUT_EFFECT.mistHeight, CUT_EFFECT.mistColor, dots by length)`.
- [ ] `npm test` green; commit `feat: Ghost Trail and Crimson Wave`.

### Task 5: Docs
- [ ] CLAUDE.md powers section gains Batch B and the summary; TODO.md ticks stage 2 and marks it ✅, stage 3 🚧 stays ⏳ until started.
- [ ] Commit `docs: stage 2 done`.
