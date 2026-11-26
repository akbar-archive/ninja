# Boss model download (original)

Only a model whose license allows reuse can ship: the game is public on GitHub Pages.

| Folder | Name | Link | Author | License | Rig / animations |
|---|---|---|---|---|---|
| 1-azure-oni | Azure Oni | https://sketchfab.com/3d-models/azure-oni-f0626506fe4146518d72341b84913eda | zgreenwood (made with Meshy AI) | CC BY 4.0 (credit "Azure Oni by zgreenwood") | none yet (static, 327k triangles, one 27 MB texture) |

Plan: rig it in Meshy (Animate / auto-rig, humanoid, with walk and run: the same 24-bone rig as goblin.glb and
troll.glb), download the GLB into this folder, then slim it to about 30k triangles with
`node scripts/decimate-glb.mjs <in> assets/characters/oni.glb 30000`. Until then the boss is the troll model,
bigger, crimson, with horns and a club built in code.
