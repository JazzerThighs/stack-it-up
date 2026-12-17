# Playing the two games

[Stack It Up](../README.md) has two independent game boards. Both use a 3×3×3 grid, a preview queue, Hold, and the same plane-clear and gravity routines. Switching screens keeps the current games in memory. The games share appearance and layout preferences.

| Question | Stack It Up Game | Free Placement Game |
| --- | --- | --- |
| What moves? | A layer turn moves active cubies and released groups relative to the stack. | A drag or axis button rotates or translates the complete four-cell piece. |
| When does a piece lock? | One valid assembly locks automatically. Select among several valid assemblies. Crowded boards can trigger automatic placements or a core selector. | Press **Place piece** when the ghost fits. Releasing the drag commits only the pose. |
| What happens when a piece cannot spawn? | The engine checks alternate placements, including the core, before top-out. | The game tries one automatic Hold swap. If the replacement also fails, play ends. |
| What is saved? | Local game state, plus an optional text export. Reload begins a new undo history. | Board, placements, clears, snapped pose, Hold, queue, randomizer and rules. |
| What does the HUD track? | Score, pieces and planes cleared | Pieces placed and planes cleared |

## Default rules

These are the authored choices in [startup-defaults.js](../web/ui/startup-defaults.js) for a fresh session. A saved game or device preference can change them. **Game rules** contains separate sections for each game.

| Setting | Stack It Up | Free Placement |
| --- | --- | --- |
| Queue | Shuffled bag of O, T, L, J, S, Z, Branch and both screws. Free choices start off. | Shuffled bag of the same nine pieces |
| Face clears | Full | Full |
| Interior slice clears | Full and ring | Full |
| Gravity | After a clear, toward the last eligible plane. Whole layers move at most one cell per event. Interior clears do not set the gravity plane. | Off |
| Released groups | One attempt per cleared plane, equal chances among eligible groups of sizes 1–4. Require connection and queue-enabled shapes. | The placed stack stays placed until clears or gravity move it. |
| Debug | **For Science** and choose-next start off. | Manual placement is part of normal play. |

## Stack It Up Game

### Build and place

1. Check **Build** for the requested shape. Drag a sticker to turn a layer. Right-drag or drag outside to look around. **Split Stack** shows the active cubies separately. Pink overlap indicators in **Facemaps** help locate occupied cells.
2. Use **U D F B L R** for faces and **M E S** for middle slices. M turns like L, E like D and S like F. Shift reverses a keyboard turn. **Wide turns** or Shift-drag on an outer face moves two layers. Slices and wide turns move centers relative to the stack.
3. Bring four active cubies into a legal shape. You can cross occupied cells during a turn. At lock, the four selected cells and any released groups must fit without overlap. Unused active cubies disappear.
4. If several fits are available, hover or focus a face button or placement thumbnail to preview its four cells. Select the placement to lock it. This works for same-face alternatives, spatial pieces and the two free choices. Each placement scores **100** points and each cleared plane adds **500**.

The next-game pool accepts any nonempty subset of 11 options. **J/L** accepts either J or L and **S/Z** accepts either S or Z. The resolved letter supplies the placed color. The game remembers a free origin when applying original-shape reconstruction. See the [catalog and inventory table](3d-implementation.md) for why a Build request can start with more than four cubies.

### Spawning on a crowded board

The engine counts distinct four-cell fits against the stack. A sole unobstructed fit can place automatically once reconstruction is ready. The resulting clear, gravity and spawn sequence can place multiple pieces before control returns.

Ordinary planar pieces assemble on a face. Branch and the screws use non-core spatial placements. The engine favors spread-out inventories in empty cells, permits temporary stack overlap when needed and avoids spawning into released cubies. A gap that cannot accommodate a normal inventory may still admit an automatic placement, including a planar piece spanning faces.

If only core placements remain, several fits can produce a pale active piece with **Core orientation** controls. Cycle through the previews and use **Place here** to confirm. Previewing alone leaves the piece active. A normal turn can still finish an assembly. The core fallback applies to planar pieces, Branch and both screws. Unready released groups can prevent an otherwise valid lock.

### Hold, undo and game setup

