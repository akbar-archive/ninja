# Power Cards (cards + Batch A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After each cleared wave the game stops and offers up to 3 power cards; one pick levels a power up, with a dramatic pick moment; 7 Batch A powers change the ninja's numbers.

**Architecture:** A data catalog (`tuning.js` POWERS) and one pure `rules/Powers.js` class answer every power question. `Player.retune(tuning)` applies the result. `game/PowerPick.js` runs the pick sequence and `ui/PowerCards.js` draws it, so `Game.js` only gains one state.

**Tech Stack:** Plain ES modules, Three.js r170 (vendored), node:test. No build step, no dependencies.

**Spec:** `docs/superpowers/specs/2026-11-26-power-cards-design.md`

## Global Constraints
- Branch `todo-features`, commit locally after each task, never push.
- Every gameplay number in `src/rules/tuning.js`; pure logic in `src/rules/` with a test; no Three.js in rules/.
- Class-based, dependencies injected, named constants, comments explain why (CLAUDE.md conventions).
- UI simple: big serif words, bone `#e9e5dc`, ash `#8d8a84`, panels on the left, red for drama, no decoration, no flicker.
- Levels: base (no card) then I, II, III; Iron Will only I, II (hearts 3 → 4 → 5). No Execution power.
- Values (base → I → II → III): reach 2.6 → 3.0 → 3.4 → 3.8; dash cooldown 0.55 → 0.42 → 0.32 → 0.32 with 2 charges; draw-cut cooldown/charge 4/0.35 → 3/0.28 → 2.2/0.22 → 1.5/0.16; draw-cut distance 5 → 7 → 9 → 11; max hearts 3 → 4 → 5; heal chance per kill 0 → 0.04 → 0.08 → 0.12; Focus slow motion 0.6 → 0.9 → 1.1 → 1.3 s, chain slow every 0 / 10th / 5th kill for 0.35 s.
- Run tests with `npm test` only; do not open the browser.

## Review Focus
- A slash, click or digit pressed just before the wave clears must not pick a card or swing after the pick → drained on show and on pick (Task 5 manual check list; input drain test in Task 4).
- Clicking a card must pick it exactly once even if a key 1-3 is pressed during the fade → PowerCards ignores input after the first pick (Task 5).
- Tab blur / Esc during picking must not break the state (pause only acts from PLAYING) → Task 5 keeps `pause()` unchanged.
- Iron Will at 5 hearts, every power maxed → no card, no stop (Task 1 tests).
- New run after a run with powers → base tuning, 3 hearts, base draw-cut 5 (Task 2: retune at run start; Task 1 reset test).

---

### Task 1: Pure rules (catalog, Powers, Dash charges, Health.setMax)

**Files:**
- Modify: `src/rules/tuning.js` (POWERS draft: remove `execution`; longCut 7/9/11; add `comboSlowSeconds: 0.35` to every Focus level; `PLAYER.drawCut.distance` 7 → 5; `dash.charges: 1`)
- Create: `src/rules/Powers.js`
- Modify: `src/rules/Dash.js`, `src/rules/Health.js`
- Test: `tests/powers.test.js` (draft), `tests/dash.test.js`, `tests/health.test.js` (drafts appended)

**Interfaces:**
- Produces: `new Powers(catalog)`, `level(id): number`, `raise(id)` (throws `unknown power` / `last level`), `reset()`, `taken: {name, level}[]`, `offer(random, count): {id, name, level, line}[]`, `playerTuning(base): PLAYER-shaped object`, `healChance: number`, `slowMotionSeconds(base): number`, `slowsOnCombo(count): boolean`, `comboSlowSeconds: number`.
- Produces: `new Dash({seconds, cooldownSeconds, charges = 1})`; `Health#setMax(max)`.

