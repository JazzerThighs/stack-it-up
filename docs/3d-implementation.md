# 3D catalog and migration notes

The shared catalog, spatial queue, v2 Explorer and indexed data pipeline are implemented. This page preserves the technical decisions and identifies the rules that superseded the original migration. See [Gameplay](GAMEPLAY_RULES.md) for player behavior and the [implementation plan](IMPLEMENTATION_PLAN.md) for validation still to do.

## Catalog and spawn inventories

[data/pieces.json](../data/pieces.json) defines nine stable IDs. Zero means empty. [generate-pieces.mjs](../tools/generate-pieces.mjs) emits [Rust](../crates/puzzle-core/src/pieces.rs) and [JavaScript](../web/engine/pieces.js) definitions containing seeds, masks under proper rotations, surface subsets, compositions and maximum inventory. Use `npm run catalog:generate` after edits and `npm run catalog:check` to verify freshness.

The table distinguishes physical placements anywhere in the grid from the **normal Stack It Up starting inventory**. The latter covers the maximum needed of each cell type across eligible placements. It can exceed the four cells that lock.

| ID | Piece | All masks | Non-core masks | Centers | Edges | Corners | Normal active cubies |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | O | 36 | 24 | 1 | 2 | 1 | 4 |
| 2 | T | 72 | 48 | 1 | 3 | 2 | 6 |
| 3 | L | 144 | 120 | 1 | 2 | 2 | 5 |
| 4 | J | 144 | 120 | 1 | 2 | 2 | 5 |
| 5 | S | 72 | 48 | 1 | 2 | 1 | 4 |
| 6 | Z | 72 | 48 | 1 | 2 | 1 | 4 |
| 7 | B, Branch | 64 | 32 | 2 | 3 | 1 | 6 |
| 8 | D, Right Screw | 96 | 48 | 2 | 2 | 1 | 5 |
| 9 | F, Left Screw | 96 | 48 | 2 | 2 | 1 | 5 |

For planar pieces [tables.rs](../crates/puzzle-core/src/engine/tables.rs) uses oriented face placements for normal play. Unrestricted J and L have the same geometric masks, as do S and Z. Their facebound labels remain distinct. The two screw masks remain distinct under proper rotations. B, D and F in a piece list are shape codes. In a turn sequence they are face names.

[Queue choices](../web/engine/queue-pieces.js) 10 (J/L, five active cubies) and 11 (S/Z, four) take the union of their constituents. They have no additional geometric entries. Free Placement draws only IDs 1–9 and moves an entire four-cell mask.

## What changed after the original milestones

| Milestone | Current implementation |
| --- | --- |
| Shared definitions | One generated catalog supplies the engine, browser detection and Free Placement. Catalog masks include the core. Normal spawn inventories use the placement tables. |
| Spatial gameplay | Queue, Hold and choices accept Branch and both screws. Crowded boards can offer core fits for these pieces too. Same-face and spatial alternatives share numbered choices. Modern reconstruction can require queue choices and/or original shapes. |
| Spatial Explorer | All collections use [tetracubes-v2](../data/README.md). Classic excludes spatial pieces from that database. Line 50152 in family 562 is the official reference. Historic planar-only line IDs have no automatic translation. |
| Performance | The worker reuses a selection buffer and compiles bag and family predicates. Full family records load on demand. Connected packing views use independent geometry preparation workers. Data assets live in a single versioned release directory. |

The original spatial queue added native save v5. Later versions added shape-rule semantics, queue aliases, plane gravity and fragment origins. [ABI.md](ABI.md) records the exact format boundaries. Older application notes referring to a six-letter queue, surface-only screw fallback or v5 as the latest reader apply to earlier versions.

## Packing identity and colors

The catalog measures composition in corners, edges, centers and core. The generated surface inventory instead uses centers, edges and corners. [cubie-descriptor.js](../web/explorer/cubie-descriptor.js) packs center positions and counts for family constraints. The last descriptor in a family invariant represents extras.

[Family presentation](../web/explorer/presentation.js) aligns family 562 to the official reference and retains an official color mapping for compatibility. The live picker exposes Canonical Colors and Multicolor. An official-family filter changes membership. It does not select a third palette. See [Explorer and Solver](EXPLORER.md) for detection, transition branches and locks.

## Evidence

After a build, use `node tests/piece-catalog.mjs`, `node tests/packing-data.mjs`, `node tests/packing-performance.mjs`, `node tests/official-presentation.mjs` and `node tests/spatial-rendering.mjs`. Native cases include [spatial queue](../tests/spatial_queue.rs), [free choices and layers](../tests/free_queue_planes.rs), [core choices](../tests/core_choices.rs) and [reconstruction](../tests/reconstruction_shapes.rs).

During the index migration, local Node scans fell from roughly 3,419 to 21 ms for the default query, 1,836 to 22 ms for a Branch count and 1,703 to 31 ms for a core-type query. Random-pair selection including decode fell from 3,458 to 214 ms. Those measurements describe the earlier optimization on one PC. Use the [browser benchmark](performance/BROWSER_BENCHMARK.md) for a new measurement and report the build and device.
