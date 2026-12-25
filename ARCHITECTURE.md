# Architecture

TypeScript, WebGL2, esbuild. No runtime dependencies.

## Why not Phaser
The brief suggested Phaser 3 "or a more suitable stack". Phaser draws flat sprites sorted by hand. Here the world is real 3D geometry seen by one fixed 2:1 camera and rendered at pixel-art resolution, then scaled up by a whole number. That gives per-pixel depth sorting, one consistent scale and light direction, real shadows, smooth turning in every direction and clothing that is simply part of the mesh. The trade-off is that we maintain the renderer. (The first build was also made in a workspace that could not download packages; the reasons above are why it should stay.)

There are therefore no image sprite sheets: textures are painted in code at load into a 52-layer texture array, which is the atlas.

## Layout
| Path | Responsibility |
|---|---|
| `src/core` | Math, seeded random numbers, noise |
| `src/data` | Floor plans, neighborhood layout, texture layer names, items and loot, jobs, traits, skills, presets, recipes and building plans |
| `src/art` | Textures, furniture, trees, vehicles, the human mesh |
| `src/render` | GL wrappers, mesh builder, shaders, frame graph |
| `src/world` | World assembly, buildings, collision and sight, interactions, sky and weather |
| `src/entities` | Player, zombies (AI and pose), skeleton solver, survivor animation |
| `src/systems` | Body, inventory, skills, making (crafting, placing, boards, fires, foraging), blood and dropped items |
| `src/game/session.ts` | One life: connects body, belongings, combat, horde and saving |
| `src/input`, `src/ui`, `src/audio`, `src/save` | As named |
| `src/main.ts` | Game states and the frame loop |

The simulation never imports the renderer's GL objects. `new World(null, seed)` runs headless, which is how the tests work and how a server could later.

## Frame
1. Sun shadow map. 2. World at art resolution into colour, normal/class and depth. 3. Glass. 4. Post: occlusion, outlines, fog, rain, lamp glow, grading. 5. Whole-number upscale, with the sub-pixel camera remainder applied so scrolling is smooth.

Chunks are 16 m and culled per view. All chunks are built at load; streaming is Phase 4.

## Zombies
- `world/nav.ts` holds a half-metre grid. A flow field (Dial's algorithm, about 2.5 ms) is computed per destination and shared, so a crowd chasing one survivor needs one field. At most one new field per frame for anything not already chasing.
- Doors, windows and low fences are *portals*: passable at a price that depends on their state. Call `world.changed()` whenever an opening changes, or paths go stale.
- Beyond 34 m a zombie updates about three times a second without collision or animation.
- 200 zombies cost about 1.9 ms per frame on the build machine; 60 on screen draw about 520k triangles including shadows.

## Items and loot
`data/items.ts` holds definitions, icon drawing programs and loot tables. A container's contents come from the world seed and its id on first look, and are saved only once touched. Append furniture to plans rather than inserting it, because container ids follow list order.

## Building and furniture
- `world/built.ts` owns everything the survivor puts up. Edge pieces sit on the metre grid like house walls, so sight, collision and paths treat them the same. Each registers a *gap* with `world.addGap`: how to price it, how to pass it, how it takes damage.
- Still pieces share one mesh. Doors, fires, barrels and anything hit in the last few seconds live in a second, small mesh, so a siege does not rebuild a whole base every frame.
- Furniture is a list of `Piece`s per house, drawn in its own mesh. Only pieces that moved or are gone are saved. A piece's container keeps its id wherever it stands.
- After changing what can be walked on, call `world.rebake(x0, z0, x1, z1)` for that area.

## People
Jobs and traits only add skill levels and set fields on `Mods`. To add a trait that does something new, add a field to `Mods` and read it where it matters.

## Conventions
- 1 unit is 1 metre, y up, +x runs down-right on screen, +z down-left. Yaw 0 faces +z.
- House walls lie on whole-metre lines; the sight grid depends on it.
- Entity ids such as `h2.w4` come from list order in the plan. **Append** doors and windows to a plan; do not reorder them, or old saves will point at the wrong ones.
- Props authored in `art/` face +z with their origin at the bottom centre.

## Saves
`SaveGame` carries `version`. To change the format, bump `SAVE_VERSION` and add `migrations[old]`. Never edit an existing migration.

## Adding a house
Add a plan to `data/plans.ts` and an entry to `HOUSES`. `npm test` fails if any room cannot be reached, a switch is missing, or an outside door is blocked.