- [ ] **Step 1: Fix the draft tests to the spec.** In `tests/powers.test.js` delete the Execution test; add:
```js
test('Focus chain slow motion is short', () => {
  const powers = new Powers(POWERS);
  powers.raise('focus'); powers.raise('focus');
  assert.equal(powers.comboSlowSeconds, 0.35);
});
test('the base draw-cut is 5 and Long Cut takes it to 7, 9, 11', () => {
  const powers = new Powers(POWERS);
  const distance = () => powers.playerTuning(PLAYER).drawCut.distance;
  assert.equal(distance(), 5);
  for (const expected of [7, 9, 11]) { powers.raise('longCut'); assert.equal(distance(), expected); }
});
test('Shadow Step III gives two dash charges', () => {
  const powers = new Powers(POWERS);
  for (let i = 0; i < 3; i++) powers.raise('shadowStep');
  assert.equal(powers.playerTuning(PLAYER).dash.charges, 2);
});
```
- [ ] **Step 2:** `npm test` → FAIL (`Cannot find module .../Powers.js`).
- [ ] **Step 3: Fix tuning.js** as listed in Files.
- [ ] **Step 4: Implement `Powers`.** Levels in a `Map`; `#value(id, key, fallback)` returns the current level's value or the fallback. `offer` = partial Fisher-Yates over raisable ids in catalog order, using `random()`. `playerTuning(base)` returns a new object `{...base, reach, maxHealth, dash: {...base.dash, cooldownSeconds, charges}, drawCut: {...base.drawCut, cooldownSeconds, chargeSeconds, distance}}`, with the catalog keys `reach`, `maxHealth`, `dashCooldownSeconds`, `dashCharges`, `drawCutCooldownSeconds`, `drawCutChargeSeconds`, `drawCutDistance`. `slowsOnCombo(count)`: `every > 0 && count % every === 0`.
- [ ] **Step 5: Dash charges.** `tryStart` fails while active or with no charge ready; the first use from full starts the refill timer; each `cooldownSeconds` refills one charge; `reset` fills all. One charge behaves exactly as before (existing tests).
- [ ] **Step 6: `Health#setMax(max)`.** Same validation message as the constructor (`max health must be a positive integer`). Growing adds the difference to current; shrinking clamps.
- [ ] **Step 7:** `npm test` → all pass.
- [ ] **Step 8: Commit** `feat: power catalog and Powers rules; dash charges; health max can change`.

### Task 2: Player takes a new tuning

**Files:**
- Modify: `src/actors/Player.js`, `src/render/SlashTrail.js`, `src/render/GltfNinjaModel.js`, `src/render/HumanoidModel.js`, `src/game/Game.js:164` (aim distance)

**Interfaces:**
- Consumes: `Powers#playerTuning`, `Dash`, `Health#setMax` (Task 1).
- Produces: `Player#retune(tuning)`, `Player#drawCutDistance`, model `setReach(reach)`, `SlashTrail#setReach(reach)`.

- [ ] **Step 1: `Player#retune(tuning)`**: stores the tuning, builds new `Dash(tuning.dash)`, `DrawCharge(tuning.drawCut.chargeSeconds)`, `Cooldown(tuning.drawCut.cooldownSeconds)`, `health.setMax(tuning.maxHealth)`, `model.setReach(tuning.reach)`. Constructor calls it. `get drawCutDistance()` returns `tuning.drawCut.distance`.
- [ ] **Step 2: `SlashTrail#setReach(reach)`** scales the trail mesh in x and z by `reach / SLASH.outerRadius`, so the arc still matches what hits. Both models forward `setReach` to their trail.
- [ ] **Step 3:** `Game.#updateStance` aims with `player.drawCutDistance` instead of `PLAYER.drawCut.distance` (drop the import if unused).
- [ ] **Step 4:** `npm test` → pass; `node --check` each changed file.
- [ ] **Step 5: Commit** `feat: the ninja can be retuned by powers; slash trail follows the reach`.

### Task 3: Battle and Game use the powers in play

**Files:**
- Modify: `src/game/Battle.js`, `src/game/Game.js`, `src/main.js`

**Interfaces:**
- Consumes: `Powers#healChance`, `slowMotionSeconds`, `slowsOnCombo`, `comboSlowSeconds`.
- Produces: Battle event `onWaveCleared(wave)`; Battle constructor gains `powers`.

- [ ] **Step 1: Battle** takes `powers`; in `#reportKill`, after the combo heart check, `if (this.#random() < this.#powers.healChance) this.#earnHeart()`. WaveDirector's `onWaveCleared` forwards to `events.onWaveCleared(wave)`.
- [ ] **Step 2: Game** takes `powers` (deps). `#onDrawCutSplit` uses `powers.slowMotionSeconds(SLOW_MOTION.seconds)`; `#onCombo` sets `#slowMotionLeft = max(left, powers.comboSlowSeconds)` when `powers.slowsOnCombo(count)`. `#startRun` calls `powers.reset()` and `player.retune(powers.playerTuning(PLAYER))` before `player.place`.
- [ ] **Step 3: main.js** creates `const powers = new Powers(POWERS)` and passes it to Game and `createBattle`.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5: Commit** `feat: Blood Edge and Focus act in battle; runs start from base`.

