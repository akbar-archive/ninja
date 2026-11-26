# Boss every 5 waves (TODO stage 4)

The user: "use the boss and do the task 4. make movement and damage dramatic... add several attacks for boss...
wave 5 only the boss, wave 10 boss and some goblins and trolls, 15 boss and trolls and goblins, 20 boss, goblins,
trolls, maybe archers... and at some point on 20 or 25 show 2 bosses". Everything not quoted is the builder's *call*.

## Model
**Update (user's later call):** the boss is the Orc (grab3d, CC0, rigged, `assets/characters/orc.glb`) with the
code-built club, and the archer is the Skeleton Warrior (grab3d, CC0). The Azure Oni was dropped and deleted.
The original plan was:

Azure Oni (CC BY 4.0, zgreenwood) is the only boss model that may ship (the other downloads were deleted), but it is
unrigged until the user auto-rigs it in Meshy. Until then the boss is the TODO's fallback: troll.glb at 5 tall (the
ninja is 2.1), tinted crimson, with horns and a club built in code. Swapping the rigged Oni in later is a model-only
change. The credit "Azure Oni by zgreenwood (CC BY 4.0)" goes on the title screen when its model ships, not before.

## Waves (`rules/difficulty.js`)
Every 5th wave is a boss wave; the boss arrives first, the escort after it (pace as for any wave of that number).
With k = wave / 5:
| wave | bosses | goblins | trolls | archers |
|---|---|---|---|---|
| 5 | 1 | 0 | 0 | 0 |
| 10 | 1 | 4 | 1 | 0 |
| 15 | 1 | 5 | 2 | 0 |
| 20 | 1 | 6 | 3 | 2 |
| 25 and on | 2 | 2+k | k-1 | k-2, at most 4 |

## The boss (kind `boss`, `actors/Boss.js`, brain `rules/BossBrain.js`)
- 40 hits. A slash or any power's cut takes 1; a **draw-cut takes 8** (it freezes on the line like everyone, then
  staggers instead of dying). Below half health it is **enraged**: its wind-ups and recoveries run 25% faster, it walks
  faster and glows hotter.
- Walks slowly (2.4) with heavy steps: every stride thuds and shakes the camera a little.
- Four attacks, chosen by distance and cooldown (seeded random among the ready ones). Each one is telegraphed: the
  body glows red as it winds up, and a pose shows which attack is coming.
  - **Club swipe** (close, within 4.2): 0.7 s wind-up, a wide sweep in front (reach 4.8). Its basic attack.
  - **Ground smash** (within 5.5, every 5 s): 1.2 s wind-up with the club overhead, then a shockwave ring races out
    from the impact (14 units/s to 6.5 wide; 9 was too hard). The ring front hits him once as it passes unless he is dashing (dash
    through it) or already beyond it.
  - **Charge** (7 to 18 away, every 7 s): 1.0 s wind-up while a red mist line shows its path (aimed when the wind-up
    starts, so stepping off the line dodges it), then it rushes 16 units at 20/s, hitting him on contact; a wall ends
    it early. Then it is dazed for 1.6 s: the moment to punish it.
  - **Summon** (any range, every 16 s): 1.2 s roar with arms raised, then 3 goblins burst from the ground around it
    (none while 12 enemies are alive).
- Drama:
  - Arrival: a roar, a big ring and a shake; the wave banner says "Wave 5 · The Oni".
  - Hits on it: a short hit-stop and a flash, and the bar drops with a pale trail that catches up.
  - Its blows: a bigger shake and hit-stop than a goblin's.
  - Its death: slow motion, the biggest ring, a long shake, a deep boom, and a huge cloud of dust from its halves.
- Health bar (`ui/BossBar.js`): top centre, the name in big plain letters over an ASCII bar
  `[##########======.......]` (`#` health, `=` just lost, `.` gone). Two bosses: two bars.
- Mini map: crimson `O`. Phantom Dash treats it like a troll (II cuts it).

## Code shape (calls)
- Enemy and Boss both report what happens to them through `takeMoment(out)` ('slam', 'shot', 'shockwave',
  'chargeAim', 'charge', 'summon', 'step', 'roar'), replacing takeSlam/takeShot, so Battle has one loop for every kind.
- `rules/Shockwave.js`: an expanding ring that strikes a point once as its front passes.
- `GltfCreatureModel` delegates posing to a pose per look (chop, archer with its bow, boss with horns and club;
  `render/creaturePoses.js`), the third kind of pose being the reason to split it. `setWarning(amount)` glows red.
- ImpactRings `burst` takes an optional duration, so the shockwave's ring travels as fast as its hit.

## Not in scope
The rigged Oni model itself (the user's Meshy step), boss music, a boss intro cutscene.
