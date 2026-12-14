# Retained shapes and piece identity

A retained shape stores which original surface segment belongs to each cubie and how that segment has turned. Internal caps are hidden when neighboring segments rejoin. Changing a palette or a display model leaves the puzzle state intact. See [Explorer and Solver](EXPLORER.md) for the controls in context.

## Family Explorer locks

Start with a recognized, filter-admitted packing and wait for geometry preparation. The first lock captures a starter and pins navigation to its family.

| Control | What it preserves | What can still change |
| --- | --- | --- |
| **Lock Shapes** | Cut geometry and orientation from the matched starter | Positions, detected shapes and destination colors |
| **Lock Colors** | Visible color assignments by physical piece ID | Detected shapes and their freshly assembled geometry |
| Both | Starter geometry and captured color assignments | Turns and recognition |
| **Explode → Lock current shape** | One set's shape as a constraint on repacking | Its position and orientation, subject to other set constraints |

With a family lock, navigation maps physical sets, begins at the captured starter and constructs a verified sequence to the selected destination. The finished destination becomes the new Reset and Undo boundary. The original cuts still come from the starter. Filter resets leave the family pinned. Changing color assignment while colors are locked takes effect after unlocking. Palette edits can still change the displayed swatches.

Adding Lock Colors preserves existing shape provenance. Adding Lock Shapes requires a matched packing and captures its current orientation while retaining the color lock. Unlocking one keeps the other. Releasing the last restores the configured assembly and allows other families. Leaving family mode for practice or catalog, or starting Demo, releases the family locks. Merely hiding the integrated Explorer behind a game screen can retain its mounted session.

## Games and Solver

- **Stack It Up** tracks the placed source shape, each surviving cell's original index and its rotation. Clears remove segments. Gravity transports the survivors. Released cells carry their provenance back to the stack. The Active, Reconstructed and Stack profiles determine how those groups appear. Undo tracks visual history alongside native history, including rollover.
- **Free Placement** captures the piece pose on manual placement. The native result maps post-gravity cells to pre-resolution indices. The controller uses that map to carry retained segments and pattern coordinates into the settled board.
- **Solver** can display retained Start geometry from the loaded source. Target has a separate profile. Matching compares physical set membership up to rotation, regardless of segment orientation.

A **Reset view** changes the camera. Puzzle **Reset** uses the session checkpoint. The Stack It Up save contains native state. Reloading establishes a new visual baseline from the stack and released cells, so earlier cuts and undo history cannot be inferred from a share string.

## Maintenance and checks

[CubeSession](../web/explorer/cube-session.js) owns initial cells, checkpoints and recoloring. [Family controls](../web/explorer/spatial-family-controller.js) rebase origins when capturing shapes. [Retained Explorer pieces](../web/explorer/retained-pieces.js), [stack provenance](../web/engine/stack-shapes.js) and [the stack renderer](../web/render/retained-stack.js) use that information. Keep origin, solid orientation and coverage data through worker transfers.

After a build, exercise both locks together and separately, replay, manual turns, undo and a profile change.

```powershell
node tests/family-lock.mjs
node tests/explorer-explode.mjs
node tests/retained-pieces.mjs
node tests/retained-stack.mjs
node tests/retained-stack-engine.mjs
node tests/free-placement.mjs
node tests/explorer-worker-smoke.mjs
node tests/explorer-smoke.mjs
```
