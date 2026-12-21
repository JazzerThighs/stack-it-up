# Application architecture

Stack It Up has **four screens, two HTML entry pages and separate engine and native Rust workspaces**. The embedded Explorer and Solver share a mounted application. The two games have separate boards. Rendering, appearance, input preferences and many UI components are shared. The [development guide](DEVELOPMENT.md) lists commands, generated files and tests.

The [Tauri host](../src-tauri/src/lib.rs) loads the integrated entry page from the versioned `dist/` tree. [Host settings](../src-tauri/tauri.conf.json) govern the packaged origin, navigation and content policy. The game engine, view logic and workers run inside the webview. The [diagnostic build](../src-tauri/probe.json) opens a capability test before the game. See [standalone setup](../STANDALONE.md) for profiles and platform status.

All installed targets use the same frontend and local catalog. The routes below also work in a local browser for development and regression tests. No runtime asset depends on the legacy website. Platform differences belong in the native host and [platform adapters](../web/platform/).

## Entry points and lifetimes

| Entry | Startup and mode | Long-lived state |
| --- | --- | --- |
| `/`, `/#explorer` and `/#solver` | [boot.js](../web/boot.js) imports [app.js](../web/app.js). [Application tabs](../web/ui/view-switching.js) route Explorer to `family` and Solver to `practice`. | A single [mount](../web/explorer/mount.js) fetches Explorer HTML, attaches a shadow root, removes the standalone settings panel and reuses `host.explorerReady`. |
| `/#game` | Start the integrated shell on Stack It Up. | The main engine, game session, renderers, command controller and autosave survive screen switches. |
| `/#free-placement` | Start the same shell on Free Placement. | The session restores after Wasm loads. The controller creates renderers and deals any new game on first use. |
| `/explorer/index.html` | [script.js](../web/explorer/script.js) initializes against the document. | Standalone settings and mode selection enable family, practice and catalog browsing. |