- **Hold** or **C** trades the current piece for the held piece, drawing from the queue if the pocket is empty. Hold is available once per placement and unavailable during a pending choice or after top-out.
- **Undo** or **Ctrl+Z** (**Cmd+Z** on Mac) works within a placement turn. **For Science** allows undo across completed placements and enables current/held piece editing and the optional next-piece selector. Legacy rules can have different undo permissions. At top-out, use Undo if available or start a new game.
- **New game** opens a separate draft. Cancel leaves the running game intact. Starting applies the selected rules and pool. Live rule edits affect the current game, while queue-pool edits apply to the next game.
- **Share / load state** copies or imports the [Stack It Up save format](ABI.md). A save includes the queue, groups, rules and random state. Presentation history, camera and appearance preferences live separately.
- The optional **queue forecast** searches the visible queue in order using the engine. It includes automatic chains, placement choices, legacy band locks and core confirmation. It excludes Hold and debug edits. A verified path can be replayed. An inconclusive search leaves the question open.

### Released groups and reconstruction

After a clear cascade, eligible groups come from face-connected stack components sharing a placement identity. A four-cell candidate must also form a recognized tetracube. Choose eligible sizes independently. Release can make one attempt per cleared plane, one attempt at the next piece start, or release every eligible group after a clear. Hold does not repeat the per-piece release.

Selection can be uniform by group, one random cell among all 27, largest first or smallest first. Empty and ineligible random cells miss. Size ties are random. Free-all skips selection.

Released groups travel with layer turns. They can split while moving. **Require connected groups at lock** checks fragments at lock and requires valid reconstruction of whole groups. Compatible whole groups can be repartitioned by the engine. **Use queue-enabled shapes** and **Keep original shape choices** can both apply. The latter distinguishes a three-cell bar from a V and preserves either valid letter of an original free choice. With connection disabled, groups may settle scattered. They must still avoid occupied cells.

Older saves can carry movement bandages, white-piece early locking or earlier facebound rules. Editing legacy rules adopts the current rules and removes movement bandages. In a compatible legacy game, **Lock white pieces** settles an eligible band before the normal lock and defers clearing until that lock.

## Free Placement Game

1. In **Rotation**, left-drag on the cube to rotate the piece around its centroid. Release to snap to a grid orientation. In **Translation**, drag parallel to the face you clicked. Start on a different face to change depth. The Move and Rotate buttons provide precise axis steps.
2. Inspect the ghost. Overlap is allowed while adjusting. **Place piece** becomes available when the piece fits. Even a sole fit waits for confirmation.
3. Use **C** or Hold once per placement. On a failed spawn the incoming piece enters Hold. The old held piece, or the next piece if Hold was empty, gets one attempt. A successful automatic swap consumes Hold until placement.
4. Use **New game** on this screen to restart its board. Under **Free Placement rules**, choose the enabled pieces and **Shuffled bag**, **Double bag**, **Pure random** or **TGM3-style history pool**. Changing the pool or randomizer redeals the five previews and preserves the current and held pieces.

Free Placement uses the nine catalog IDs and all their in-bounds orientations, including core placements. Its rule editor has independent face/slice switches and gravity controls. No piece reconstruction is required.

The game saves a move when you release the piece or use a step button. Reopening during a drag restores the last snapped position. Reopening during a clear restores the settled board and the next piece. If a saved pose overlaps the stack, move or rotate it before placing. A top-out stays visible until you choose **New game**.

If the latest save is damaged, the game tries the previous one. The status under the controls reports recovery or a save failure. If both copies are damaged, use **New game** to confirm a fresh start. A newer, incompatible save stays protected. Use the newer app to resume it.

## How the two games clear and settle

A full plane needs all nine cells. A ring needs its eight perimeter cells. Either removes the entire plane, including an occupied center. If both tests succeed, the plane counts once. Simultaneous clears remove the union of cells and count each plane. The engine repeats the check after settling.

Gravity can move connected fragments or whole layers. A whole layer moves into an empty adjacent layer with its gaps intact. The one-cell limit caps movement per event. A cascade can trigger another event. Directions include toward or away from the last eligible plane, down toward D, and a random face selected on placement. Plane-relative gravity needs an eligible clear before it has a direction. Interior clears can be excluded from gravity without disabling their score or removal.

The engine checks faces in D, F, R, B, L, U order, then the X, Y and Z middle planes. The last eligible plane in a simultaneous batch sets the remembered direction. With every-turn gravity, Stack It Up can also settle after turns and placements. The corresponding Free Placement setting runs after placements.

For engine ownership and tests see [Architecture](ARCHITECTURE.md) and [Development](DEVELOPMENT.md).