### Task 4: Card pick input

**Files:**
- Modify: `src/input/CombinedInput.js` (interface comment, `consumeCardPick`, `drain`), `src/input/KeyboardMouseInput.js`, `src/input/TouchControls.js`
- Test: `tests/combinedInput.test.js`

**Interfaces:**
- Produces: `consumeCardPick(): number` → 0..2, or -1 for none.

- [ ] **Step 1: Tests** (follow the file's fake-source style): `'a card pick comes from the first source that has one'` (sources returning -1 and 1 → 1); `'no card pick is -1'`; `'drain clears a pending card pick'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Keyboard: `Digit1..3` and `Numpad1..3` queue that index (latest wins); touch returns -1 (taps go through the card buttons). CombinedInput asks every source (no short-circuit) and returns the first ≥ 0.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5: Commit** `feat: keys 1-3 pick a card`.

### Task 5: The pick moment (PowerCards, PowerPick, Game state, drama)

**Files:**
- Create: `src/ui/PowerCards.js`, `src/game/PowerPick.js`
- Modify: `src/game/Game.js`, `src/main.js`, `src/audio/GameAudio.js`, `styles.css`

**Interfaces:**
- Consumes: Tasks 1-4.
- Produces:
  - `new PowerCards(root, {isTouch})`; `show(cards, onPick(index))`; `choose(index)` (other cards fade at once, the chosen one flashes red-white, holds `CHOSEN_HOLD_SECONDS = 0.6`, then fades; later calls ignored); `hide()`.
  - `new PowerPick({powers, random, cards, input, player, effects})` where `effects = {begin(), chosen(), end()}`; `begin(): boolean` (false when the offer is empty); `update(dt): boolean` (true when finished).
  - `GameAudio#powerChosen()`.

- [ ] **Step 1: PowerCards.** Panel markup: `<h1>Choose a power</h1>` then one `<button class="power-card">` per card: name, a red level numeral (`I`/`II`/`III`), the line under it in ash; the key number only on desktop. Click calls `onPick(index)`. CSS: cards slide in staggered like panel lines; hover/focus brightens the edge; `.fading` and `.chosen` states animate opacity (no flicker).
- [ ] **Step 2: PowerPick.** `begin`: offer `CARDS_OFFERED` cards; empty → false. Else drain input, `effects.begin()`, show cards. `update`: before the choice, read `input.consumeCardPick()`; a valid index (or a click) → `powers.raise(id)`, `player.retune(powers.playerTuning(PLAYER))`, `cards.choose(index)`, `effects.chosen()`, start the outro timer (`OUTRO_SECONDS = 1.0`). When it runs out: `cards.hide()`, drain input, `effects.end()`, return true.
- [ ] **Step 3: Game.** New state `PICKING`. Battle event `onWaveCleared` → `if (this.#powerPick.begin()) this.#state = State.PICKING`. Frame: `PICKING` → `if (this.#powerPick.update(dt)) this.#state = State.PLAYING` (no battle update). Effects: begin = `cameraRig.setPaused(true)`, gloom on (`scenery.setGloom(PICK_GLOOM)`, kept while picking: `#updateStance` must not reset it, so pass the pick's gloom through it), `arrows.hideAll()`, `audio.waveStart()`; chosen = big red ring at the ninja, sparks around him, `cameraRig.punch`, `audio.powerChosen()`; end = gloom off, `cameraRig.setPaused(false)`.
- [ ] **Step 4: GameAudio#powerChosen()**: a ring of steel over a deep drum, built from the existing Synth blocks.
- [ ] **Step 5:** `npm test` → pass; `node --check` each changed file.
- [ ] **Step 6: Commit** `feat: a power pick after each wave, with its own moment`.

### Task 6: Docs

**Files:** `CLAUDE.md`, `TODO.md`

- [ ] **Step 1:** CLAUDE.md: a Powers bullet under game/ (catalog in tuning POWERS, rules/Powers.js, PowerPick, PowerCards, base/I-III, Iron Will exception, base draw-cut 5); controls line adds 1-3; input interface adds consumeCardPick.
- [ ] **Step 2:** TODO.md: tick the card rules and the 7 Batch A powers; note Execution removed.
- [ ] **Step 3: Commit** `docs: powers in CLAUDE.md and TODO`.
