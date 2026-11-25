# ASCII Ninja

Browser survival game: a 3D moonlit village rendered as coloured ASCII. A katana-wielding ninja fights waves of goblins (small, quick, 1 hit) and trolls (huge, slow, 3 hits, long telegraphed smash) coming from 360°. Difficulty comes in levels of two identical waves (waves 1-2 are level 1, waves 3-4 are level 2…). Each level adds a goblin and a troll, and enemies move faster, attack quicker and arrive closer together, up to limits (`rules/difficulty.js`). Desktop (keyboard/mouse) + mobile (touch), 16:9 landscape first.

Reference look: `ninja-game.mp4` (720x1280, 17 s). **Never delete or move it** (it is gitignored).

## Run / test
- `npm run serve` → http://localhost:5173 (zero-dependency static server; may already be running). It listens on all interfaces, so phones on the same Wi-Fi can open http://<PC's LAN IP>:5173. Windows Firewall may ask to allow Node the first time.
- `npm test` → node:test over `tests/**/*.test.js` (the glob is required on Node 24; `node --test tests/` fails).
- No build step, no npm dependencies. Three.js r170 is vendored at `vendor/three.module.js` and mapped via the import map in `index.html`.
- Design and plan history: `docs/superpowers/specs/`, `docs/superpowers/plans/`.

