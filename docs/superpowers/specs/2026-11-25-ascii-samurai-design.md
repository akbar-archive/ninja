# ASCII Samurai: Design

Date: 2026-11-25
Reference: `ninja-game.mp4` in the project root (17 s demo clip, must never be deleted).

## 1. Intent

A small, polished browser survival game. One samurai stands in a moonlit village and fights off waves of enemies that come from every direction. The whole world is drawn as **colored ASCII characters**, matching the look of the demo video.

The owner's bar: **"a 5-year-old and a 70-year-old grandma can play it."** It should feel professional and calm, not cluttered. Any visual or mechanic that needs explaining is a design failure.

## 2. The look (from the demo video)

- A real-time 3D scene, post-processed so every screen cell becomes one character. Character density follows brightness (dark ground → `. : ; + < >`, bright objects → `# S N H @`). Each character keeps the color of the pixels under it.
- Night palette: near-black background, lavender/grey ground characters, warm orange glowing windows, purple fence and window bars, teal tree foliage, pale white samurai, pale pink katana, orange sparks.
- Scene: a long temple hall with arched glowing windows and a pitched roof, a purple fence with lantern caps along the courtyard, one or two trees, stone lanterns. Seen from a high three-quarter angle.
- The camera starts wide on the village and glides in close to the samurai, as in the video.

## 3. Goals

1. **Look:** colored ASCII rendering of a 3D scene, recognizably the style of the demo video.
2. **Gameplay:** endless survival. Waves come at the samurai from 360°. No levels, no menus beyond start and game over.
3. **Two enemy kinds:**
   - **Red soldier:** dies in **1 hit**. Walks steadily, winds up a visible sword swing when close.
   - **Crazy dog:** dies in **2 hits**. Faster, lunges/bites when close. Flashes when hit the first time so the player sees it needs one more.
4. **Platforms:** desktop (keyboard and mouse) and phones/tablets (touch). One codebase.
5. **Screen:** designed for 16:9 landscape. Portrait phones still work (the view adapts), with a gentle "rotate your phone for the best view" hint that never blocks play.
6. **Performance:** steady 60 fps on a mid-range phone, no hitches during waves.
7. **Code quality:** clean, class-based, small single-purpose modules, no spaghetti. Pure logic covered by tests.

## 4. Non-goals (for now)

- Levels, stages, story, bosses, upgrades, shop, multiple weapons.
- Custom 3D models or modeling tools. Every object is built in code from simple shapes (boxes, cylinders, cones, spheres).
- Accounts, online leaderboards, a backend.
- Sound is optional. If added, it must have a mute button and be off-by-default friendly.

## 5. Anti-goals (failure even if it "works")

- Hard to understand: a first-time player who doesn't know what to do within 5 seconds.
- Frustrating: dying without seeing what hit you, or enemies spawning on top of the player.
- "AI slop" look: generic gradients, random emoji, clutter, inconsistent fonts or colors, placeholder text.
- Stutter or lag, especially on phones.
- Tiny touch targets or text you have to squint at.

## 6. Player experience

### Flow

1. **Landing:** the page opens on the village with the samurai standing in it, idle (slight breathing, hat and robe visible). A large, calm title, **ASCII SAMURAI**, and one line: "Press any key" (desktop) or "Tap to start" (touch).
2. **Play:** the camera glides from wide to the play distance, "WAVE 1" appears briefly, enemies enter.
3. **Between waves:** a short calm break (about 2 s), then a big "WAVE N" banner.
4. **Game over:** the samurai falls. A simple panel shows the waves survived and enemies defeated, with one big button: **Play again** (also Enter/Space/R, or tap). Restart is instant, with no reload.

### Controls

| Action | Desktop | Touch |
|---|---|---|
| Move | WASD or arrow keys | Virtual joystick, appears wherever the left thumb touches the left half of the screen |
| Slash | Space, or left mouse click | One large slash button, bottom-right |
| Zoom (optional) | Mouse wheel | Not needed |

Movement directions are screen-relative (up on the keyboard or joystick = up on screen).

### Making it easy for everyone

- **One attack button.** No combos, no blocking, no stamina.
- **Aim assist:** pressing slash turns the samurai toward the nearest enemy within reach. Young kids won't have to aim.
- **Wide, forgiving slash arc** with a clearly visible swing trail.
- **Enemies telegraph:** a soldier visibly raises its sword and a dog crouches before lunging, leaving time to react.
- **Generous health:** 5 hearts. After taking a hit the samurai blinks and can't be hit again for about 1 s.
- **Clear feedback:** spark burst and a tiny screen shake on every hit, plus a short freeze frame on a kill.
- **No reading required:** hearts and the wave number are the only HUD. Big, high-contrast, in the ASCII/monospace style.
- **Pause automatically** when the tab is hidden or the phone is rotated mid-game. A visible pause button on touch.
- **Fair spawns:** enemies appear at the courtyard edges, never within a minimum distance of the player.

