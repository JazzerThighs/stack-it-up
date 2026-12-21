# Family Explorer and A to B Solver

In the screen menu beside the title, choose **Tetracube Packing Family Explorer** or **A to B Solver**. Both use the same local [tetracubes-v2 catalog](../data/README.md), packing picker and cube controls. The selector shows Explorer or Solver for the active screen. The code calls them `family` and `practice`.

## Read a packing

Each packing assigns **six sets of four cubies** and **three extras** to 27 cells. Each set has a physical identity. A turn can split a set, reassemble it as a different letter or return it to its original shape. Color and current letter alone cannot identify a set.

Start at **family 562, line 50152**. Turn a face, then undo it. Watch three separate indicators.

- **Reset** identifies the packing you return to with Reset. **Detected** identifies a matching catalog packing in the current position. The two can differ after turns.
- **N/6 tetracubes** counts recognized shapes under the current filters. Expand the status to see the detected pieces and matching records. At six, the app checks the current family for a catalog match. An excluded or unlisted arrangement can still form six shapes.
- **Packings encountered** records visits in the current session. It shows a recent window of up to 50 entries. Catalog navigation and the working turn history have separate owners.

Drag a sticker to turn a layer. Drag outside the cube or right-drag to orbit with the default bindings. **Regular turns / Wide turns** changes outer-layer width. On a focused interactive canvas use **U D F B L R M E S** and Shift for inverses. **Home** or **Reset view** restores the camera. **Undo** reverses a turn. **Reset** restores the puzzle checkpoint. **Hide controls** collapses the family toolbar.

On phones and windows up to 600 CSS pixels wide, Explorer places the wrapping controls below the cube. When **Facemaps** is on, scroll the sticker grid between the cube and the controls. **Hide controls** gives more room to the puzzle. The **Controls** button restores the toolbar. Older WebViews without CSS subgrid keep the overlay layout.

## Resume a packing

In the main app, Family Explorer and Solver remember separate workspaces. Switching to Solver leaves your Family locks in place for the next visit. Each screen remembers its own collection, filters and cameras, including a current line excluded by the filters. The separate catalog page and explicit collection links leave these saves alone.

- **Family Explorer** restores the current position, the original cuts, the Reset position, shape and color locks, and the captured starter. Explode retains set locks and folded menus. Leaving partway through an Explode command rolls the whole command back. The app recalculates Detected and checks which packings fit.
- **Solver** restores both source lines, both cubes, the selected tab and the smartcube turn destination. It checks compatibility again before enabling Demonstrate. The selected turn destination does not reconnect the device.
- **Playback** stops on interruption. Ordinary turns, Demo and Solver playback resume at the last completed turn. Start playback again when ready.
- **Undo** after restart retains up to 1,024 turns per cube and up to 128 grouped Explode actions. The app keeps groups intact, so a long group can shorten this history. The turn counter and Reset position survive the limit.

The app checks the saved lines against the local catalog and can use the previous complete generation if the latest record is damaged. If a write fails, choose **Retry** after making storage available. When both records are unreadable, **Save current position** starts a new save. A newer format, an unverifiable catalog or progress written by another window blocks replacement of the existing records.

## Find a packing

**Choose packing** opens the family selector, source-line jump, step controls, presets and filters. Use Previous, Random and Next to load results. **Stay in this family** narrows browsing to the selected family. A direct source-line jump validates the record and clears ordinary filters. A family lock still restricts destinations.

Under **Find a packing**, **Mirror symmetry** defaults to **All packings**. **Self-symmetric** selects the 397 packings that match their reflection after rotating the cube and allowing the six pieces to exchange names. The three extras must still line up. **Non-self-symmetric** selects all 1,871,494 lines with a distinct mirror. Both sides remain available to the J, L, S and Z filters. Each screen remembers its own selection.

Below **Source line**, the picker identifies the selected line as self-symmetric or shows its partner's line and family. For example, line 50152 mirrors line 1469619 in family 562. Some mirrors belong to a different family, so the Solver may only be able to compare them. With **Inspect current cube when filters change** enabled, use **Random**, **Previous** or **Next** to load a matching line after changing filters.

Use the original source line when returning to a record. The current position in a filtered list changes as you edit filters. On the standalone catalog Target, expand **Packing details → Packing code**. **Copy packing code** records dataset, version, line and code. It describes the catalog record. It does not serialize your intervening turns or appearance settings.

| Filter | What is counted |
| --- | --- |
| Specific J, L, S or Z | The named facebound letter. A free non-facebound form has no unique outward-facing handedness. |
| J/L or S/Z | Both facebound letters and the corresponding non-facebound form. The two screws always have separate counts. |
| Facebound, non-facebound surface, core-occupying | All four cells lie on one outer face, span faces without the core, or include the core. |
| Extra shapes and locations | Connected components of the three unused cells, or how many occupy corners, edges, centers and the core. |
| Cubie compositions | How many physical sets have a given inventory of centers, edges, corners and core. |
| Piece-transition branches | How many sets belong to a particular family of reachable letters within an inventory. Each set counts once. The extras do not contribute. |

Count limits intersect. **0–0** excludes a category. **Classic** restricts the catalog to planar pieces. A preset resets the collection and additional filters before applying its family and count ranges. Some presets keep earlier count limits. Reset all filters to start a fresh search.

