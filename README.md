# ASCII Ninja

A survival game in the browser. A ninja with a katana defends a moonlit village in old Japan against waves of goblins and trolls. The whole 3D world is drawn in coloured ASCII letters.

Every two waves the game gets harder: more enemies, moving faster and attacking quicker. Survive as long as you can.

## Play

```sh
npm run serve
```

Then open http://localhost:5173.

The server also listens on your local network, so a phone on the same Wi-Fi can play at `http://<your PC's IP>:5173`.

No install or build step is needed, and there are no npm dependencies. Three.js is included in `vendor/`.

## Controls

| Action | Keyboard and mouse | Phone |
| --- | --- | --- |
| Move | WASD or arrow keys | Left stick |
| Run | Hold Shift | Push the stick all the way |
| Dash (dodge) | Tap Shift, or right-click | DASH button |
| Slash | Left-click or Space | SLASH button |
| Iai draw-cut | Hold slash, then let go | Hold SLASH, then let go |
| Pause | Esc or P | |
| Mute | M | |

**The draw-cut:** hold slash and the ninja sinks into a stance while the world slows. Let go and he blinks forward up to 7 units. Every enemy on that line falls at once, trolls included. It needs 4 seconds to recharge, and the sword glows when it is ready.

**The enemies:**

- **Goblins** are small and quick, and one hit kills them.
- **Trolls** are huge and slow and take three hits. Watch for the two-handed smash: they raise both fists overhead before it comes down.

## Development

```sh
npm test
```

Tests use the built-in `node:test` runner and cover all the game rules in `src/rules/`.

How the code is organised (renderer, models, world, and the rules behind each design choice) is described in [CLAUDE.md](CLAUDE.md).

## Credits

3D models:

- [Damascus Steel Katana](https://sketchfab.com/3d-models/damascus-steel-katana-8a5a61d8876d4e85b6b776af2565da88) by [AtaTan](https://sketchfab.com/AtaTan), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). This version was slimmed for the game: the scabbard was removed and the textures were reduced and turned grey.
- [Ninja](https://grab3d.com/models/characters/ninja/) from grab3d
- [Bridge Troll](https://grab3d.com/models/characters/troll/) from grab3d
- [Goblin Tinkerer](https://grab3d.com/models/characters/goblin/) from grab3d

The character models were reduced in detail for the game with `scripts/decimate-glb.mjs`.

Built with [Three.js](https://threejs.org/).