### Waves

The first waves follow the owner's example, then grow. "S" = soldier, "D" = dog.

| Wave | Count | Mix |
|---|---|---|
| 1 | 3 | 3 S |
| 2 | 4 | 3 S, 1 D |
| 3 | 3 | 1 S, 2 D (a "dog" breather) |
| 4 | 5 | 3 S, 2 D |
| 5 | 6 | 3 S, 3 D |
| 6 | 2 | 2 D (a short breather) |
| 7+ | grows by about 1 per wave, capped at about 12 alive at once | roughly half and half |

A new wave starts only when the current one is fully cleared. Enemies in a wave arrive spread over a few seconds from random directions, not all at once.

### Starting tuning (builder may adjust after playtesting)

| Thing | Value |
|---|---|
| Player speed | ~5.5 units/s (slower while slashing) |
| Player health | 5 hearts, ~1 s invulnerability after a hit |
| Slash | ~0.3 s, reach ~2.6 units, arc ~200° |
| Soldier | speed ~2.6, 1 hit, ~0.6 s visible wind-up |
| Dog | speed ~4, 2 hits, ~0.5 s crouch then lunge |
| Courtyard | ~36 × 30 units |

## 7. Constraints

- Runs in modern browsers (Chrome, Edge, Safari, Firefox; iOS Safari and Android Chrome included).
- Three.js for 3D (pinned version). Plain JavaScript ES modules. No heavy framework.
- Static files only, deployable to any static host.
- 16:9 is the primary layout. HUD and touch controls respect safe areas (notches).

## 8. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Simple 3D shapes in code + ASCII post-process shader** | Matches the video's depth, lighting, glow and camera zoom. A bit more GPU work, kept cheap by rendering the scene at cell resolution. | **Chosen by the owner** |
| B. Pure 2D: draw characters straight onto a text grid | Very light and simple, but flat. Loses lighting, depth and the zoom, so it doesn't look like the video. | Rejected |
| C. Imported 3D models | Higher detail, but needs assets and modeling work the owner explicitly doesn't want. | Rejected |

### How the ASCII filter works (decided)

1. Render the 3D scene into a small off-screen image about the size of the character grid (columns × rows, with light supersampling).
2. A full-screen shader picks a character for each cell from a pre-drawn glyph strip, by brightness, and tints it with the cell's color.

This keeps the expensive 3D pass tiny, which is the main performance lever.

## 9. Performance requirements

- Cap device pixel ratio (about 2). Character cell size scales with screen size so phones aren't drawing an absurd number of cells.
- Very few dynamic lights. Glowing windows and lanterns use unlit/emissive materials instead of real lights.
- Shadows: one small shadow map at most, switched off on low-end/touch devices if it costs frames.
- Share geometries and materials across all enemies. Pool enemies and spark particles, with no per-frame allocation in the game loop.
- A fixed or clamped timestep so a slow frame never makes enemies teleport.

## 10. Code quality requirements

- Follow the owner's global coding standards: class-based, single responsibility, dependencies passed in, no hidden globals, named constants instead of magic numbers.
- Clear separation: rendering (scene, ASCII filter, camera), input (keyboard, mouse, touch behind one input interface), game rules (waves, combat, health), UI (HUD and overlays in plain DOM/CSS).
- Pure game logic (wave schedule, hit/arc checks, collision push-out, enemy hit counting) must be testable without a browser, with unit tests (Node's built-in test runner).
- The current `index.html` and `src/` / `tests/` files are an unreviewed early draft. The builder may reuse, rewrite or delete them freely. **Never delete `ninja-game.mp4`.**

## 11. Calls made by Claude (owner may override)

- **Camera:** follows the samurai at a fixed high three-quarter angle. The play distance always keeps a circle of at least ~8 units around the samurai on screen, well beyond any enemy's attack reach, so nothing can hit the player from off screen. Enemies still approaching from outside the view get a small, subtle arrow at the screen edge pointing at them.
- **Hearts:** clearing a wave restores 1 heart, up to the 5-heart maximum. This keeps beginners in the game longer.
- **Three.js loading:** a pinned copy kept in the repo (e.g. `vendor/three.module.js`) and loaded through an import map. No build step and no dependency on a CDN at runtime.

## 12. Left to the builder

- Exact file and class layout, within the quality rules above.
- Exact colors, cell sizes and tuning numbers, guided by the video and playtesting.
- Shapes and animation details of the samurai, soldier and dog (simple primitives).
- Whether to add sound (it must be mutable).
- How to serve it locally (any static server) and how to verify it in a browser.