## Architecture (src/)
- `main.js`: composition root, the only place that touches window/document and wires dependencies.
- `rules/`: pure, Three.js-free logic, all unit-tested: waves, WaveDirector, EnemyBrain (approach→windup→strike→recover), Health, SlashTracker, FixedTimestep (1/60 s), Spring, MotionSensor, gait, Dash, Combo, difficulty, geometry, collision, spawn, tuning constants (every gameplay number).
- `actors/`: Player, Enemy, EnemyPool (pooled, no per-frame allocation).
- `game/`: Game (title/playing/paused/over state machine, plus juice: hit-stop that grows with the combo, shake, camera punch), Battle (one run: reports onSlash, onDash, onEnemyHit, onCombo and the other events to Game), BestScore (localStorage).
- `audio/`: Synth (Web Audio building blocks: noise bursts, tones, looping noise, master mute) and GameAudio (every sound, one drum hit per wave start and wind ambience; a steady drum beat was tried and rejected). No audio files. It is unlocked on the first key or tap (main.js). M mutes.
- `render/`:
  - AsciiRenderer: **two grids**.
    - Figures go on `DETAIL_LAYER` (registered via `ModelFactory` → `ascii.addDetail`) and get small dense letters.
    - The world gets glyphs `WORLD_CELL_FACTOR` (3×) bigger.
    - World pass hides the figures' colour but keeps their shadows. Figure pass renders on transparent black, after a depth-only pass of the whole scene so walls hide figures behind them.
  - Models: GltfNinjaModel (the player) and GltfCreatureModel (goblin and troll). Each enemy is a `cloneRig` copy of one loaded asset, sharing geometry but owning its bones and material, with an overhead wind-up and chop posed on RightArm/Spine01. Trolls swing both arms (`twoHanded` in ENEMY_LOOKS, adding LeftArm). Their smash (`slams` in tuning ENEMY_KINDS) fires Battle `onEnemySlam` once per strike: a ground ring 4 wide, a 0.3 shake and a deep thud (`GameAudio.slam`). Both use `BonePoser` (body-frame bone turns, plus the restore that stops turns piling up at rest). HumanoidModel (with Coat) is only the procedural stand-in if ninja.glb fails to load.
  - Sizes: ModelFactory ENEMY_LOOKS sets the goblin at 1.35 and the troll at 3.2 tall (the ninja is 2.1). Gait speeds and gib chunk size scale with height. A rig copy must be scaled from the loaded original's height: a fresh `cloneRig` copy's skinned bounds collapse until its bones are posed, which once made enemies hundreds of times too big. Collision radius and reach are in tuning ENEMY_KINDS.
  - SlashTrail: the arc chases the blade and fades by colour, not alpha, because the figure grid only keeps opaque cells. Both bodies use it.
  - Hit effects (Game.#onEnemyHit): sparks fan out along the cut, ImpactRings race across the ground, kills leave Stains (fade over 10 s, cleared each run) and punch the camera in (`CameraRig.punch`, stronger with the combo). A hit adds a high 'shing' to the sound, so it differs from a miss. The SlashTrail has a white-hot edge and lingers for a moment after the swing; its outer radius matches the slash reach.
  - Gibs: a killed enemy disappears at once (Enemy.takeHit) and one instanced mesh throws halves and scraps along the cut. Colours and size come from `ModelFactory.bodyOf`: the average colour of the model's texture, and its height next to the ninja.
  - The world grid shimmers: the `time` uniform in AsciiRenderer, set via `render(scene, camera, seconds)`.
  - Afterimages (dash, as in the demo video at about 13.7 s). While the ninja dashes, a frozen grey copy of him is left every 0.3 units of ground (`rules/TrailSpacing.js`, by distance, so there are no gaps at any frame rate). That is about 11 overlapping copies. The newest, right behind him, is brightest (75%); older ones fade over 0.3 s, so the chain runs faintest to brightest into the real ninja. When the dash ends the chain snaps into him as it fades (exponential pull, 20/s).
    - The pool holds 14 `cloneRig` copies of his whole root (sword included, slash trail left out), unlit, fading by colour, with no shadows.
    - For speed, the copies use `assets/characters/ninja-ghost.glb` (6k triangles, no texture: they borrow the ninja's). If it fails to load they use the full mesh.
  - Also: CameraRig, Sparks, Drift (leaves and embers), quality.
  - quality sizes cells in device pixels (about 270 fine rows on the short side), so the look is the same at any browser zoom, DPI or device. Lower `TARGET_ROWS` if a device lags.
- `world/`: an old-Japan village, 96×66 units (x ±48, z -38..28).
  - North (-z) has the temple hall, bamboo, and pines behind it. The centre is a plaza with a well and lanterns, with houses round it.
  - The west has a five-storey pagoda precinct with maples and thatched farmhouses. The east has a street of tiled townhouses.
  - The south has a stream crossed only by three bridges, then the torii and a grass field.
  - Because the map is big, enemies spawn on the edge but preferably within `SPAWN.maxDistance` (34) of the ninja (`rules/spawn.js`).
  - `layout.js` is pure data shared by visuals, collision and navigation. OBSTACLES are generated from it.
  - Files: `materials.js` (COLORS), `place.js` (mesh helpers), `buildings.js`, `roofs.js`, `nature.js`, `treeDesigns.js`, `SwayingTree.js`, and `Village.js` (orchestrates lights ≤3, wind, trees, leaf/petal/maple/ember drifts, flowing water).
  - Style (user asked for an ancient Japan vibe): stone footings, pale plaster between dark timber, red-lacquered pillars, shoji screens glowing from inside (lattice over a warm pane), slatted sliding doors, verandas, and stone lanterns (tōrō) with wide caps.
  - Roofs: a curved heightfield shell (`rules/roofShape.js`, tested). The slope is concave, the eaves sweep up at the corners, and steep hips give the hip-and-gable look. Tile roofs sit near the plaza and thatch (with crossed ridge logs) toward the edges, chosen per house by `roof` in layout.js. Pagoda tiers are square, so they make pyramids.
  - Trees are data (`treeDesigns.js`): black pine (leaning trunk, flat cloud pads), cherry (arching limbs, broad low canopy) and red maple (many small tufts). SwayingTree merges each tree into 4 draw calls (trunk, crown limbs, two rustling halves of foliage), and each tree is turned its own way.
  - Performance: every building, the lanterns, the bridges and the well are merged into one mesh per material (`place.js mergeByMaterial`). The whole village is about 205 draw calls and 33k triangles; the old, smaller one was 197. Glowing panes are FLAT (no shadow); timber lattices cast shadows so they merge with the other timber.
  - Village lights must call `layers.enableAll()`.
- `input/`, `ui/`: thin adapters (keyboard/mouse, touch stick and SLASH/DASH buttons, HUD, screens, combo counter, edge arrows, MiniMap).
  - MiniMap is ASCII too: `world/miniMapTerrain.js` turns layout.js into rows of letters (`#` buildings, `~` stream, `=` bridges, `:` plaza, `i` bamboo, `*` trees). MiniMap draws it north-up in the top right at 10 Hz with the player arrow and red `g` goblins / orange `T` trolls. Every input source implements the interface in CombinedInput.js (move, slash, dash, start, pause, mute, zoom).
- Controls: WASD/arrows move. Shift: tap to dash (i-frames, 0.55 s cooldown), hold to run (the Elden Ring pattern). Right-click also dashes. Ctrl/Alt are not used: browsers own Ctrl+W and Alt+D. Left-click or Space slashes. M mutes. Esc/P pauses. Phones: push the stick fully out to run.
- Aiming (desktop): click attacks point at the mouse cursor. Space attacks follow the facing: the cursor may sit anywhere unseen, and aiming at it made Space swings 'look up' (`input.aimScreen()` → `CameraRig.groundPointAt` → intent.aim). The ninja keeps turning toward it through a swing and the stance. Without a cursor (touch, or keyboard-only) attacks follow the move direction, and he can still turn mid-swing. Walking faces the move direction. You move at 70% speed while attacking and 30% in the stance.
- First-time hints: `game/Hints.js` (localStorage) shows the draw-cut tip on wave 2, once ever. The text is in Screens COPY.hints.
- Slow motion only happens when a draw-cut's line splits. Combo slow motion was removed as too frequent.
- Special move (numbers in `tuning.js` PLAYER.drawCut):
  - **Iai draw-cut:** hold slash. After the normal swing the ninja sinks into a stance (`rules/DrawCharge.js`). He can turn to aim but not move, the world slows (Game STANCE_TIME_SCALE), the village darkens (`Village.setGloom`) and `DrawCutLine` shows the path. Release once armed: he blinks up to 7 units (walls stop him). Battle freezes everyone on the line (`Enemy.hold`), and after 0.35 s they all fall together (`Enemy.cutDown`, trolls too), with one ring of steel, shake, punch and slow motion. 4 s cooldown.
  - No whirlwind or spin attack. A full-circle spin was tried (Shift-held, then strike-and-stop) and removed: it kept firing by accident.
  - Special effects: `ChargeAura` (steel sparks pulled into the blade during the stance, a Points mesh on the fine grid). The release sprays Sparks from alternating sides along the path, with rings at both ends (Game.#onDrawCut). The split fires a big ring.
  - `BladeGlow` dims the sword while the draw-cut recharges and flares when it is ready. There is no on-screen timer (simple UI).

## Conventions
- Class-based, small single-purpose classes, dependencies injected, named constants (no magic numbers), comments explain why.
- Put new pure logic in `rules/` with a test; keep Three.js out of it.
- Enemies route with `rules/Navigator.js`. Waypoints are generated at obstacle corners and the visibility graph is built once; Enemy re-plans every 0.25 s. If you add an obstacle in layout.js, the routes follow automatically. A test checks that the stream is only crossed at bridges.
- See-through scenery: figures behind scenery are dimmed too (`FigureShade`, via `setHidden` on Player/Enemy). FigureShade owns material `color` and `emissiveIntensity`, so flashes must use the `emissive` colour. Every figure owns its material copies (`ownMaterials`). `render/SeeThrough.js` fades any occluder (Village.occluders: hall, houses, torii, each bamboo grove, trees) that stands between the camera and the ninja or an enemy, to 45% opacity. Faded objects move to `SEE_THROUGH_LAYER`, which the depth pre-pass skips, so enemies behind them show. Each occluder gets its own material copies. A new tall building must be returned by its builder and added to `occluders`.
- The player is also drawn on top (`ascii.keepOnTop`, HERO_LAYER) as a fallback, so nothing ever hides it.
- Bodies: Battle.#separateBodies spreads overlapping enemies equally, but enemies hold their ground against the ninja: he stops against a body (`ENEMY_SHARE.withNinja` 0). When he shoved them instead, walking or dashing into a troll sent it sliding back like a glitch.
- No aim assist: the slash goes where the ninja faces. Auto-turning toward the nearest enemy was tried and rejected as too easy.
- Performance: pool objects, no allocation per frame, Lambert materials, ≤3 point lights, shadows only on non-touch.

## Visual rules (from user feedback)
- Dark, muted palette. The ninja (player) strictly black/white/grey. Enemies keep their own texture colours with a faint glow.
- Figures in small dense letters (`Z S N # =`), world in big sparse glyphs (`; ~ + < >`), as in the video.
- UI must be SIMPLE: readable by a 5-year-old or a 70-year-old. Use a big title, one big "press to play" line and one short plain sentence of controls. No decoration (no seal, key-cap tables or taglines; those were tried and rejected). Colours: bone `#e9e5dc`, ash `#8d8a84`, serif type. Screens sit on the left over a fade so the ninja stays visible.
- HUD hearts are ASCII art (`Hud.js` HEART), not emoji. The user asked for ASCII everywhere.
- Motion should feel physical: springs on the coat, sleeves and hat, leaning, smooth turning, trees swaying in wind.

## Working with this user
- They dictate by speech-to-text; expect misheard words ("summary" = samurai, "fonts" = phones).
- Discuss and align before big changes; once they say go, execute without check-ins.
- Spend few tokens on verification: run `npm test` only. Do not open the browser to check; the user plays and reports back. No elaborate test harnesses.
- To compare against the video, use ffmpeg (installed). For example, make contact sheets with `-vf "select='not(mod(n\,4))',scale=240:-1,tile=5x3" -fps_mode vfr` (not `-vsync`).
- Shell is Windows (PowerShell 5.1 and Git Bash). PowerShell 5.1 has no `utf8NoBOM`. Files use LF (`.gitattributes`).

## Character models (assets/characters/)
- `ninja.glb`, `goblin.glb`, `troll.glb`. All three use the same 24-bone rig names and `walk`/`run` clips, so the same posing code drives them.
- `ninja-ghost.glb` (6k triangles, made with `--no-texture`) is only the dash afterimages' body. It must come from the same source as ninja.glb, so the skeleton matches.
- All three are slimmed copies (ninja 45k triangles at 1.9 MB, goblin 12k and troll 16k at about 1 MB each) made by `node scripts/decimate-glb.mjs <in> <out> <triangles>` (vertex clustering; keeps skin and animations, drops normal and metal maps). The full-detail downloads live in `assets/source/` (gitignored): ninja-rigged (300k), goblin-rigged, troll-rigged, and ninja-light, an unused unrigged statue of the ninja. Re-run the script there to retune detail.

## Player model (assets/characters/ninja.glb)
- Replaced an earlier samurai model. Loaded in `main.js` with top-level await. If loading fails, it falls back to the procedural HumanoidModel and logs an error.
- `GltfNinjaModel` has the same interface as HumanoidModel.
  - `GaitMixer` blends walk and run by speed (`rules/gait.js`). At rest both fade out and three.js settles the skeleton into its rest pose (the standing pose).
  - three.js writes a bone only when its animated value changes, so `BonePoser.beforeAnimation()` restores the remembered animated pose of hand-turned bones before each update. Otherwise the turns pile up while the pose is constant. A newly turned bone must be passed to the BonePoser.
  - Breathing, the slash (spine twist plus RightArm sweep) and lean are posed on top through `BonePoser.turn`, which rotates in the body's frame, not in the bone's arbitrary local axes.
  - The sword is not a child of the hand bone. It follows the fist each frame, with the blade along the forearm.
  - The sword is `assets/katana/katana.gltf` (Damascus Steel Katana by AtaTan, CC BY 4.0: the credit on the title screen is required, keep it). `render/katana.js` turns it grey, scales it to the procedural sword's length (1.32) and puts the grip at the origin with the blade down -y. It was slimmed from the Sketchfab download: scabbard removed, normal/metal maps dropped, base colour resized to 1024. If it fails to load, the procedural boxes are used.
  - The texture is converted to greyscale at load (`greyscaleTexture.js`). Brightness is set by `GLOW` and `COLOR`.
- Only one ninja can be made per load (ModelFactory clears the asset).
- `MotionSensor` (rules/) is shared by both bodies, for lean, coat and sleeves.
- Not yet checked: frame rate on phones. If it lags, lower `TARGET_ROWS` (quality.js) before cutting more triangles.