[Boot](../web/boot.js) opens the [profile](../web/platform/profile.js) before importing settings in an installed app. [Storage](../web/platform/storage.js) gives existing stores synchronous access to the hydrated cache. Web builds continue using localStorage. Only [the native host](../src-tauri/src/profile.rs) selects paths, checks revisions and switches disk generations. Before letting a new app version write, the host holds the profile lock and verifies an independent `before-<version>.json` copy of any existing valid native profile. It then records the writer in `writer-version.txt`. A newer writer or an unverifiable upgrade blocks changes. On retry the host compares the staged snapshot with the current revision. The read-only `previous_profile` command exposes values to the existing validated [backup flow](RELEASE.md#recovering-a-position). The WebView keeps Bluetooth address history locally. [Backup preview](../web/platform/backup.js) validates settings, game checkpoints and catalog references before the [dialog](../web/ui/backup.js) offers to replace data and restart.

[Launch preferences](../web/platform/launch.js) choose the **initial** screen. An explicit supported fragment wins. The browser and links with a `packings` query otherwise start in Explorer. The installed app can use its last successful screen. Missing, invalid or inaccessible storage falls back to Explorer. [Navigation](../web/shell/navigation.js) remembers a selection only after startup and screen initialization succeed.

[Stack It Up](../web/app.js) creates its two WebGL views when first opened. It can initialize the engine and read a save without creating those canvases' renderers. The [game HUD](../web/ui/game-hud.js) reads snapshots for Hold, queue, move tabs, counts and hints. Its buttons invoke the same controller as keyboard and pointer input.

[Screen ownership](../web/shell/screens.js) follows the last successful selection. Loading a screen and giving it permission to draw are separate operations. Family Explorer and Solver share the same owner. A pause cancels unfinished drags, settles accepted game animations, clears pending smartcube input and stops forecasting and automatic playback. Resume redraws the selected board and restarts eligible queue analysis. It keeps the engine, camera and WebGL views alive. A final page exit releases the catalog worker and disconnects Bluetooth. A cached page remains resumable.

[Layout](../web/shell/layout.js) measures the visible viewport, header and actual game stages. [Shared CSS](../web/shell/layout.css) reserves space for the controls. The Explorer shadow root inherits the available height and [arranges its own canvases](../web/explorer/workspace.css). Resizing reuses the active controllers and renderers. The DOM stays at layout size during pinch zoom.

[Board pointer ownership](../web/input/board-pointer.js) is shared across sticker turns, camera drags and [Free Placement gestures](../web/free-placement/gestures.js). The owner releases capture on cancellation. Both observer delivery and pointer release check the board bounds so a late event cannot apply an old drag in the resized view. Menus, editable fields and scrolling keep their native pointer behavior.

The [lifecycle adapter](../web/platform/lifecycle.js) tracks page visibility, page history and Android pause independently. A screen wakes after all three allow it. Losing focus alone clears pending input. [MainActivity](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/MainActivity.kt) sends fixed events to the local WebView. The [Back handler](../web/shell/back.js) consumes one UI layer or yields to Android. Escape uses the same handler after element-specific keyboard handlers. This event path needs no new native commands or permissions.

The [catalog client](../web/explorer/data-client.js) asks its worker for the initial line before attaching views. If that request fails it disposes the worker. The shared shell offers another attempt on the same screen and direct access to either game. A delayed failure from an abandoned request cannot displace the active game.

[Startup progress](../web/ui/startup.js) tracks engine, graphics, local save and Explorer readiness. Integrated startup initializes the main engine even when a packing is visible. Game-first links defer the Explorer data load. A mount failure clears the cached promise for retry. A selection revision prevents a superseded mount from changing the active screen. Hiding a screen and leaving an Explorer mode have different lifecycles.

### Native documents and cube input

[Documents](../web/platform/documents.js) passes model and JSON bytes to the [host](../src-tauri/src/documents.rs) in ordered blocks up to 128 KiB. Tauri sends a binary body on Windows and a typed byte array through its Android message fallback. Each chunk includes the transfer ID and expected offset. A single transfer is bounded at 512 MiB. Only the host owns a staging directory and destination. The desktop picker uses a same-directory replacement. The [Android plugin](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/DevicesPlugin.kt) streams content URIs and exposes only a dedicated cache of explicitly shared models to FileProvider. Backup reads are limited to 2 MiB and enter the existing preview path. External navigation accepts three exact URLs.

[Provider selection](../web/platform/smartcube.js) separates browser discovery from the [native smartcube adapter](../web/platform/native-smartcube.js). The [host](../src-tauri/src/cube.rs) accepts selection indices within the active scan and selects a single service from the [shared endpoint list](../src-tauri/cube-profiles/smartcubes.json). The [inventory](SMARTCUBE_PROTOCOLS.md) documents each permitted read, write and notification. The webview supplies no target addresses or UUIDs. Native callbacks timestamp packets before crossing the Tauri channel. The adapter feeds them serially into the matching bundled decoder. [Report normalization](../web/input/cube-reports.js) handles notation, motion and capture time before calibration. [Pairing](../web/input/slice-pairing.js) uses the capture time during recognition and returns to the live clock for pending timers. [The controller](../web/input/bluetooth-cube.js) drops older captures after suspension.

### Device performance

[Quality](../web/platform/quality.js) computes the display scale used by the game, packing canvases, label layers, dither and effect passes. Its WebView key is device-local and excluded from backups. The saver pauses optional breathing and shader time without touching appearance defaults. [View ownership](../web/explorer/views.js) suspends hidden packing modes and pauses Demo. [Worker geometry](../web/explorer/worker-geometry.js) invalidates callbacks before releasing Wasm. It keeps the last uploaded scene and rebuilds only when the active request or motion partition changes.

The [recorder](../web/performance/runtime.js) samples existing draw submissions. It creates no rendering loop. The [native sampler](../src-tauri/src/performance.rs) reports host-process memory and available power readings. Android also queries [the activity](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/MainActivity.kt) on the WebView thread. The [benchmark page](../web/performance/probe.js) uses a disposable store, its own renderer and the same [benchmark](../web/performance/benchmark.js) in local and installed builds. See [measurement definitions](performance/BROWSER_BENCHMARK.md).

## Rules, coordinates and transport

[stack-it-up-core](../crates/puzzle-core/src/lib.rs) owns deterministic rules and mesh generation. The root [cube-stack crate](../src/lib.rs) re-exports the core for Rust consumers. [src/abi.rs](../src/abi.rs) owns the browser-facing App, a Stack It Up `Game`, a separate Free Placement `State` and reusable buffers. Release builds produce `cube_stack.wasm`.

Paths in the following table are relative to [the engine directory](../crates/puzzle-core/src/engine/).

| File | Responsibility |
| --- | --- |
| `coordinates.rs`, `tables.rs` | Cell indices, face conventions, move permutations, mask inventories, fallback tiers and separation ranking |
| `state.rs` | Board, identity, queue, RNG, spawn decisions, locks, automatic chains and event recording |
| `game.rs` | Command admission, history, hold, turn previews, ambiguous choices and core confirmation |
| `rules.rs`, `gravity.rs` | Configured release policy, simultaneous plane clears, gravity direction, layers, components and cascades |
| `modes.rs`, `release.rs` | Fragment and whole-group reconstruction, admissible shapes, selection, older band and release behavior |
| `sharing.rs` | Version selection, semantic validation and migration of native saves |

Cells use `x * 9 + y * 3 + z`. Cell 13 is the core. Preserve the distinction between **catalog space**, the **packing display frame** and the **game frame**. [displayIndex](../web/explorer/model.js) maps catalog `(x,y,z)` to `(2-z,2-x,y)` by a proper rotation. The Game and Explorer cameras differ by a half turn around Y. [coordinates.js](../web/engine/coordinates.js) owns `flipCameraFrame`, both label arrays and `notationMove` / `formatMove`. Translate at the notation boundary to keep M like L, E like D and S like F while preserving numeric moves in history.

[Transport](../web/engine/transport.js) copies linear-memory results and attaches group IDs, requirements, rule metadata and undo eligibility. [Presentation](../web/engine/presentation.js) wraps commands with visual history, solid rotations and [stack provenance](../web/engine/stack-shapes.js). [wasm.js](../web/engine/wasm.js) exposes the composed adapter with live mesh tuning. Forecast workers use transport directly. See [ABI and saves](ABI.md) for independent version numbers and the Free Placement transfer layout.

## The two game loops

### Stack It Up

1. [game-setup.js](../web/ui/game-setup.js) reads the configuration. [ui/session.js](../web/ui/session.js) manages the separate setup draft, live controls, share dialog and clipboard. [game/session.js](../web/game/session.js) owns setup status, rule application, queue policy and share encoding. [local-game.js](../web/ui/local-game.js) handles legacy and alternating saves. [Game checkpoints](../web/game/checkpoint.js) restore both the engine and retained surface origins and rotations.
2. Input and HUD events enter [game/controller.js](../web/game/controller.js). The controller checks busy, setup and lock conditions, captures the previous state and applies the command. An accepted command calls `onCommit` to save the updated engine before presentation starts. Undo and accepted previews use the same save callback. Rejected commands do not trigger a save. The controller then passes the snapshots and events to the effect. The command stays owned until effects finish. Presentation failure releases ownership while the accepted mutation remains committed.
3. [game-effects.js](../web/ui/game-effects.js) drives messages, focus and [animation sequencing](../web/ui/animations.js). Rule changes remain in the engine. The active view and stack view share the renderer, split/combined preferences and [facemap adapter](../web/ui/face-map.js).
4. [forecast.js](../web/ui/forecast.js) posts exported state to a [worker](../web/engine/forecast-worker.js). [Search](../web/engine/forecast-search.js) tries native turns, pending choices, band locks and core placements, verifies a witness by replay and distinguishes a proven queue-order dead end from a search limit. Hold is outside that action set. [Forecast replay](../web/ui/forecast-replay.js) drives the live controller.

### Free Placement

[session.js](../web/free-placement/session.js) owns the logical position, five previews, Hold, top-out and two independent random streams. [randomizer.js](../web/free-placement/randomizer.js) preserves the bag or history pool across restarts. [spawn.js](../web/free-placement/spawn.js) scans catalog placements and tries one automatic Hold replacement on failure. [settings.js](../web/free-placement/settings.js) persists preferences and translates the current rules to clear and gravity fields. Restoring a session applies its rules without redealing.

[checkpoint.js](../web/free-placement/checkpoint.js) validates the saved queue, rules, poses and retained segments before asking Rust to import the board. [session-store.js](../web/platform/session-store.js) alternates between two checksummed profile records. The [controller](../web/free-placement/controller.js) presents the HUD and runs the animation after the save attempt. A pause cancels previews, finishes the current animation and retries a failed write.

[gestures.js](../web/free-placement/gestures.js) captures primary cube drags, [gesture-pose.js](../web/free-placement/gesture-pose.js) derives the centroid, bounded translation and snapped ghost, and [pose.js](../web/free-placement/pose.js) handles discrete axis buttons. Releasing a drag changes pose. **Place piece** invokes `free_game_place`, which checks the catalog mask and overlap, then calls the core's configured clear and gravity code. The controller consumes a copied result and event stream to animate and retain the correct surviving segments. The Stack It Up queue, undo and autosave are independent.

## Explorer and Solver

### Data and selection

[spatial-explorer.js](../web/explorer/spatial-explorer.js) binds the picker, resolves the initial line, and connects the data provider to [views.js](../web/explorer/views.js). [data-client.js](../web/explorer/data-client.js) opens the persistent [data worker](../web/explorer/data-worker.js). [data-store.js](../web/explorer/data-store.js) filters the index, looks up families, chooses pairs and caches decoded chunks. [The data guide](../data/README.md) covers the wire format and cache limits.

[packing-selection.js](../web/explorer/packing-selection.js) owns the catalog record, counts and position. Filter refresh can keep the working cube even if the record is excluded. An explicit selection can reload the same record. An `apply: false` adoption updates the picker without replacing the puzzle. Check request freshness after asynchronous lookups and before applying results.

[filter-counts.js](../web/explorer/filter-counts.js) defines ranges, presets and family transition categories. [filter-range-ui.js](../web/explorer/filter-range-ui.js) populates the picker. [family-exploration.js](../web/explorer/family-exploration.js) recognizes complete physical sets, respecting per-piece exclusions. [presentation.js](../web/explorer/presentation.js) aligns the official reference and assigns colors. Catalog source masks, moving physical IDs, detected letters and palette colors have distinct lifetimes.

### Sessions, locks and playback

| Owner | Boundary |
| --- | --- |
| [view-controller.js](../web/explorer/view-controller.js) and [views.js](../web/explorer/views.js) | Mode transitions and DOM effects. Shared packing controls route to family, Start, Target or standalone catalog views. |
| [cube-session.js](../web/explorer/cube-session.js) | Cells, history, retained initial geometry, checkpoints and cached turn branches. Recoloring preserves shared references and non-enumerable origins and rotations. |
| [sessions.js](../web/explorer/sessions.js) and [checkpoint.js](../web/explorer/checkpoint.js) | The integrated views independently open Family and Solver slots through [session-store.js](../web/platform/session-store.js). The decoder checks catalog references, physical cells, cameras, filters and replay before installing a session. It reconstructs non-enumerable origins and solid rotations. |
| [cube-view.js](../web/explorer/cube-view.js) | `PackingCube` input, generation checks, animation, geometry readiness, GPU state and notifications. |
| [spatial-family-controller.js](../web/explorer/spatial-family-controller.js) | Reset/detected status, starter capture, independent shape and color locks, verified family playback, Demo and family GLB capture. `family-controller.js` re-exports this implementation. |
| [family-session.js](../web/explorer/family-session.js) | Distinct encountered records, latest 50 for display, up to 256 lookup promises and 32 completed paths. Lookup keys include filters. Paths are directional. |
| [model.js](../web/explorer/model.js) | Cube permutations, alignment by physical inventory, extras and target matching under 24 rotations. |
| [playback-controller.js](../web/explorer/playback-controller.js) and [practice-path.js](../web/explorer/practice-path.js) | Solver admission, cancellation, constructive planning and path verification. No shortest-path guarantee. |

In [Explode](../web/explorer/explode/controller.js), one family session supplies seven projections. [scene.js](../web/explorer/explode/scene.js) handles placement and picking. [constraints.js](../web/explorer/explode/constraints.js) searches for completions, semi-packings, pivots and shared-shape Demo neighbors. A packer action can group many turns into one undo. The six outer menus constrain individual sets. Family locks instead pin the starter used for navigation and [retained surfaces](RetainedShapes.md).

### Worker ownership

- [rpc.js](../web/workers/rpc.js) routes concurrent requests by ID. Failure or disposal rejects pending calls. [latest-request.js](../web/workers/latest-request.js) guards UI results without cancelling computation already in the data worker.
- [task.js](../web/workers/task.js) owns a single replaceable job per instance. Family and practice paths use separate owners with the same [practice worker](../web/explorer/practice-worker.js). Replacement terminates the previous worker. The synchronous fallback can invalidate a result but cannot interrupt running code.
- [geometry-client.js](../web/workers/geometry-client.js) keeps one running job and one replaceable queued request per connected packing view. [worker-geometry.js](../web/explorer/worker-geometry.js) checks revisions, keeps the last ready scene visible, gates turns on motion preparation and handles retry. Disposal terminates the worker before GPU cleanup.
- [geometry-worker.js](../web/workers/geometry-worker.js) has a separate Wasm instance. [geometry-preparation.js](../web/workers/geometry-preparation.js) prepares pieces, closed fragments, motion partitions and on-demand export or outer-set data. Materialize hidden provenance and coverage before transfer. Send copies to keep cached arrays usable. Geometry has a synchronous fallback. Catalog initialization itself requires workers.

## Rendering and export

[renderer.js](../web/render/renderer.js) assembles game geometry. [exploration-mesh.js](../web/explorer/exploration-mesh.js) and [retained-pieces.js](../web/explorer/retained-pieces.js) build packing geometry. [active-assembly.js](../web/render/active-assembly.js) determines the active, spare and reconstructed groups for both the game view and facemaps. A preview can select a specific four-cell assembly. This drawing policy never decides whether a placement is legal.

[Piece meshes](../web/render/piece-mesh.js) support Angular (Tengen), native [Jelly](../crates/puzzle-core/src/mesh.rs), Gameboy and [extruded text](../web/render/text-mesh.js). Size connected surfaces before tessellation. Scale discrete models around their own cells. [cell-fragments.js](../web/render/cell-fragments.js) and [slice-mesh.js](../web/render/slice-mesh.js) prepare closed cuts with color and coverage. Reuse cached geometry and transform prepared buffers for turns. Game placement, clears and hover geometry have separate main-thread paths.

[pipeline.js](../web/render/pipeline.js) draws packets by layer and view. [shader-settings.js](../web/render/shader-settings.js) defines presets and fields. [materials.js](../web/render/materials.js) binds them. [shaders.js](../web/render/shaders.js) and [view-effects-pass.js](../web/render/view-effects-pass.js) use the surface, illustration, color and screen GLSL modules. [wireframes.js](../web/render/wireframes.js) and [outline-mask.js](../web/render/outline-mask.js) handle lines, visibility and grouping. Keep model, wire and outline opacity separate. Same-set, across-set and across-view merging have different scopes.

[model-export.js](../web/explorer/model-export.js) writes Family GLB. [print-layout.js](../web/explorer/print-layout.js) arranges the optional spread layout. [print-kit/menu.js](../web/explorer/print-kit/menu.js) captures the selected game or packing through [snapshot.js](../web/explorer/print-kit/snapshot.js) and dispatches [3MF generation](../web/explorer/print-kit/model.js). See [Model export](MODEL_EXPORT.md) for the different targets.

## Settings and input

[shared-settings.js](../web/ui/shared-settings.js) binds integrated actions and preferences even before Explorer mounts. The [integrated](../web/ui/settings-pages.js) and [standalone](../web/explorer/settings-pages.js) page builders use the same [navigation and search](../web/ui/settings-browser.js), [Explorer routes](../web/ui/explorer-settings-routes.js) and [profile editor](../web/ui/view-appearance.js). The setup dialog edits a separate generated draft. See [settings ownership](SETTINGS_REFACTOR_PLAN.md) and [startup policy](SETTINGS_DEFAULTS.md).

[drag.js](../web/input/drag.js) owns layer picking and gesture routing. [orbit-settings.js](../web/input/orbit-settings.js) distinguishes touch from mouse actions. [bluetooth-controls.js](../web/ui/bluetooth-controls.js) binds UI and monitoring. [bluetooth-cube.js](../web/input/bluetooth-cube.js) owns calibration, queues and frame correction. Only Stack It Up interprets paired slices and wide gestures. Family Explorer and the selected Solver endpoint consume regular face reports. [animation-timing.js](../web/input/animation-timing.js) adjusts visual timing under backlog while commands remain ordered. See [Bluetooth](BLUETOOTH.md).

For compatibility tests and generated sources see [Development](DEVELOPMENT.md). [Browser measurements](performance/BROWSER_BENCHMARK.md) distinguish worker preparation, draw submission and actual presentation.
