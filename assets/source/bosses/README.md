# Boss model downloads (originals, not in git)

Checked 2026-11-26. Only a model with a clear license that allows reuse can ship: the game is public on GitHub Pages.

| Folder | Name | Link | Author | License | Rig / animations | Verdict |
|---|---|---|---|---|---|---|
| 1-azure-oni | Azure Oni | https://sketchfab.com/3d-models/azure-oni-f0626506fe4146518d72341b84913eda | zgreenwood (made with Meshy AI) | CC BY 4.0 | none (static, 327k triangles, one 27 MB texture) | **Use**, after auto-rigging it in Meshy (same 24-bone rig and walk/run as goblin.glb and troll.glb) |
| 2-oni-character | Oni character 3D Animated Model | https://rigmodels.com/model.php?view=Oni_character-3d-model__9c3c7101b8f2497ba5f9446b94563710 | not named | none stated | 176 bones, A-pose only | Do not ship (no license) |
| 3-demogorgon | Demogorgon 3D Model | https://rigmodels.com/model.php?view=Demogorgon-3d-model__a40250597e6b46a4b31e9771eeb3e96f | not named | none stated | none | Do not ship (no license; the Stranger Things creature) |
| 4-oni-samurai | Oni Samurai 3D Animated Model | https://rigmodels.com/model.php?view=Oni_Samurai-3d-model__11604695b85949239069d3c5f4d221f0 | not named | none stated | 69 bones; Walk, Run, Idle, Slash1-3, QuickDraw, Stance | Do not ship: it is a paid asset on FAB, re-uploaded for free |
| 5-oni-musashi | Oni Musashi Miyamoto - Textured and Rigged | https://sketchfab.com/3d-models/oni-musashi-miyamoto-textured-and-rigged-078f9e256aaa4182a0bdc516295ce2e1 | Light.k | CC BY 4.0 (fan model) | 1401 bones, no animations, 152 MB | Do not ship: Capcom's Onimusha character |

Plan: rig 1-azure-oni in Meshy (Animate / auto-rig, humanoid, with walk and run), download the GLB, then slim it to
about 30k triangles with `node scripts/decimate-glb.mjs <in> assets/characters/oni.glb 30000`.
