# ASCII Samurai Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser survival game. One samurai fights endless waves of red soldiers (1 hit) and crazy dogs (2 hits) in a moonlit village rendered as colored ASCII. It runs on desktop and on phones.

**Architecture:** Pure, Three.js-free game rules (`src/rules/`) hold every decision that can be unit-tested: waves, combat arcs, collision, health, enemy behavior, timestep. Thin adapters around them handle the rest: Three.js rendering (`src/render/`, `src/world/`), input (`src/input/`), DOM UI (`src/ui/`), actors that glue a rule object to a model (`src/actors/`), and the run/state orchestration (`src/game/`). The 3D scene renders into a render target the size of the character grid, then one full-screen shader turns it into glyphs.

**Tech Stack:** Three.js r170 (vendored single file, import map), plain ES modules, no build step. Node 24 `node:test` for unit tests. A tiny Node static server for local play.

**Spec:** `docs/superpowers/specs/2026-11-25-ascii-samurai-design.md`

## Global Constraints

- Never delete or move `ninja-game.mp4`.
- Three.js pinned to **0.170.0**, served from `vendor/three.module.js` through an import map. No CDN at runtime, no bundler, no npm runtime dependencies.
- Primary layout is 16:9 landscape. Portrait works and shows a non-blocking hint: "Rotate your phone for the best view".
- Target 60 fps on a mid-range phone. Cap the device pixel ratio at 2. No allocations in per-frame hot paths (reuse vectors and objects, pool enemies and particles).
- Simulation runs on a fixed 1/60 s step with at most 5 steps per frame. A slow frame never teleports actors.
- Easy for everyone: one attack button, aim assist, visible telegraphs, 5 hearts, ~1 s invulnerability after a hit, +1 heart per cleared wave (max 5), big high-contrast monospace UI, no reading required to play.
- Copy (exact): title **ASCII SAMURAI**. Start hint "Press any key" (desktop) / "Tap to start" (touch). Banner "WAVE N". Game over title **FALLEN**, button **Play again**.
- Owner's coding standards apply: class-based, single responsibility, dependencies passed to constructors, named constants, no hidden globals, no swallowed errors.
- Commit after each task. Messages end with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01NJLvZmt8Rk2Uowqpw1zfjZ
  ```

## Review Focus

1. **Resize or rotation mid-game.** The ASCII grid, camera fit and touch controls re-fit with no stretching and no lost input. Pinned by `chooseQuality` and `distanceToFit` tests (Tasks 5 and 6) and a browser resize check in Task 10.
2. **Tab hidden or a huge frame gap** (backgrounded phone). The game auto-pauses and nothing teleports. Pinned by the `FixedTimestep` clamp test (Task 2) and the visibility pause in Task 9.
3. **Two fingers at once.** A thumb holding the stick while the other taps slash must not hijack or reset the stick. Pinned by `StickTracker` multi-pointer tests (Task 7).
4. **Mashing slash.** One swing never hits the same dog twice, and presses buffered during game over don't instantly restart. Pinned by `SlashTracker` tests (Task 4) and the input-drain step in Task 9.
5. **Player hugging an edge or corner.** Enemies never spawn closer than the minimum distance. Pinned by the `pickSpawnPoint` property test (Task 1).

---

## File Structure

```
index.html                  page shell, import map, DOM roots for HUD/screens/touch
styles.css                  all UI styling (monospace, high contrast, safe areas)
package.json                "type": "module", scripts: test, serve
scripts/serve.mjs           zero-dependency static file server (port 5173)
vendor/three.module.js      Three.js 0.170.0
src/main.js                 composition root: builds everything, starts Game
src/rules/random.js         createRandom(seed): seeded PRNG
src/rules/geometry.js       angleTowards, isInSlashArc, nearestWithin
src/rules/collision.js      constrainCircle (bounds + boxes)
src/rules/spawn.js          pickSpawnPoint
src/rules/Health.js         hit points + invulnerability
src/rules/FixedTimestep.js  frame time -> fixed steps
src/rules/waves.js          waveComposition(n)
src/rules/WaveDirector.js   wave state machine (break -> spawning -> cleared)
src/rules/EnemyBrain.js     approach -> windup -> strike -> recover
src/rules/SlashTracker.js   once-per-swing hit bookkeeping
src/rules/tuning.js         PLAYER and ENEMY_KINDS numbers
src/world/layout.js         courtyard bounds + obstacle boxes + prop positions (pure data)
src/world/Village.js        builds the village meshes and lights from layout
src/render/quality.js       chooseQuality(device) -> render settings
src/render/glyphAtlas.js    glyph strip CanvasTexture
src/render/AsciiRenderer.js scene -> small target -> glyph shader
src/render/CameraRig.js     follow, intro glide, zoom, shake, distanceToFit
src/render/Sparks.js        pooled hit particles
src/render/ModelFactory.js  shared geometries/materials; createSamurai/Soldier/Dog
src/render/HumanoidModel.js samurai and soldier body + animation
src/render/DogModel.js      dog body + animation
src/input/KeyboardMouseInput.js
src/input/StickTracker.js   pure multi-pointer joystick logic
src/input/TouchControls.js  joystick + slash + pause DOM, uses StickTracker
src/input/CombinedInput.js  merges input sources
src/actors/Player.js
src/actors/Enemy.js
src/actors/EnemyPool.js
src/game/Battle.js          one run: player, enemies, waves, combat
src/game/Game.js            title/playing/paused/over states, loop, hitstop
src/ui/Hud.js               hearts + wave number
src/ui/Screens.js           title, wave banner, game over, pause, rotate hint
src/ui/EdgeArrows.js        off-screen enemy arrows (+ pure edgeArrowPlacement)
tests/*.test.js             one file per rules module, plus stick/quality/camera/arrows
```

**Input source interface** (every input class implements it, documented in `CombinedInput.js`):
`moveAxis(): {x:number, y:number}` (screen-relative, length ≤ 1, y = up), `consumeSlash(): boolean`, `consumeStart(): boolean`, `consumePause(): boolean`, `consumeZoom(): number`.

**Model interface** (`HumanoidModel` and `DogModel`):
`root: THREE.Group`, `setFacing(angle:number)`, `animate(dt:number, moveSpeed:number, action:'none'|'windup'|'strike'|'slash'|'fall', progress:number)`, `flash()` (brief white hit flash), `setVisible(boolean)`.

---

### Task 1: Project setup and geometry rules

**Files:**
- Delete: `index.html`, `src/main.js`, `src/Hud.js`, `src/Input.js`, `src/combat.js`, `tests/combat.test.js` (draft)
- Move: `src/AsciiRenderer.js`, `src/glyphAtlas.js`, `src/CameraRig.js`, `src/Sparks.js` → `src/render/` (revised in Tasks 5, 6, 8)
- Create: `package.json`, `scripts/serve.mjs`, `vendor/three.module.js`, `.gitignore`, `src/rules/random.js`, `src/rules/geometry.js`, `src/rules/collision.js`, `src/rules/spawn.js`
- Test: `tests/geometry.test.js`, `tests/collision.test.js`, `tests/spawn.test.js`

**Interfaces:**
- Produces:
  - `createRandom(seed:number): () => number` (mulberry32, returns values in [0,1))
  - `angleTowards(from:{x,z}, to:{x,z}): number` (`atan2(dx, dz)`; 0 = +z, increasing toward +x)
  - `isInSlashArc({origin, facingAngle, target, reach, halfAngle}): boolean`
  - `nearestWithin(origin:{x,z}, candidates:Iterable<{position:{x,z}}>, reach:number): candidate|null`
  - `constrainCircle(point:{x,z}, radius:number, bounds:{minX,maxX,minZ,maxZ}, boxes:Array<{minX,maxX,minZ,maxZ}>): void` (mutates `point`)
  - `pickSpawnPoint({random, bounds, avoid:{x,z}, minDistance, margin}): {x, z}`

- [ ] **Step 1: Set up the repo.** Run `git init`. Write `package.json` with `"type": "module"`, `"private": true`, and scripts `"test": "node --test tests/"` and `"serve": "node scripts/serve.mjs"`. `.gitignore`: `node_modules/`. Download `https://unpkg.com/three@0.170.0/build/three.module.js` to `vendor/three.module.js`. It has no imports of its own (verified). Delete or move the draft files as listed above.
- [ ] **Step 2: Write `scripts/serve.mjs`.** A `node:http` static server for the project root on port 5173 with a MIME map for html, js, mjs, css, json, png, mp4 and svg. It returns 404 for missing files and rejects paths that escape the root.
- [ ] **Step 3: Write the failing tests.**

```js
// tests/geometry.test.js
const arc = (target, facingAngle = 0) =>
  isInSlashArc({ origin: { x: 0, z: 0 }, facingAngle, target, reach: 2, halfAngle: Math.PI / 4 });
test('hits ahead within reach', () => assert.equal(arc({ x: 0, z: 1.5 }), true));
test('misses beyond reach', () => assert.equal(arc({ x: 0, z: 2.5 }), false));
test('misses behind', () => assert.equal(arc({ x: 0, z: -1 }), false));
test('misses outside the arc', () => assert.equal(arc({ x: 1.5, z: 0.2 }), false));
test('respects facing', () => assert.equal(arc({ x: 1.5, z: 0 }, Math.PI / 2), true));
test('wraps across the PI seam', () => assert.equal(arc({ x: -0.1, z: -1.5 }, Math.PI - 0.1), true));
test('target on the origin counts as hit', () => assert.equal(arc({ x: 0, z: 0 }), true));
test('angleTowards +x is PI/2', () => assert.equal(angleTowards({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2));
test('nearestWithin picks the closest in reach', () => {
  const a = { position: { x: 3, z: 0 } }, b = { position: { x: 1, z: 1 } }, far = { position: { x: 9, z: 0 } };
  assert.equal(nearestWithin({ x: 0, z: 0 }, [a, b, far], 4), b);
});
test('nearestWithin returns null when nothing is in reach', () =>
  assert.equal(nearestWithin({ x: 0, z: 0 }, [{ position: { x: 9, z: 0 } }], 4), null));
```

```js
// tests/collision.test.js
const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
test('clamps inside bounds by radius', () => {
  const p = { x: 12, z: -12 }; constrainCircle(p, 0.5, bounds, []);
  assert.deepEqual(p, { x: 9.5, z: -9.5 });
});
test('pushes a circle touching a box face out to radius', () => {
  const p = { x: 1.2, z: 0 }; constrainCircle(p, 0.5, bounds, [box]);
  assert.ok(Math.abs(p.x - 1.5) < 1e-9); assert.equal(p.z, 0);
});
test('ejects a centre inside a box through the nearest face', () => {
  const p = { x: 0.1, z: 0.9 }; constrainCircle(p, 0.5, bounds, [box]);
  assert.ok(Math.abs(p.z - 1.5) < 1e-9);
});
test('leaves a free point untouched', () => {
  const p = { x: 5, z: 5 }; constrainCircle(p, 0.5, bounds, [box]);
  assert.deepEqual(p, { x: 5, z: 5 });
});
```

```js
// tests/spawn.test.js
const bounds = { minX: -18, maxX: 18, minZ: -16, maxZ: 14 };
test('spawn points stay on the margin edge and far from the player', () => {
  const random = createRandom(42);
  for (const avoid of [{ x: 0, z: 0 }, { x: 17, z: 13 }, { x: -17, z: -15 }, { x: 17, z: 0 }]) {
    for (let i = 0; i < 500; i++) {
      const p = pickSpawnPoint({ random, bounds, avoid, minDistance: 10, margin: 1 });
      assert.ok(Math.hypot(p.x - avoid.x, p.z - avoid.z) >= 10);
      assert.ok(p.x >= -17 && p.x <= 17 && p.z >= -15 && p.z <= 13);
    }
  }
});
test('createRandom is deterministic per seed', () => {
  const a = createRandom(7), b = createRandom(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});
```

- [ ] **Step 4: Run `npm test`.** Expected: FAIL, modules not found.
- [ ] **Step 5: Implement the four rules modules** with the signatures above. `pickSpawnPoint`:
  - Sample a random point on the perimeter of `bounds` inset by `margin`, up to 8 tries, and return the first that is at least `minDistance` from `avoid`.
  - If all 8 fail, return the inset corner farthest from `avoid`.
  - `constrainCircle` clamps to the bounds first, then pushes out of each box. The centre-inside case exits through the face with the smallest gap.
- [ ] **Step 6: Run `npm test`.** Expected: all pass.
- [ ] **Step 7: Commit** `chore: project setup; feat: geometry, collision and spawn rules`.

---

### Task 2: Health and fixed timestep

**Files:**
- Create: `src/rules/Health.js`, `src/rules/FixedTimestep.js`
- Test: `tests/health.test.js`, `tests/fixedTimestep.test.js`

**Interfaces:**
- Produces:
  - `class Health(max:number, invulnerableSeconds:number)` with `hit(): boolean` (false when invulnerable or dead), `heal(amount:number)` (capped at max, ignored when dead), `update(dt)`, `reset()`, and getters `current`, `max`, `isDead`, `isInvulnerable`
  - `class FixedTimestep({stepSeconds = 1/60, maxSteps = 5})` with `advance(frameSeconds:number): number` (steps to simulate) and `reset()`

- [ ] **Step 1: Write the failing tests.**

```js
// tests/health.test.js
test('a hit removes one point and grants invulnerability', () => {
  const h = new Health(5, 1);
  assert.equal(h.hit(), true); assert.equal(h.current, 4); assert.equal(h.isInvulnerable, true);
  assert.equal(h.hit(), false); assert.equal(h.current, 4);
});
test('invulnerability wears off', () => {
  const h = new Health(5, 1); h.hit(); h.update(1.01);
  assert.equal(h.hit(), true); assert.equal(h.current, 3);
});
test('zero invulnerability allows consecutive hits', () => {
  const h = new Health(2, 0); h.hit(); assert.equal(h.hit(), true); assert.equal(h.isDead, true);
});
test('heal is capped and ignored when dead', () => {
  const h = new Health(5, 0); h.hit(); h.heal(3); assert.equal(h.current, 5);
  const d = new Health(1, 0); d.hit(); d.heal(1); assert.equal(d.current, 0);
});
test('dead health rejects hits; reset restores', () => {
  const h = new Health(1, 0); h.hit(); assert.equal(h.hit(), false);
  h.reset(); assert.equal(h.current, 1); assert.equal(h.isDead, false);
});
```

```js
// tests/fixedTimestep.test.js
test('accumulates partial frames', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(0.015), 1); assert.equal(t.advance(0.006), 1);
});
test('clamps a huge gap and drops the backlog', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(10), 5); assert.equal(t.advance(0.001), 0);
});
test('negative or NaN frames advance nothing', () => {
  const t = new FixedTimestep({ stepSeconds: 0.01, maxSteps: 5 });
  assert.equal(t.advance(-1), 0); assert.equal(t.advance(NaN), 0);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, modules not found.
- [ ] **Step 3: Implement both classes.** With floating-point steps, `FixedTimestep` should compare the accumulator with a small epsilon (1e-9) so that 0.015 + 0.006 yields a second step.
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: health and fixed timestep rules`.

---

### Task 3: Waves

**Files:**
- Create: `src/rules/waves.js`, `src/rules/WaveDirector.js`
- Test: `tests/waves.test.js`, `tests/waveDirector.test.js`

**Interfaces:**
- Consumes: `createRandom` (Task 1)
- Produces:
  - `waveComposition(wave:number): {soldiers:number, dogs:number}`. Throws `RangeError` when `wave` is not an integer ≥ 1.
  - `class WaveDirector({random, events, staggerSeconds = 0.9, breakSeconds = 2, maxAlive = 12})` where `events = {onWaveStart(wave), onWaveCleared(wave), onSpawn(kind:'soldier'|'dog')}`
    - `update(dt:number, aliveCount:number): void`
    - getter `wave` (0 before the first wave starts)

- [ ] **Step 1: Write the failing tests.**

```js
// tests/waves.test.js — table copied from the spec
const expected = { 1: [3, 0], 2: [3, 1], 3: [1, 2], 4: [3, 2], 5: [3, 3], 6: [0, 2], 7: [4, 3], 10: [5, 5] };
for (const [wave, [soldiers, dogs]] of Object.entries(expected)) {
  test(`wave ${wave}`, () => assert.deepEqual(waveComposition(Number(wave)), { soldiers, dogs }));
}
test('rejects invalid waves', () => {
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => waveComposition(bad), RangeError);
});
```

```js
// tests/waveDirector.test.js
function harness() {
  const log = [];
  const director = new WaveDirector({
    random: createRandom(1), staggerSeconds: 1, breakSeconds: 2, maxAlive: 2,
    events: { onWaveStart: (w) => log.push(`start ${w}`), onWaveCleared: (w) => log.push(`clear ${w}`),
              onSpawn: (k) => log.push(k) },
  });
  return { director, log };
}
test('first wave starts after the break', () => {
  const { director, log } = harness();
  director.update(1.9, 0); assert.deepEqual(log, []);
  director.update(0.2, 0); assert.equal(log[0], 'start 1'); assert.equal(director.wave, 1);
});
test('spawns are staggered and capped by maxAlive', () => {
  const { director, log } = harness();
  director.update(2.1, 0);   // start 1, first spawn
  director.update(1, 1);     // second spawn
  director.update(1, 2);     // at cap: no spawn
  assert.equal(log.filter((e) => e === 'soldier').length, 2);
  director.update(1, 1);     // below cap again: third spawn
  assert.equal(log.filter((e) => e === 'soldier').length, 3);
});
test('wave clears only when all spawned and none alive, then the next wave starts after the break', () => {
  const { director, log } = harness();
  director.update(2.1, 0); director.update(1, 1); director.update(1, 1);  // all 3 spawned
  director.update(0.1, 1); assert.ok(!log.includes('clear 1'));
  director.update(0.1, 0); assert.ok(log.includes('clear 1'));
  director.update(2.1, 0); assert.ok(log.includes('start 2'));
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `waveComposition`: the spec table for waves 1–6. For wave ≥ 7, total = wave, soldiers = ceil(total / 2), dogs = floor(total / 2).
  - `WaveDirector` states:
    - `break`: count down `breakSeconds`, then start the next wave. Build a queue from the composition, Fisher-Yates-shuffled with the injected `random`. Fire `onWaveStart`.
    - `spawning`: spawn the first enemy immediately when the wave starts, then one every `staggerSeconds` while `aliveCount < maxAlive`. When a spawn is skipped at the cap, it is retried on the next update once below the cap, without waiting a further stagger.
    - `fighting`: when the queue is empty and `aliveCount === 0`, fire `onWaveCleared`, then go back to `break`.
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: wave composition and director`.

---

### Task 4: Enemy behavior, slash bookkeeping and tuning

**Files:**
- Create: `src/rules/EnemyBrain.js`, `src/rules/SlashTracker.js`, `src/rules/tuning.js`
- Test: `tests/enemyBrain.test.js`, `tests/slashTracker.test.js`

**Interfaces:**
- Produces:
  - `class EnemyBrain({attackRange, windupSeconds, strikeSeconds, recoverSeconds})`:
    - `update(dt:number, distanceToTarget:number)`, `reset()`
    - getters: `state` ('approach'|'windup'|'strike'|'recover'), `wantsToMove` (true only in approach), `isStriking`, `strikeId` (increments on each entry into strike), `progress` (0..1 within the current timed state, 0 in approach)
  - `class SlashTracker`: `begin()` (starts a new swing, forgets earlier targets), `tryHit(target:object): boolean` (true at most once per target per swing)
  - `tuning.js` exports frozen objects:
    - `PLAYER = {speed: 5.5, slashMoveFactor: 0.35, slashSeconds: 0.3, strikeWindow: [0.2, 0.7], reach: 2.6, halfAngle: 1.75, aimAssistReach: 3.6, radius: 0.45, maxHealth: 5, invulnerableSeconds: 1.0}`
    - `ENEMY_KINDS = { soldier: {hits: 1, speed: 2.6, radius: 0.45, attackRange: 1.6, reach: 2.0, halfAngle: 0.9, windupSeconds: 0.6, strikeSeconds: 0.25, recoverSeconds: 0.8, lungeSpeed: 0}, dog: {hits: 2, speed: 4.0, radius: 0.4, attackRange: 2.2, reach: 1.3, halfAngle: 1.0, windupSeconds: 0.5, strikeSeconds: 0.3, recoverSeconds: 0.7, lungeSpeed: 9} }`
    - `SPAWN = {minDistance: 10, margin: 1}`

- [ ] **Step 1: Write the failing tests.**

```js
// tests/enemyBrain.test.js
const make = () => new EnemyBrain({ attackRange: 2, windupSeconds: 0.5, strikeSeconds: 0.2, recoverSeconds: 0.4 });
test('approaches while far', () => { const b = make(); b.update(0.1, 5); assert.equal(b.state, 'approach'); assert.equal(b.wantsToMove, true); });
test('winds up when in range and commits even if the target leaves', () => {
  const b = make(); b.update(0.016, 1.5); assert.equal(b.state, 'windup'); assert.equal(b.wantsToMove, false);
  b.update(0.3, 10); assert.equal(b.state, 'windup');
  b.update(0.25, 10); assert.equal(b.state, 'strike'); assert.equal(b.isStriking, true); assert.equal(b.strikeId, 1);
});
test('recovers then approaches again; strikeId counts strikes', () => {
  const b = make(); b.update(0.016, 1); b.update(0.5, 1); b.update(0.2, 1); assert.equal(b.state, 'recover');
  b.update(0.4, 5); assert.equal(b.state, 'approach');
  b.update(0.016, 1); b.update(0.5, 1); assert.equal(b.strikeId, 2);
});
test('progress runs 0..1 inside windup', () => {
  const b = make(); b.update(0.016, 1); b.update(0.25, 1); assert.ok(Math.abs(b.progress - 0.5) < 0.05);
});
```

```js
// tests/slashTracker.test.js
test('hits each target once per swing', () => {
  const t = new SlashTracker(); const dog = {}; const soldier = {};
  t.begin(); assert.equal(t.tryHit(dog), true); assert.equal(t.tryHit(dog), false); assert.equal(t.tryHit(soldier), true);
  t.begin(); assert.equal(t.tryHit(dog), true);
});
test('no hits before the first swing begins', () => assert.equal(new SlashTracker().tryHit({}), false));
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement the three modules.** `EnemyBrain` carries leftover time across transitions within one `update`, so large steps stay correct.
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: enemy brain, slash tracker, tuning`.

---

### Task 5: ASCII rendering of the village

**Files:**
- Create: `index.html`, `styles.css`, `src/main.js` (temporary scene viewer, replaced in Task 9), `src/render/quality.js`, `src/world/layout.js`, `src/world/Village.js`
- Modify: `src/render/AsciiRenderer.js`, `src/render/glyphAtlas.js` (moved in Task 1)
- Test: `tests/quality.test.js`

**Interfaces:**
- Produces:
  - `chooseQuality({isTouch:boolean, width:number, height:number, devicePixelRatio:number}): {cellSize:number, pixelRatio:number, shadows:boolean}`
    - `cellSize = clamp(round(min(width, height) / 100), 6, 12)`
    - `pixelRatio = min(devicePixelRatio, 2)`
    - `shadows = !isTouch`
  - `layout.js` exports frozen `BOUNDS = {minX: -18, maxX: 18, minZ: -16, maxZ: 14}`, `OBSTACLES` (array of boxes: hall, two fence segments with a 5-unit gate, trees, stone lanterns), and the prop placements used by `Village` (hall centre z = -9, 20 × 7 × 5; fence at z = 6 from x = ±2.5 to ±15; trees at (-14.5, -3) and (15, 10); stone lanterns at (±4, 2))
  - `class Village(scene, {shadows:boolean})`: adds all meshes and lights. No behavior beyond construction.
  - `class AsciiRenderer(renderer)`: `configure(quality, width, height)`, `render(scene, camera)`

- [ ] **Step 1: Write the failing test.**

```js
// tests/quality.test.js
const q = (isTouch, width, height, devicePixelRatio) => chooseQuality({ isTouch, width, height, devicePixelRatio });
test('desktop 1080p', () => assert.deepEqual(q(false, 1920, 1080, 1), { cellSize: 11, pixelRatio: 1, shadows: true }));
test('landscape phone', () => assert.deepEqual(q(true, 844, 390, 3), { cellSize: 6, pixelRatio: 2, shadows: false }));
test('4K clamps cell size', () => assert.equal(q(false, 3840, 2160, 1).cellSize, 12));
test('portrait matches landscape', () => assert.equal(q(true, 390, 844, 3).cellSize, q(true, 844, 390, 3).cellSize));
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `quality.js`. Run `npm test`.** Expected: pass.
- [ ] **Step 4: Build the page and renderer.**
  - `index.html`: import map `"three": "./vendor/three.module.js"`, plus empty roots `#stage`, `#hud`, `#screens`, `#touch`.
  - `styles.css`: black background, the "Courier New" monospace stack, and `env(safe-area-inset-*)` padding.
  - `AsciiRenderer` keeps the draft's approach: a render target of columns × rows × 2 (supersampled), linear filtering, a cell-centre sample, gamma to sRGB in the shader, luminance → glyph from ramp `' .,:;-~+<>=*ictsz#SZNH@'`, ink tinted by cell colour. `configure` sets the renderer size and pixel ratio, the target size and the uniforms.
  - `Village` follows the spec's palette:
    - night ground with a noise texture, wall `0x30344a`, roof `0x1e2236`
    - unlit orange windows `0xffa04a` with purple mullions `0x7c64d6`
    - fence `0x7a6fc0` with unlit lantern caps `0xffd27a`, teal foliage `0x48b49a`
    - lights: hemisphere light plus one moon directional light (shadow map 1024 when `shadows`), and **at most 3 point lights in total**
  - Temporary `main.js`: builds the renderer, `Village`, a fixed camera at (15, 22, 24) looking at the origin, and renders each frame. Re-runs `chooseQuality` and `configure` on `resize`.
- [ ] **Step 5: Verify in a browser.**
  - Run `npm run serve` and open `http://localhost:5173`.
  - Take a screenshot. Expected: an ASCII village on black with orange window glyphs, a purple fence, a teal tree and lavender ground glyphs. Compare with frame 13 s of `ninja-game.mp4`.
  - Resize the window. Expected: the glyph grid re-fits with no stretching.
- [ ] **Step 6: Commit** `feat: ASCII renderer and village scene`.

---

### Task 6: Models and camera

**Files:**
- Create: `src/render/ModelFactory.js`, `src/render/HumanoidModel.js`, `src/render/DogModel.js`
- Modify: `src/render/CameraRig.js`, `src/main.js` (viewer shows the models)
- Test: `tests/camera.test.js`

**Interfaces:**
- Consumes: `layout.js` (Task 5)
- Produces:
  - `class ModelFactory()`: owns the shared geometries and materials. `createSamurai(): HumanoidModel`, `createSoldier(): HumanoidModel`, `createDog(): DogModel`.
  - Both models implement the **Model interface** in File Structure.
  - `distanceToFit(radius:number, verticalFov:number /*radians*/, aspect:number): number`, a pure export of `CameraRig.js`: the distance at which a circle of `radius` fits the smaller screen dimension
  - `class CameraRig(camera)`: `startIntro()` (jumps to distance 40 and glides to the play distance), `update(dt, target:{x,z})`, `zoom(steps:number)`, `shake(amount:number)`, `groundBasis(): {forward, right}` (THREE.Vector3, cached, not re-allocated), `setAspect(aspect)`
    - Play distance starts at 17 and zoom moves it in steps of 2.5, clamped to [max(7, distanceToFit(8, fov, aspect)), 32].

- [ ] **Step 1: Write the failing test.**

```js
// tests/camera.test.js (imports only distanceToFit, so it must not need a DOM)
test('wider screens need no extra distance', () => {
  const fov = (35 * Math.PI) / 180;
  assert.ok(Math.abs(distanceToFit(8, fov, 16 / 9) - 8 / Math.tan(fov / 2)) < 1e-9);
});
test('portrait screens pull the camera back by the aspect', () => {
  const fov = (35 * Math.PI) / 180;
  assert.ok(Math.abs(distanceToFit(8, fov, 0.5) - 8 / (Math.tan(fov / 2) * 0.5)) < 1e-9);
});
```
`CameraRig.js` imports `three`, which Node can't resolve through the import map. So put `distanceToFit` in `src/render/cameraMath.js` and re-export it from `CameraRig.js`. The test imports `cameraMath.js`.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `cameraMath.js` and update `CameraRig`.** Run `npm test`. Expected: pass.
- [ ] **Step 4: Implement the models.**
  - **Humanoid** (faces +z): legs, robe cylinder, sash, torso, head, straw-hat cone, two shoulder pivots with rotation order YXZ, a sword in the right hand (−x side), and a flat ring-segment slash trail.
    - Samurai palette: robe `0xd8d8de`, trim `0x55555f`, hat `0xf2f0e8`, blade `0xf4d6dc`.
    - Soldier palette: robe `0xb3262e`, trim `0x3a1418`, hat `0x6e1a20`, blade `0xd0d0d0`.
    - Actions:
      - `windup`: raise the sword overhead with `progress`
      - `strike`: chop down
      - `slash`: horizontal sweep from yaw −1.9 to +1.7, ease-out cubic, trail opacity `sin(progress·π)·0.85`
      - `fall`: tip backward 90° and sink
  - **Dog** (faces +z): box body, head, snout, ears, four legs and a tail. Colour `0x8a5a3a` with eyes `0xff3b2f` (unlit).
    - Actions:
      - `windup`: crouch and lower the head
      - `strike`: stretch forward
      - `fall`: roll onto its side
    - Walk: diagonal leg gait.
  - `flash()`: set the emissive of the model's own cloned "flash" material to white for 0.12 s. Shared materials must not flash every model.
- [ ] **Step 5: Verify in a browser.** The viewer places the samurai at the origin, a soldier at (3, 0, 2) and a dog at (-3, 0, 2), and cycles the actions every 1.5 s. Expected:
  - the samurai is white with a clear hat, the soldier is red, and the dog reads as a four-legged animal
  - the slash trail is visible as bright glyphs
  - `CameraRig` glides in from wide on load
- [ ] **Step 6: Commit** `feat: samurai, soldier and dog models; camera rig`.

---

### Task 7: Input

**Files:**
- Create: `src/input/KeyboardMouseInput.js`, `src/input/StickTracker.js`, `src/input/TouchControls.js`, `src/input/CombinedInput.js`
- Test: `tests/stickTracker.test.js`, `tests/combinedInput.test.js`

**Interfaces:**
- Produces: each class implements the **Input source interface**.
  - `class KeyboardMouseInput(target:EventTarget)`:
    - move: WASD/arrows; slash: Space or left mouse button; start: any key or click; pause: Escape or P; zoom: wheel
    - `preventDefault` on Space and the arrow keys
    - ignores `repeat`; clears held keys on `blur`
  - `class StickTracker({radius = 60, deadzone = 0.15})`:
    - `press(pointerId, x, y): boolean` (false if a different pointer is already tracked)
    - `move(pointerId, x, y)`, `release(pointerId)`
    - getters `vector: {x, y}` (screen-up = +y, length ≤ 1, 0 inside the deadzone), `origin: {x, y} | null`
  - `class TouchControls(root:HTMLElement, stick:StickTracker)`:
    - Creates a 96 px round slash button (bottom-right) and a 56 px pause button (top-right), and draws the stick base and knob where the thumb lands.
    - Uses Pointer Events with `touch-action: none`.
    - Pointers that start in the left half go to the stick; slash/pause pointers never reach the stick.
    - Any tap counts as start.
    - `show(visible:boolean)`. Visible only on touch devices (`matchMedia('(pointer: coarse)')`), passed in from `main.js`.
  - `class CombinedInput(sources:Array)`:
    - `moveAxis` sums the sources and clamps the length to 1, without allocating: it returns one cached object.
    - Each `consume*` calls **every** source, so all are drained, then ORs or sums the results.

- [ ] **Step 1: Write the failing tests.**

```js
// tests/stickTracker.test.js
test('vector follows the drag, capped at length 1, y up', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0.1 });
  s.press(1, 100, 100); s.move(1, 200, 100);
  assert.deepEqual(s.vector, { x: 1, y: 0 });
  s.move(1, 100, 75); assert.deepEqual(s.vector, { x: 0, y: 0.5 });
});
test('deadzone yields zero', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0.2 }); s.press(1, 0, 0); s.move(1, 5, 0);
  assert.deepEqual(s.vector, { x: 0, y: 0 });
});
test('a second finger cannot hijack or release the stick', () => {
  const s = new StickTracker({ radius: 50, deadzone: 0 }); s.press(1, 0, 0); s.move(1, 50, 0);
  assert.equal(s.press(2, 300, 300), false); s.move(2, 0, 400); s.release(2);
  assert.deepEqual(s.vector, { x: 1, y: 0 });
  s.release(1); assert.deepEqual(s.vector, { x: 0, y: 0 }); assert.equal(s.origin, null);
});
```

```js
// tests/combinedInput.test.js
const fake = (axis, slash) => ({ moveAxis: () => axis, consumeSlash: () => slash, consumeStart: () => false,
  consumePause: () => false, consumeZoom: () => 0, calls: 0 });
