# ASCII Samurai

Browser survival game: a 3D moonlit village rendered as coloured ASCII. A straw-hat ronin fights waves of red soldiers (1 hit) and dogs (2 hits) coming from 360°. No levels; waves 3,4,3,5,6,2 then growing. Desktop (keyboard/mouse) + mobile (touch), 16:9 landscape first.

Reference look: `ninja-game.mp4` (720x1280, 17 s). **Never delete or move it** (it is gitignored).

## Run / test
- `npm run serve` → http://localhost:5173 (zero-dependency static server; may already be running).
- `npm test` → node:test over `tests/**/*.test.js` (the glob is required on Node 24; `node --test tests/` fails).
- No build step, no npm dependencies. Three.js r170 is vendored at `vendor/three.module.js` and mapped via the import map in `index.html`.
- Design and plan history: `docs/superpowers/specs/`, `docs/superpowers/plans/`.

## Architecture (src/)
- `main.js`: composition root, the only place that touches window/document and wires dependencies.
- `rules/`: pure, Three.js-free logic, all unit-tested: waves, WaveDirector, EnemyBrain (approach→windup→strike→recover), Health, SlashTracker, FixedTimestep (1/60 s), Spring, geometry, collision, spawn, tuning constants.
- `actors/`: Player, Enemy, EnemyPool (pooled, no per-frame allocation).
- `game/`: Game (title/playing/paused/over state machine), Battle (one run).
- `render/`:
  - AsciiRenderer: **two grids**.
    - Figures go on `DETAIL_LAYER` (registered via `ModelFactory` → `ascii.addDetail`) and get small dense letters.
    - The world gets glyphs `WORLD_CELL_FACTOR` (3×) bigger.
    - World pass hides the figures' colour but keeps their shadows. Figure pass renders on transparent black.
  - Models: HumanoidModel (samurai and soldiers share the body, differ by palette in ModelFactory), Coat (spring cloth panels), DogModel.
  - Also: CameraRig, Sparks, Drift (leaves and embers), quality.
  - quality sizes cells in device pixels (about 270 fine rows on the short side), so the look is the same at any browser zoom, DPI or device. Lower `TARGET_ROWS` if a device lags.
- `world/`: layout.js (pure data shared by visuals and collision), Village (lights must call `layers.enableAll()`), SwayingTree.
- `input/`, `ui/`: thin adapters (keyboard/mouse, touch stick, HUD, screens, edge arrows).

## Conventions
- Class-based, small single-purpose classes, dependencies injected, named constants (no magic numbers), comments explain why.
- Put new pure logic in `rules/` with a test; keep Three.js out of it.
- Performance: pool objects, no allocation per frame, Lambert materials, ≤3 point lights, shadows only on non-touch.

## Visual rules (from user feedback)
- Dark, muted palette. Samurai strictly black/white/grey. Soldiers muted red.
- Figures in small dense letters (`Z S N # =`), world in big sparse glyphs (`; ~ + < >`), as in the video.
- Motion should feel physical: springs on the coat, sleeves and hat, leaning, smooth turning, trees swaying in wind.

## Working with this user
- They dictate by speech-to-text; expect misheard words ("summary" = samurai, "fonts" = phones).
- Discuss and align before big changes; once they say go, execute without check-ins.
- Spend few tokens on verification: run `npm test`, plus at most one or two browser screenshots. No elaborate test harnesses.
- To compare against the video, use ffmpeg (installed). For example, make contact sheets with `-vf "select='not(mod(n\,4))',scale=240:-1,tile=5x3" -fps_mode vfr` (not `-vsync`).
- Shell is Windows (PowerShell 5.1 and Git Bash). PowerShell 5.1 has no `utf8NoBOM`. Files use LF (`.gitattributes`).

## Player model (assets/samurai.glb)
- Rigged mesh (54 bones), clips `walk` and `run`, about 295k triangles, 14.7 MB. Loaded in `main.js` with top-level await. If loading fails, it falls back to the procedural HumanoidModel and logs an error.
- `GltfSamuraiModel` has the same interface as HumanoidModel.
  - `GaitMixer` blends idle, walk and run by speed (`rules/gait.js`). The model has no idle clip, so idle is a single frame of walk.
  - Breathing, the slash (spine twist plus RightArm sweep) and lean are posed on top through `#turnBone`, which rotates in the body's frame, not in the bone's arbitrary local axes.
  - The sword is not a child of the hand bone. It follows the fist each frame, with the blade along the forearm.
  - The texture is converted to greyscale at load (`greyscaleTexture.js`). Brightness is set by `GLOW` and `COLOR`.
- Only one samurai can be made per load (ModelFactory clears the asset).
- `MotionSensor` (rules/) is shared by both bodies, for lean, coat and sleeves.
- Not yet checked: frame rate on phones with this triangle count. If it lags, decimate the GLB offline.
- `Model+#2.glb` is the unrigged 72 MB original. It is unused and gitignored.
