# 3D model export

Open **Settings → Family Explorer & Solver → Export 3D model**. In standalone Explorer use **Settings → Export 3D model**. Finish turns and playback first. The exports share the width and spacing inputs but capture different objects.

Windows uses **Save**. Android uses **Save or share**. The browser labels these actions **Download**. Leave the extension in place. During a large native transfer, use **Cancel** in the preparation status or dismiss the system picker. Wait for **File saved** before opening the destination. The Android sharing message only confirms that the chooser opened. A failed save can be retried without changing the cube.

**Copy packing reference** gives the source family and line. It identifies the starting packing even when a GLB captures a turned view. For exact in-progress positions use **Backup & restore**.

| Browser button | Source | Width in the editor | Layout |
| --- | --- | --- | --- |
| **Download Family Explorer GLB** | The loaded central Family Explorer cube, even when invoked from another screen | 0.1–10,000 mm, default 60 | Assembled cube or **Spread pieces on floor (3D printing)** |
| **Download printable cube (.3mf)** | The current game, central family cube, selected Solver endpoint or active standalone catalog cube | 54–90 mm, default 60 | 27 mechanical parts on a build plate |

**Part spacing** accepts 0–1,000 mm and defaults to 5 mm. It controls gaps between objects in the spread GLB or on the 3MF plate. It has no effect on assembled width or mechanical clearance. Neither format captures camera orbit, labels, grid lines, guides, shader effects or display transparency.

## Family Explorer display model

1. Open [Family Explorer](EXPLORER.md), load the desired packing and arrange the cube. Use [Lock Shapes](RetainedShapes.md) before turning to retain the starter's cuts. Wait for pending geometry. If preparation fails, retry graphics before exporting.
2. Choose the nominal width of the three-cell grid. The assembled GLB uses glTF metres and centers the grid at the origin. Gaps and rounded surfaces can reduce the actual bounds.
3. Choose the layout and save. The spread option rotates each group to a supporting surface, puts its lowest point at Y = 0 and arranges the groups in rows. Disconnected fragments of the same physical piece stay together.
4. Check the filename against the starter. Family and line refer to the loaded **source**. The exported cells reflect the current position after turns, which may have a different **Detected** record or none at all.

The glTF 2.0 binary contains triangle positions, normalized normals, linear vertex colors and an opaque nonmetallic material. Named objects group primitives by physical piece ID. Extras are named by cell. Metadata records layout, scale, cells, provenance, assembly and appearance. Selecting the spread layout preserves the display surfaces. Check for disconnected or touching solids, thin walls and any need for welding or supports before using them in manufacturing.

## Turning cube for printing

Choose the board before selecting the 3MF button.

| Screen | What gets captured |
| --- | --- |
| Stack It Up Game or Free Placement Game | The visible game's stack and active geometry. Active cubies take precedence at overlaps. Empty cells use a neutral color. Placement ghosts are omitted. |
| Family Explorer | The working central cube, including the current arrangement of the six sets |
| A to B Solver | **Change cube** selects Start or Target. The narrow-screen tabs update this same selection. The Bluetooth **Turns** switch is independent. |
| Standalone catalog | The active Target or Scrambled cube. Show a catalog cube first. |

For a single-color family puzzle, try **Angular (Tengen)** and whole tetracubes. A join within a piece has a narrow turning seam, while bevels separate different pieces. For a turned version of the initial design, lock the starter's shapes first.

Open the 3MF in a slicer. Expect **one shaft core, six centers, twelve edges and eight corners**. Open the file as a ZIP to read `Metadata/assembly.txt` or `Metadata/assembly.html`. The assembly map gives the face directions for the original plate's +X, +Y and +Z. The HTML guide loads the reference illustration externally. The text guide works offline.

The kit design calls for six M3 × 12 mm socket-head screws, an M3 tap and removable supports for overhangs. **Physical fit remains unverified.** Inspect the plate, material assignments, small features and any cells flagged for internal support before printing.

The exporter fits the cut surfaces to the requested width with 1 mm between neighboring cubie boxes. It trims the inside of each cubie perpendicular to the direction from the core, stitches the surface to the captured foot and cuts screw access through the centers. The 60 mm design has an approximately 8.5 mm diameter corner neck. A disconnected glyph or deep recess can leave too little material for a closed mounting ring. The fallback resamples the triangle volume and adds support inside the cubie. The assembly guide identifies affected cells.

## Implementation and checks

- [Shared settings](../web/ui/shared-settings.js) routes the game and Explorer requests. [Explorer views](../web/explorer/views.js) selects the print source. [The family controller](../web/explorer/spatial-family-controller.js) owns GLB availability, source IDs and filename.
- [Model export](../web/explorer/model-export.js) writes GLB directly, using [print layout](../web/explorer/print-layout.js) for the spread option. [Mesh assembly](../web/explorer/exploration-mesh.js) supplies ownership during construction. [Geometry preparation](../web/workers/geometry-preparation.js) copies export arrays on demand so the rendering cache remains attached. Changing or failed geometry is rejected.
- [Print capture](../web/explorer/print-kit/snapshot.js) copies settled surfaces. [The menu](../web/explorer/print-kit/menu.js) dispatches to a [worker](../web/explorer/print-kit/worker.js) when available. [The model builder](../web/explorer/print-kit/model.js) constructs the kit and guides, and [the archive writer](../web/explorer/print-kit/archive.js) packages them. The [local mechanism](../web/vendor/cube-mechanism/design.js) adapts the shaft and captured feet from Zeng et al. See [design attribution and license](../web/vendor/cube-mechanism/SOURCE.md) and the [published schematic](https://doi.org/10.1186/s10033-018-0269-7).

After a [build](DEVELOPMENT.md), run the following checks.

```powershell
node tests/model-export.mjs
node tests/explorer-worker-smoke.mjs
node tests/printable-cube.mjs
```

They cover the GLB container, ownership, layouts, worker transfer and turn/undo round trips, plus 3MF geometry and packaging. Record slicer and mechanical results separately.