test('move axes sum and clamp to unit length', () => {
  const c = new CombinedInput([fake({ x: 1, y: 0 }, false), fake({ x: 0, y: 1 }, false)]);
  const a = c.moveAxis(); assert.ok(Math.abs(Math.hypot(a.x, a.y) - 1) < 1e-9);
});
test('consume drains every source', () => {
  let drained = 0;
  const source = () => ({ ...fake({ x: 0, y: 0 }, false), consumeSlash: () => { drained++; return true; } });
  new CombinedInput([source(), source()]).consumeSlash(); assert.equal(drained, 2);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement the four classes.** Keep DOM-free logic in `StickTracker` and `CombinedInput`.
  - `StickTracker.vector` is the raw offset ÷ radius, clamped to length 1, and zeroed (not rescaled) inside the deadzone.
  - Normalise `-0` to `0`, because strict `deepEqual` tells them apart.
- [ ] **Step 4: Run `npm test`.** Expected: pass.
- [ ] **Step 5: Verify in a browser.** In Chrome DevTools' device mode (touch emulation), the stick appears under the thumb and the slash button logs presses (temporary `console.log` in the viewer, removed before commit).
- [ ] **Step 6: Commit** `feat: keyboard, mouse and touch input`.

---

### Task 8: Actors and the battle

**Files:**
- Create: `src/actors/Player.js`, `src/actors/Enemy.js`, `src/actors/EnemyPool.js`, `src/game/Battle.js`
- Modify: `src/render/Sparks.js` (reuse a scratch vector, no per-particle allocation), `src/main.js` (viewer runs a Battle directly)

**Interfaces:**
- Consumes: all `src/rules/*`, `ModelFactory`, `CameraRig.groundBasis`, `layout`, `Sparks.burst(position)`, the Input source interface
- Produces:
  - `class Player({model, tuning = PLAYER})`:
    - `update(dt, intent:{moveX, moveZ, slash:boolean, aimAt:{x,z}|null}, constrain:(point, radius)=>void)`
    - `tryStrike(enemy): boolean` (in the strike window, in the arc and not yet hit this swing, via `SlashTracker`)
    - `receiveHit(): boolean`, `heal(n)`, `place(x, z)`
    - getters: `position` (the model root's position), `health: Health`, `isAlive`
    - When `slash` fires and `aimAt` is set, the player faces `aimAt` before swinging. A dead player plays `fall` once.
  - `class Enemy({kind:string, tuning, model})`:
    - `spawn(point:{x,z})` (resets brain, health and pose)
    - `update(dt, player, constrain)`
    - `takeHit(): 'hurt' | 'killed' | 'ignored'`
    - getters `position`, `isAlive`, `isActive` (false after the fall animation ends, ~0.9 s)
    - On a brain strike: if `lungeSpeed > 0`, move forward at `lungeSpeed` during the strike. Damage the player once per `strikeId` when `isInSlashArc` with the kind's reach and half angle.
    - `hurt` triggers `model.flash()`.
  - `class EnemyPool({scene, factory, tuningByKind = ENEMY_KINDS})`:
    - `acquire(kind): Enemy` (reuses an inactive enemy of that kind or creates one, and makes it visible)
    - `releaseAll()`, `forEachActive(fn)`, getters `aliveCount`, `activeCount`
    - Inactive enemies are hidden, not removed.
  - `class Battle({player, pool, input, cameraRig, random, events})`:
    - `events = {onWaveStart(wave), onEnemyHit(position, killed:boolean), onPlayerHit(position), onPlayerDefeated(stats:{wave, defeated})}`
    - `update(dt)`, getters `wave`, `defeated`
    - Owns a `WaveDirector`. `onSpawn` → `pool.acquire(kind).spawn(pickSpawnPoint({... avoid: player.position, ...SPAWN}))`. `onWaveCleared` → `player.heal(1)`.
    - Builds the player intent: `input.moveAxis()` mapped through `cameraRig.groundBasis()`, and `aimAt = nearestWithin(player.position, aliveEnemies, PLAYER.aimAssistReach)?.position`.
    - Resolves player strikes against every alive enemy, then pushes overlapping enemies apart (pairwise, by radii).
    - `constrain` is `(p, r) => constrainCircle(p, r, BOUNDS, OBSTACLES)`.

- [ ] **Step 1: Implement `Player`, `Enemy`, `EnemyPool` and `Battle`** with the interfaces above. All per-frame vectors are fields reused across frames.
- [ ] **Step 2: Run `npm test`.** Expected: all existing tests still pass (these classes are Three.js adapters over tested rules, so they're verified in the browser).
- [ ] **Step 3: Verify in a browser.** The viewer creates a Battle with sparks and camera shake wired to the events. Expected:
  - WASD moves the samurai screen-relatively
  - wave 1 brings 3 red soldiers from the edges, each dies in one slash with an orange spark burst
  - a dog in wave 2 flashes on the first hit and dies on the second
  - soldiers visibly raise their swords before hitting
  - getting hit costs exactly one heart, then about 1 s of blinking immunity (log hearts to the console temporarily)
- [ ] **Step 4: Commit** `feat: player, enemies, pool and battle`.

---

### Task 9: Game states, UI and feel

**Files:**
- Create: `src/game/Game.js`, `src/ui/Hud.js`, `src/ui/Screens.js`, `src/ui/EdgeArrows.js`, `src/ui/edgeArrowPlacement.js`
- Modify: `src/main.js` (final composition root), `index.html`, `styles.css`
- Test: `tests/edgeArrowPlacement.test.js`

**Interfaces:**
- Consumes: everything above
- Produces:
  - `edgeArrowPlacement(ndc:{x, y}, behindCamera:boolean, margin:number): {visible:boolean, x:number, y:number, angle:number}`
    - `x` and `y` are in NDC, clamped to `[-1 + margin, 1 - margin]`, and pushed along the ray from the centre.
    - When `behindCamera` is true, the direction is flipped and the arrow is always shown at the edge. A zero direction defaults to straight down (0, −1).
    - It is invisible when the point is on screen.
    - `angle = atan2(y, x)`, so 0 points right.
  - `class Hud(root)`: `show(visible)`, `render(health:Health, wave:number)` (touches the DOM only when the values change). Hearts are `♥` / `♡`.
  - `class Screens(root, {isTouch})`:
    - `showTitle()`, `showWaveBanner(wave)` (auto-hides after 1.4 s), `showGameOver(stats, onPlayAgain)`, `showPause(onResume)`, `hide()`, `setRotateHint(visible)`
    - The copy is exact, per Global Constraints. The game-over panel reads: "Waves survived: N", "Foes defeated: M".
  - `class EdgeArrows(root, camera)`: `update(enemies)`. It keeps a pool of 12 DOM arrows (`▲` rotated) and uses `edgeArrowPlacement` with a 0.06 margin.
  - `class Game({renderer, ascii, scene, camera, cameraRig, input, touchControls, ui, createBattle, sparks, timestep})`:
    - States `title` → `playing` ⇄ `paused` → `over` → `playing`.
    - `title`: the samurai stands idle in the village while the camera glides in. Any start input starts the run.
    - `playing`: simulates `timestep.advance(frame)` steps.
      - Hitstop: on a kill, skip simulation for 0.06 s.
      - `document.visibilitychange` → `paused`.
      - The pause input or the touch pause button → `paused`.
    - `over`: shows game over after the player's fall (1.2 s delay). Drain all inputs when entering `over` and `playing`, so buffered presses don't carry over. Play again creates a new Battle, puts the player at (0, 2), releases all enemies and resets the timestep.
    - The rotate hint is visible while `innerHeight > innerWidth` on touch devices.
    - Resize → `chooseQuality`, `ascii.configure`, `cameraRig.setAspect`.

- [ ] **Step 1: Write the failing test.**

```js
// tests/edgeArrowPlacement.test.js
test('on-screen points hide the arrow', () => assert.equal(edgeArrowPlacement({ x: 0.2, y: -0.3 }, false, 0.06).visible, false));
test('off to the right pins to the right edge, pointing right', () => {
  const p = edgeArrowPlacement({ x: 3, y: 0 }, false, 0.06);
  assert.equal(p.visible, true); assert.ok(Math.abs(p.x - 0.94) < 1e-9); assert.equal(p.y, 0); assert.ok(Math.abs(p.angle) < 1e-9);
});
test('diagonal points keep their direction and stay inside the margin', () => {
  const p = edgeArrowPlacement({ x: 4, y: 2 }, false, 0.1);
  assert.ok(Math.abs(p.x - 0.9) < 1e-9); assert.ok(Math.abs(p.y - 0.45) < 1e-9);
});
test('points behind the camera flip direction', () => {
  const p = edgeArrowPlacement({ x: 0.5, y: 0 }, true, 0.06);
  assert.equal(p.visible, true); assert.ok(p.x < 0);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `edgeArrowPlacement`. Run `npm test`.** Expected: pass.
- [ ] **Step 4: Implement `Hud`, `Screens`, `EdgeArrows` and `Game`, and the final `main.js`.**
  - `main.js` is the only place that touches `window`, `document` or `matchMedia` to build dependencies.
  - Remove the viewer code.
  - Styling: a monospace stack; title colour `#ffb35c`; text `#d8d4e8` on translucent black. Body text at least 18 px on desktop and 16 px on phones. The Play again button is at least 56 px tall. No gradients or emoji.
- [ ] **Step 5: Verify in a browser.** Expected:
  - load shows the title over the idle samurai, and a key or click starts play with "WAVE 1"
  - losing all hearts → the samurai falls → FALLEN with stats → Play again restarts instantly
  - Escape pauses, and switching tabs pauses
  - an enemy approaching off-screen shows an edge arrow
  - in device-mode portrait, the rotate hint shows and the game still plays
- [ ] **Step 6: Commit** `feat: game states, HUD, screens, edge arrows`.

---

### Task 10: Performance and device pass

**Files:**
- Modify: whatever the measurements implicate. Usually `quality.js` thresholds or `Village` light and shadow settings.

- [ ] **Step 1: Measure on desktop.** Play to wave 7+ with 10+ enemies alive. Use Chrome DevTools Performance for a 10 s recording. Expected:
  - frames ≤ 16.7 ms with no long tasks during waves
  - the JS heap sawtooth stays flat, with no growth per wave
- [ ] **Step 2: Measure on mobile emulation.** Throttle the CPU 4× in device mode (landscape phone). Expected: about 60 fps. If not, lower the cost in this order:
  1. shadows off (already off on touch)
  2. `cellSize` floor 7
  3. drop the supersample to 1 on touch
- [ ] **Step 3: Run the Review Focus checks by hand.**
  - rotate or resize mid-wave
  - background the tab for 30 s and return (paused, no teleport)
  - hold the stick and mash slash with a second finger
  - mash slash on a dog (one hit per swing)
  - stand in a corner during spawns
- [ ] **Step 4: Run `npm test`.** Expected: all pass.
- [ ] **Step 5: Commit** `perf: tune for mobile` (only if anything changed).