| Preset or additional filter | What to look for |
| --- | --- |
| **All-6 planar** | One O, one T, two J/L and two S/Z. Either pair can repeat handedness. |
| **Facebound + All-6 Bag** | Six distinct facebound letters |
| **Tetris × Rubik’s Cube compatible** | Family 562 with the existing count limits |
| **Soma Cube** | One T, one J/L, one S/Z, Branch, both screws and three extras forming a V |
| **Slothouber–Graatsma puzzle** | Six O pieces in family 2570 |
| **I-piece tunnel** | The three extras form a straight passage across the cube. |
| **Domino gap** | At least two extras share a face. This includes a V or a straight triple. For a separate pair and a single, require one **2-fragment extra cubie** in the counts. |

**Inspect current cube when filters change** starts enabled. Filter edits can change recognition and result counts while preserving the working position and turns. Per-piece exclusions affect detected shapes. Minimum totals constrain complete packings. Explicit navigation loads a destination, even when you return to the same line.

## Inspect shapes, colors and layers

Under **Family Explorer & Solver**, **Packing color assignment** offers **Canonical Colors** and **Multicolor**. Canonical colors follow detected shapes. Multicolor gives physical sets distinct colors. The profile palette determines the displayed colors. The **Official compatible** filter restricts family membership. It is separate from color assignment.

**Lock Shapes** preserves the cut surfaces of the matched starter. **Lock Colors** attaches colors to physical owners. Either pins navigation to the family. The [retained shapes guide](RetainedShapes.md) explains combining locks, replay and reset checkpoints.

**Facemaps** display U, D, F, B, L, R and the M, E, S cross-sections. Middle slices look inward from L, D and F and include the core. A drag progressively replaces each sticker, including its outline or solid number. Cancel the turn to restore the previous stickers.

## Repack one set at a time

**Explode** surrounds the working cube with six views of its physical sets. They share one camera and turn history. On a large board, each outer menu can collapse to a tab. On a small board, tap a numbered tab or use **Sets 1–6** to open the [piece actions](../web/explorer/explode/set-picker.js). The list follows physical set numbers as the camera moves. Choose a set to see its cubie inventory, shape lock and packing result. The same lock, placement, pivot, completion and Undo commands serve both menus. Close the dialog or press Escape to return to the board. Use **Cube Appearances → Family Explorer** for center styling and spacing. Open **Cube Appearances → Family Explorer outer cubes** for **Show outer cube grids**, **Show outer cube controls** and the six outer cubes’ shared appearance. Each profile has independent transparency and outlines.

1. Choose an outer set. **Place** lists shapes reachable for it. **Lock current shape** keeps a recognized shape as a constraint. Its position can still change.
2. **Next placement** looks for a different fit. **Pivot** uses an available center face. A legal sequence may move several sets to restore the locked shapes.
3. Read the completion message. A full packing may fit the current locked positions, require moving a locked shape, or be unavailable. **Semi-packing** means the selected constraints can coexist without a complete six-piece solution.
4. **Play complete packing** uses a found completion. **Undo packer action** reverses the grouped sequence when it is still the latest action.

These per-set locks constrain the packing search. The toolbar's **Lock Shapes** controls retained geometry. The completion search considers the physical family. Catalog filters separately control which results the browser and ledger admit.

**Demo** releases the family locks and clears per-set locks, then builds a packing one set at a time. From a complete packing it looks for a neighbor that shares a shape on the same physical set, preferring its existing placement. **Stop demo** interrupts playback. In **Family Explorer demo**, adjust turn duration and camera rotation. Set rotation to zero for a stationary camera.

## Solve or compare two packings

1. Open **A to B Solver → Choose packing**. Enter two source lines and select **Load pair**, or use **Random pair in same family**. A random pair needs two different matching records in one family.
2. Use **Change cube** to choose which endpoint catalog navigation replaces. **Swap start / target** exchanges the pair. On narrow screens the **Start** and **Target** tabs update that same selection. It also chooses the 3MF export source.
3. Turn Start to reproduce Target. Dragging Target orbits the reference. With a [smartcube](BLUETOOTH.md), the **Turns** switch independently selects the physical turn destination. Both cameras follow the grip.
4. **Demonstrate path** constructs and verifies quarter turns from the current Start position to Target. Stop playback to take control. Once the target matches, **Scramble** starts from Target and plays 20 random moves on Start while preserving Target.

Compatibility compares each physical set's corner and edge counts and its center/core positions, plus a separate extras group, under a common proper rotation. A **comparison only** pair can be viewed without a guaranteed path. Matching tests physical membership under 24 whole-cube rotations. Retained cut orientations and palette equality are outside that test. A verified solution establishes reachability. It does not establish a shortest path, a family diameter or an original graph edge.

## If the catalog cannot open

Explorer and Solver share the local catalog. The worker checks the first family as well as the index. If either fails at startup, choose **Retry loading packings** to retry the requested screen. You can also open either game without waiting for the catalog. A repeat integrity failure calls for a clean build or replacement of the damaged app files. Keep the player profile. See [build checks](DEVELOPMENT.md#troubleshooting-and-release).

## Standalone Explorer

Open [the standalone page locally](http://127.0.0.1:4173/explorer/index.html) after [building and serving](DEVELOPMENT.md). Its **Explorer mode** settings expose Family exploration and Two-packing practice. Turn both off for the catalog's Target and Scrambled views. **Visible cubes** applies to this browsing mode. **Play solution from here** reverses the current scramble history. This is separate from the Solver's constructed path.

See [Model export](MODEL_EXPORT.md) for the source of each download and [Architecture](ARCHITECTURE.md) for selection, workers and playback.
