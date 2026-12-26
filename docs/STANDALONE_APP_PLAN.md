# Stack It Up on mobile and desktop

**Active codebase** — `stack-it-up-app`

Planning baseline · 14 December 2026 · `stack-it-up-3d` commit `04a5fe3`

**Product decision · 15 December 2026.** Distribute Stack It Up through installed apps only. Windows, macOS and Android are the primary targets. iOS follows later. Develop the Rust/Wasm puzzle engine, WebGL 2 renderer, packing tools and four screens once here. Adapt touch, window layout and system services for each device.

The original `stack-it-up-3d` checkout is the historical baseline. The owner will retire the existing GitHub Pages site separately. Local browser previews and regression tests exercise the frontend embedded in the apps. They require no public deployment.

**18 December 2026.** The [Windows portable preview](../tests/app/DEVICE_CHECKS.md#windows-portable-game) and [Android phone preview](../tests/app/DEVICE_CHECKS.md#android-phone) passed their initial checks. The user confirmed [session saving in 0.1.2](../tests/app/DEVICE_CHECKS.md#session-saving-in-012). Version 0.1.3 added [Free Placement recovery](../tests/app/DEVICE_CHECKS.md#free-placement-in-013). Version 0.1.4 added [Family Explorer and Solver recovery](../tests/app/DEVICE_CHECKS.md#packing-recovery-in-014). Version 0.1.5 adds [native profiles and full backups](../tests/app/DEVICE_CHECKS.md#native-profiles-in-015). Version 0.1.6 adds the [performance tools and device controls](../STANDALONE.md#device-performance). Version 0.1.7 adds [native document pickers, Android sharing and native smartcube input](../tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017). Version 0.1.8 adds [versioned packages, upgrade snapshots and recovery](RELEASE.md). Version 0.1.9 adds [responsive layouts and interrupted gesture handling](../tests/app/DEVICE_CHECKS.md#layout-and-input-in-019). Version 0.1.10 separates [outer cube appearance and adds searchable setting IDs](../tests/app/DEVICE_CHECKS.md#explorer-and-setting-ids-in-0110). Version 0.1.11 adds [automatic smartcube selection and turn-only play](../STANDALONE.md#smartcube-input-in-0111). M0 still needs a clean-host baseline. M1 still needs the Windows installer test, a Mac build and detailed device measurements. M2 coordinates screen activity and foreground events. M4 still needs on-device upgrade, transfer and forced-termination checks.

**21 December 2026.** [Android 0.1.12](../tests/app/DEVICE_CHECKS.md#android-save-recovery-in-0112) corrects the native profile lock and adds a separate save check to Device Checks. The automated tests cover process exit, reopening game and settings data, and a smartcube address retry after verification times out. A phone restart test and a physical address retry are still pending.

## Retiring the website

- [x] Keep the app checkout independent of the old site's deployment. Develop features and fixes here without synchronizing two repositories.
- [ ] Before retirement, test a transfer from the legacy game. Use **Share / load state** → **Copy state**, then **Load state** in an installed preview. Compare the held piece, queue, score and pending choices after reopening. Keep the exported text until the import is verified. Explain which settings and positions cannot transfer.
- [ ] Replace the **Open the app** QR link in [the header](../web/index.html) with a confirmed installation destination, or remove the obsolete entry if no destination is ready. Update the [QR assets and tests](DEVELOPMENT.md#edit-the-source-of-truth) together. Review the repository link separately. Check older preview builds for references that will stop working.
- [ ] Verify a clean offline launch, catalog use and saved-game recovery without the site. The owner controls the shutdown date. No release job in this project should publish or disable the site.

## Delivery sequence

| Review point | Required evidence | Next decision |
| --- | --- | --- |
| **Prototype** · [M0](#m0-create-a-clean-independent-project) and [M1](#m1-prove-the-packaged-runtime-on-real-devices) | Independent baseline, Windows and Android previews, a macOS feasibility build, working graphics and workers, and a first smartcube test | Keep Tauri 2 on each proven platform or isolate and retest a failing component. |
| **Playable preview** · [M2](#m2-separate-screen-logic-from-platform-services), [M3](#m3-design-for-the-available-space-and-input) and [M4](#m4-save-all-four-modes-and-recover-from-interruption) | All four modes usable with touch and keyboard, settings parity, safe pause/resume and tested recovery | Choose minimum devices and lock the migration format. |
| **Device beta** · [M5](#m5-control-memory-frame-pacing-and-battery-use) and [M6](#m6-native-files-sharing-and-smartcube-support) | Device performance report, native file round trips and a platform-by-model Bluetooth matrix | List supported capabilities and known gaps per target. |
| **Release candidate** · [M7](#m7-package-test-upgrades-and-release) | Clean installs, upgrade and rollback evidence, signed builds, support notes and final smoke tests | Identify signed packages ready for each release destination. |
| **Next priority** · [M8](#m8-broader-bluetooth-smartcube-support) | Brand-neutral connection flow, multiple smartcube protocols and tests with and without motion sensors | Document verified capabilities and outstanding compatibility gaps. |

Start [M8](#m8-broader-bluetooth-smartcube-support) while clean-host, hardware and release checks remain open. Carry the working Android connection forward and verify each additional protocol separately.

## Decisions to start with

| Decision | Rationale and boundary |
| --- | --- |
| **Tauri 2** with the existing HTML, CSS and JavaScript | Tauri can host a local [static frontend including Wasm](https://v2.tauri.app/start/frontend/). Use its Rust host for device services. Keep puzzle moves, mesh generation, rendering and pointer feedback in the current frontend and its workers. |
| **Windows, macOS and Android** | Continue Windows x64 and Android arm64 previews while establishing the [first Mac build](../tests/app/DEVICE_CHECKS.md#macos). Test WebView2, macOS WebKit and Android System WebView separately. Record each operating system and architecture actually tested. |
| **iOS later** | Reuse the same platform interfaces. When iOS work starts, build and test on a physical iPhone. Repeat the graphics, worker, backgrounding and save tests independently of macOS. |
| **Full local catalog and local saves** | Games, filtering, Solver, Demo and model generation should work on a first launch in airplane mode. No account, server, live GitHub checkout or first-run data download. External reference links may need a connection. |
| **Manual input is always available** | Start Bluetooth feasibility during the first milestone. A manual-only preview is useful, but mark smartcube support separately by platform and cube model until it passes real-device tests. |

Keep the current renderer unless a reproducible limitation survives the device tests in M1 and M5. Use local test fixtures and packaged builds for comparisons so regression checks still work after the website closes.

## What the existing app gives us

The [architecture](ARCHITECTURE.md), [game rules](GAMEPLAY_RULES.md) and [Explorer guide](EXPLORER.md) define the behavior to carry forward.

| Existing owner | Reuse | Change in the new codebase |
| --- | --- | --- |
| [Puzzle core](../crates/puzzle-core/) and [Wasm adapter](../src/abi.rs) | Move tables, catalog, clear and gravity rules, Stack It Up saves, separate Free Placement board | Preserve ABI 4, queue IDs, rotations and both games' save readers. |
| [Game commands](../web/game/controller.js) and [Free Placement](../web/free-placement/controller.js) | Two independent games, placement choices, Hold, previews and effects | Separate state commits from animation and HUD updates so an interruption never advances a queue twice. |
| [Explorer mount](../web/explorer/mount.js), [views](../web/explorer/views.js) and [cube session](../web/explorer/cube-session.js) | One mounted Explorer serving Family and Solver, physical IDs, locks and verified paths | Keep the shared session. Introduce explicit pause, restore and resource release. Preserve the standalone catalog view as a secondary route. |
| [Renderer](../web/render/renderer.js), [packing views](../web/explorer/cube-view.js) and [workers](../web/workers/) | WebGL 2, geometry preparation, seven appearance profiles, shader stages and export surfaces | Make resource use depend on visible views and device capacity. Keep each frame local to the webview. |
| [Settings store](../web/ui/settings-store.js), [defaults](../web/ui/startup-defaults.js) and [generator](../tools/generate-settings.mjs) | Schema validation, stable SIDs, inheritance, setup drafts, settings search and resets | Supply storage before modules initialize. Render the same controls in phone sheets and desktop panels. Keep generated source sections intact. |
| [Bluetooth controls](../web/ui/bluetooth-controls.js) and [cube controller](../web/input/bluetooth-cube.js) | Calibration, notation, gesture recognition, smoothing, monitor and turn routing | Inject a transport for browser, replay or native Bluetooth Low Energy (BLE). Keep one recognizer across all platforms. |
| [GLB](../web/explorer/model-export.js) and [3MF](../web/explorer/print-kit/menu.js) | Geometry capture, piece identity, layout, kit generation and metadata | Replace the final browser download with a portable save or share operation. |

### Measured baseline

The baseline check compared local release `3ecc191dd1a87c01` with the checkout. All 203 web source files matched the versioned copies. The catalog archive hash matched, and all 2,606 compressed binaries passed size, SHA-256 and decoded-length checks. These figures describe this web build. See [current package sizes](../STANDALONE.md#preview-checksums). Device frame rates and peak process memory still need measurement.

| Item | Observed size | Design implication |
| --- | ---: | --- |
| Full `dist/` tree | 29.63 MiB | Package this unchanged for the first test. Measure the installed result before removing duplicate web compatibility files. |
| Catalog including manifest, index and 2,605 family chunks | 23.68 MiB | Ship the converted assets. Leave `results.7z`, caches, raw analysis and development tools on the build machine. |
| Gzipped index → decoded index | 13.36 → 35.70 MiB | Check that packaged reads return the original compressed bytes. Measure the temporary memory needed to verify and inflate them. |
| Index plus selection buffer | 42.84 MiB | [PackingStore](../web/explorer/data-store.js) uses 20 bytes per row plus a 4-byte selection entry for 1,871,891 rows. This excludes the manifest, family cache, Wasm, workers, JS heap and GPU memory. |

The compressed catalog is small enough to try bundling first. The working set makes **lazy startup and releasing hidden views** the priorities on phones.

## M0. Create a clean independent project

**Deliverable** — A sibling Git repository with a reproducible browser baseline and no deployment connection to the web app.

- [x] Record the reviewed parent `04a5fe307317ef6ac1fd1711daad73fcc3b2c11f`, dataset checksum, release IDs and test results in the [build record](../STANDALONE.md). Carry this plan into the new repository.
- [x] Import the tracked history into `../stack-it-up-app`. A Git bundle of the reviewed HEAD supplied an independent repository with no shared object store or push target. The web checkout, caches and local analysis output stayed in place.
- [x] Replace inherited Pages publication with [standalone validation](../.github/workflows/validate-app.yml). Give the prototype its own identifier, version and source icon. Update [README](../README.md), [agent instructions](../AGENTS.md) and CI links.
- [ ] Before publication, review tracked diagnostics, dependency notices, third-party assets and inherited history. Configure release signing separately from local preview builds.
- [x] Retain `web/`, `crates/puzzle-core/`, `src/`, `data/`, `tests/`, `tools/`, both existing lockfiles and the pinned archive in their current relative positions. Start with one shared frontend. Keep the browser target runnable from the new checkout.
- [x] Run the full browser suite on the existing build outside the restricted command runner. The [Windows Command Prompt run](../tests/app/DEVICE_CHECKS.md#windows-browser-comparison) passed through the final assertion.
- [ ] Run the [development checks](DEVELOPMENT.md) from a clean checkout with the required tools. Verify that esbuild can bundle the dependencies without the temporary reader used in the restricted environment. Capture fixtures for both games, a family lock replay, a Solver pair, the default profiles, one GLB and one 3MF. Record inherited failures independently.

**Shared development.** Land rules, UI, data and tests together in this repository. Keep platform-specific work at the host and service boundaries. Each package embeds a locally built frontend and catalog.

## M1. Prove the packaged runtime on real devices

**Deliverable** — An offline Windows installation, macOS app bundle and Android APK. Record evidence for each platform independently.

### Project layout and build

The paths below are relative to `stack-it-up-app/`.

| Path | Current status |
| --- | --- |
| [src-tauri/](../src-tauri/) | Rust host, Windows entry point, mobile library entry, local navigation rules, build variants and icon source |
| [src-tauri/gen/android/](../src-tauri/gen/android/) | Gradle wrapper, ARM64 build integration, launcher resources and an activity that reserves space for system bars, cutouts and the keyboard |
| [package.json](../package.json) and [tools/build.mjs](../tools/build.mjs) | The `build:app` script builds the shared release, then verifies its assets and startup path. Builds run serially. |
| [tests/app/](../tests/app/) | Catalog and failure tests, diagnostic page and device checklist |
| [web/platform/](../web/platform/) | Installed launch preference, browser routes, lifecycle events and injectable storage |
| [web/shell/](../web/shell/) | Navigation, catalog recovery, screen lifetimes, shared viewport measurements and Back handling. |
| [profile.js](../web/platform/profile.js), [profile.rs](../src-tauri/src/profile.rs) and [backup.js](../web/platform/backup.js) | Startup migration, native generations, per-mode checkpoints and backup validation |

- [x] Pin the project-local Tauri 2 CLI, API and Rust dependencies. Isolate [the host workspace](../src-tauri/Cargo.toml) and lockfile from the root engine workspace. Keep the game engine in Wasm with separate instances in the geometry and forecast workers.
- [x] Embed the [versioned release](../tools/version-build.mjs) from `../dist` using [the host configuration](../src-tauri/tauri.conf.json). Include the nested Explorer document, all workers, Wasm, vendor assets and local catalog. Test the real embedded asset provider.
- [x] Move startup recovery handlers into [boot.js](../web/boot.js). Check the failed import case, local navigation and [content security policy](https://v2.tauri.app/security/csp/). The [local main window](../src-tauri/capabilities/main.json) has two [profile commands](../src-tauri/permissions/profile.toml) and a [read-only performance sample](../src-tauri/permissions/performance.toml).
- [x] Produce an unsigned portable Windows build, diagnostic build and current-user installer. See [build variants](../STANDALONE.md#choose-one-windows-build) for their different data locations.
- [x] Add a manual [Android preview job](../.github/workflows/android-preview.yml) for the game and the diagnostic page. The job uses the same [builder](../tools/android-preview.py) as the local preview. Hosted execution is pending.
- [x] Configure the JDK, Android SDK, NDK, platform tools and Rust targets. Generate the Android project and build the two ARM64 debug APKs. Check launch targets, embedded catalog keys, signatures, alignment and checksums. See [local results](../STANDALONE.md#verification).
- [x] Run the packaged diagnostics on an ARM64 phone. [All three passed](../tests/app/DEVICE_CHECKS.md#android-phone). The game also passed the user’s general mobile check. Optional shader comparisons are deferred.
- [ ] When adding native bindings in M2, bundle the API into one local module before hashing the release. Keep browser builds independent of native imports. Limit new commands to the local window using [capabilities](https://v2.tauri.app/security/capabilities/).

### Pass or revise the architecture

- [ ] Clean install, no network and no prior cache. Open family **562**, line **50152**, change a filter, load family **310**, turn a face and undo. Verify WebGL 2 shader compilation, Wasm loading on the main thread and in workers, relative URLs and module workers from the packaged origin.
- [x] Launch the [regular Windows portable game](../tests/app/DEVICE_CHECKS.md#windows-portable-game) offline, try each of the four modes and verify that a held piece survives a normal close and restart.
- [ ] Repeat the offline launch and Hold test with a fresh Windows installation. Record a placement, switching games, Solver playback, Explode and the print worker on each primary platform.
- [ ] Build the [macOS preview](../STANDALONE.md#macos) on a Mac. Run the diagnostic entry point first, then the regular game. Verify worker and Wasm loading, resizing, keyboard shortcuts, trackpad input and offline recovery after quitting the app.
- [x] In a narrow browser, corrupt the first family in memory, open a game and retry Solver. Confirm the game state survives, the requested screen returns and Explorer detects the official packing. See the [browser results](../tests/app/DEVICE_CHECKS.md#browser-evidence-from-14-december-2026).
- [x] Verify WebGL 2 context creation, streaming Wasm compilation and the production catalog worker on the [Windows packaged origin](../tests/app/DEVICE_CHECKS.md#windows-packaged-diagnostics). The worker reported 1,871,891 records and loaded family 562, line 50152 through the [verified asset loader](../web/explorer/asset-loader.js).
- [ ] On each platform, verify that a corrupted test file triggers a visible error. Confirm direct launch into either game while the catalog is unavailable, then retry and switch screens.
- [ ] Record startup, first turn, frame pacing, peak memory, WebView version and GPU on each device. In a separate Bluetooth test, discover a cube from the Connect action, subscribe to notifications and try decoding motion and turns. Document any protocol blocker. Track BLE readiness separately.

If the host alters compressed bytes, first preserve the raw response and MIME types. If necessary, add a host reader keyed by a manifest entry and transfer binary data to the worker. Keep hash verification. If the full index exceeds the phone budget, prototype a native indexed query service behind [the existing client operations](../web/explorer/data-client.js) and compare counts, ordering, lookups and pairs against the web worker. A failure to render or run essential workers on a target device blocks that platform until a focused alternative passes the same test.

## M2. Separate screen logic from platform services

**Deliverable** — All installed apps share the same controllers. Browser adapters keep them testable during local development.

- [x] Extract [launch preferences](../web/platform/launch.js) and [shell navigation](../web/shell/navigation.js). Keep [view switching](../web/ui/view-switching.js) responsible for tab state and mount ordering. Honor explicit browser links, open Explorer on first launch and remember the last successful installed screen. [Routing tests](../tests/app/launch.mjs) cover blocked storage, failed loads, retry and stale completions.
- [x] Move the turn tabs, Hold, queue presentation, counts and hints into the [game HUD](../web/ui/game-hud.js). Share an [active screen owner](../web/shell/screens.js) between Family Explorer and Solver. Keep both games and the packing client alive when switching.
- [x] Bind [foreground events](../web/platform/lifecycle.js) to browser visibility, page history and Android pause and resume. Stop forecasts, interrupted gestures, Demo, Solver playback and queued physical input. [Lifecycle tests](../tests/app/lifecycle.mjs) simulate duplicate events, late replies and cached pages.
- [ ] Validate the native callbacks on the phone and check minimize, focus and close in Windows. Record behavior on memory pressure and confirm suspended input with a physical smartcube.
- [x] Capture and restore all four sessions. Keep temporary pauses separate from disposal so switching screens preserves the active games and views.
- [x] Keep the main engine available and defer the Stack It Up renderers, mesh and forecast until that game opens. Stop its forecast when leaving the screen. [Frontend smoke tests](../tests/frontend-smoke.mjs) check renderer creation.
- [ ] Measure the remaining contexts in each mode. Verify recovery on actual devices after the process is killed.
- [ ] Introduce the following service boundaries one at a time. Use ordinary module imports for rules and rendering. No per-frame native calls, JSON mesh traffic, duplicate game loop or generic command that accepts arbitrary paths or URLs.

| Service | Local development and tests | Installed implementation |
| --- | --- | --- |
| Lifecycle | Page visibility, focus and page hide | Native pause, resume, back, close, resize and memory warnings where available, deduplicated with webview events |
| Preferences and sessions | Existing storage through adapters | Validated cache loaded before startup, backed by versioned app-private files |
| Files and sharing | Blob downloads, clipboard and text fallback | Windows and Android document pickers, Android sharing and external browser for three approved links. Verify macOS separately. |
| Smartcube | Pinned Web Bluetooth module | Windows and Android share one native protocol profile, recorded replay and manual fallback. [M8](#m8-broader-bluetooth-smartcube-support) expands coverage. |

**Exit check.** Replace each service with a test double. Simulate unavailable storage, a cancelled picker, an unsupported device and a delayed worker response. Confirm all four screens work with manual input and discarded replies cannot mutate a new session.

## M3. Design for the available space and input

**Deliverable** — One application with layouts selected by available space and input capabilities. Switching layout keeps the active puzzle, gesture rules and selected controls.

| Area | Phone and narrow window | Desktop and wide tablet |
| --- | --- | --- |
| Navigation | Compact title, current screen, connection state and settings. A mode sheet exposes the four named screens with a short description. | Persistent selector or collapsible rail, keyboard shortcuts, menu access to files, settings and graphics recovery. |
| Both games | Reserve the center for the cube. Show Build, Hold, queue and score or clear count together. Keep the primary action above the bottom inset. Put optional controls in an expandable tray. | Keep split and combined layouts. Dock move buttons, preview choices and facemaps beside the board where space permits. |
| Stack It Up | Keep Hold, Undo, turn width and placement choices accessible in compact mode. Show a selected placement on tap before confirmation when several fits exist. Preserve automatic single fits and the core selector. | Keep hover, focus preview, mouse chords, inverse turns and keyboard Undo. |
| Free Placement | Keep Rotation/Translation and **Place piece** within thumb reach. Use the ghost for snapped pose feedback and expose axis steps for precision. Drag release never places. | Preserve full orbit outside the cube, button-driven steps and explicit placement on the same controller. |
| Family Explorer | Show Reset, Detected and N/6. Open a full-height packing picker. In Explode, tapping a satellite or a numbered set selector opens the same actions in a sheet, including the lock, pivot and completion result. | Keep anchored outer-cube panels and add a keyboard-accessible set list. Allow a docked filter panel without rescaling the scene during a turn. |
| Solver | One large cube at a time with persistent Start/Target tabs. The displayed tab and **Change cube** stay synchronized. Label the separate Bluetooth **Turns** destination. | Side-by-side synchronized comparison, persistent endpoint controls and a visible Stop action during playback. |
| Settings and diagnostics | Full-height searchable pages with Back, reset and safe keyboard scrolling. Provide an explicit touch action for information currently shown on hover. | Preserve search, breadcrumbs, draggable settings, seven profiles, the gyro monitor and per-view reset. |

### Layout and input tasks

**0.1.9 implementation · 18 December 2026.** The installed apps share the same layout. Games place controls beside the cube in landscape or wide windows, and above and below it in portrait. Solver keeps Start and Target on the same scale in side-by-side mode. On small boards, numbered Explode tabs and **Sets 1–6** open the same actions. See [browser evidence and the remaining hardware checks](../tests/app/DEVICE_CHECKS.md#layout-and-input-in-019).

- [x] Fix the initial Explorer overlap on narrow screens. Wrap the packing selector text and let the header and controls reserve their own rows. Use the space between them for the cube and scrollable maps. See the [three browser viewport checks](../tests/app/DEVICE_CHECKS.md#browser-evidence-from-14-december-2026). Phone safe areas and large text still need device testing.
- [x] Replace competing viewport-height deductions in [game CSS](../web/style.css) and [Explorer CSS](../web/explorer/workspace.css) with [one measured shell](../web/shell/layout.js). Allocate space for the title, available stage, controls, safe areas and keyboard. Propagate stage size into the shadow root and keep all nine facemaps reachable.
- [x] Assign [one owner per board pointer sequence](../web/input/board-pointer.js). Preserve sticker turns, background orbit, [Free Placement drags](../web/free-placement/gestures.js), calibration and scrolling. Cancel a gesture on capture loss, resize, interruption or mode change. Avoid invisible controls stealing taps above the cube.
- [x] Route Android Back and Escape through [one dismissal policy](../web/shell/back.js). Cancel the current board drag or placement preview, close an overlay or navigate up in Settings. Leave the system in charge when nothing is open.
- [x] Check [Escape and focus return](../tests/app/DEVICE_CHECKS.md#browser-checks-for-011) in a desktop browser for a search, nested settings, the screen menu and the packing picker.
- [ ] Verify Android Back on a phone with the keyboard open, nested dialogs, interrupted gestures and an unobstructed board. Repeat the full browser suite outside the restricted runner.
- [ ] Keep stable control IDs, [settings generators](DEVELOPMENT.md#edit-the-source-of-truth) and native button semantics. Target 48 CSS pixels for primary touch actions, test enlarged text, respect reduced motion, and provide text or icons for color-dependent states.

**Exit check.** Exercise 320, 360, 390 and 430 CSS-pixel widths, short landscape, a tablet split view, a resized desktop window and high DPI. Open the keyboard on the source-line field, rotate mid-drag, reach the highest Explode panel, complete an ambiguous placement and switch Solver endpoints. No clipped actions, accidental turns or state changes during reflow.

## M4. Save all four modes and recover from interruption

**Deliverable** — Closing the app or losing its process restores a consistent, playable position. The app distinguishes a committed move from an unfinished gesture.

**Current behavior in 0.1.5.** Installed apps share a native profile for preferences, the last successful screen and four independent pairs of [session records](../web/platform/session-store.js). Local browser builds use Web Storage. The [Stack It Up controller](../web/game/controller.js) captures accepted commands before animation, including core previews and Undo. The [Free Placement session](../web/free-placement/session.js) and [packing sessions](../web/explorer/sessions.js) retain their previous formats.

**Recovery checks.** An immediate browser reload recovered a held T. The Windows portable build also restored a held piece after a normal offline restart. In [0.1.2](../tests/app/DEVICE_CHECKS.md#session-saving-in-012), the user confirmed that all held pieces and saved game states were preserved. Recovery after forced termination remains untested.

### Save coordinator in 0.1.5

1. [Boot](../web/boot.js) loads the [native profile](../web/platform/profile.js) before importing settings. On first use it copies supported entries from the same WebView. It leaves the originals intact and skips Bluetooth device history. A subsequent restart reads the native files.
2. The [Rust host](../src-tauri/src/profile.rs) locks the profile and compares the expected revision token. It flushes and verifies a temporary file before renaming it to the inactive slot. It checks both generations on load, recovers the latest verified revision and protects unsupported formats.
3. Accepted changes update the in-memory cache synchronously. One asynchronous writer groups edits that arrive during a save. Pause requests a flush. A failed write shows a warning and offers Retry. Another window changing the revision blocks stale writes. Abrupt termination can lose the unacknowledged action.
4. Stop gestures and sensors on suspension. Invalidate active worker jobs and playback tokens. Rebuild views from logical state on return, then use [graphics recovery](../web/render/recovery.js) as needed. Leave Demo and Solver playback stopped. Reconnect a physical cube only by user action.

### Define what each mode owns

| Mode | Checkpoint contract |
| --- | --- |
| Stack It Up | [Game checkpoints](../web/game/checkpoint.js) include [engine words](ABI.md), `chooseNext`, the original cuts shared by stack and released segments, their origins and rotations, and all 27 solid rotations. Cold launch clears Undo. Manual puzzle imports remain undoable. Earlier local saves are readable with their original geometry limits. |
| Free Placement | Implemented in 0.1.3. The [59-word board record](ABI.md#free-placement-checkpoint) stores placement IDs, counts and last gravity plane. The [session checkpoint](../web/free-placement/checkpoint.js) adds the active pose, retained segments, previews, Hold and top-out, rule values, pool, randomizer and both random streams. |
| Family Explorer | Implemented in 0.1.4. The [checkpoint](../web/explorer/checkpoint.js) preserves source and Reset records, initial cuts, physical cells, `assemblyOrigin`, `solidRotation`, filters, locks, starter, camera, Explode menus and constraints. Grouped actions commit atomically. Detected and completions are recalculated. |
| Solver | Implemented in 0.1.4. The app restores both source lines, aligned physical cells, cameras, selected tab and smartcube destination. Compatibility is computed again. Playback stops at the last committed turn. |

**Packing recovery in 0.1.4.** The decoder verifies the dataset and the six masks and extras at each stored line, including after a source hash change. It protects a mismatched slot from replacement. Each cube keeps up to 1,024 Undo turns and Explorer keeps up to 128 complete Explode actions, with the Reset position independent of the history limit. [Automated and physical checks](../tests/app/DEVICE_CHECKS.md#packing-recovery-in-014) are tracked separately.

**Free Placement recovery in 0.1.3.** [Place piece](../web/free-placement/controller.js) settles the board, advances the queue and applies automatic Hold before the first animation frame. [Two alternating local records](../web/platform/session-store.js) keep the last good save available if the latest revision fails validation. The HUD flags unsaved progress, blocked storage and incompatible versions. [Tests](../tests/free-session.mjs) cover interrupted clears, continued random draws and gravity, top-out, failed saves and recovery. [Physical checks](../tests/app/DEVICE_CHECKS.md#free-placement-in-013) remain open.

**Import and migration.** [Backup v1](../web/platform/backup.js) carries one validated generation per saved mode and the supported settings. Preview checks file size, checksum, schemas, game data in a separate engine and catalog identity. Confirmation replaces preferences and listed sessions together. Missing modes stay on the device. The browser supports creation and preview. Restore requires an installed app with a writable profile. Keep `StackItUp-state` for single-game transfers from the legacy site. Data in other browser profiles is never migrated automatically. Native save and share pickers remain in M6.

**Exit check.** Force termination before and after a save acknowledgement, during a plane clear, in a placement choice, after a locked family replay and during Solver playback. Recover either the last complete revision or its predecessor. Compare the next 20 draws and random gravity choices after a seeded Free Placement restore. Reject corrupt or future saves without damaging the valid slot.

## M5. Control memory, frame pacing and battery use

**Deliverable** — A repeatable device benchmark and a stable default rendering profile for each supported class of device.

- [x] Share the [Jelly benchmark](performance/BROWSER_BENCHMARK.md) between browsers and installed apps. Test families **1282** and **310**, ten filter changes, scale changes, queued replacements and inverse turns. Collect build, display, OS, renderer, resource and power data as available. Report command submission separately from frame intervals.
- [x] Implement the [session recorder](../web/performance/runtime.js) for startup, per-canvas intervals, hidden and foreground periods, uploads, worker counts, context recovery and native host memory. Use it for the [mixed device circuit](../tests/app/DEVICE_CHECKS.md#device-performance-in-016).
- [ ] Collect real device reports for a cold game start, first catalog query, ten filter changes, Jelly at 40% and 100%, retained turns, six Explode satellites, both Solver views, an animated clear and a combined Crystal/Hologram profile. Record startup, p50/p95 frame time, process and GPU memory, worker count, uploads and recovery.
- [x] Suspend hidden views and Demo while preserving the shared catalog. Retain uploaded geometry, cancel obsolete replies, release geometry workers on suspension and retire a warm worker after 30 seconds of inactivity. Reuse the existing [graphics recovery](../web/render/recovery.js), [geometry cache and clipping fixes](performance/RENDERING_AUDIT.md).
- [x] Add a reversible [device quality override](../web/platform/quality.js). Cap the backing resolution and suspend decorative motion in Battery saver. Keep the seven saved appearances, backups and exported geometry independent of the choice.
- [ ] Validate the default caps on named hardware. Check peak memory during model export separately. Measure full process and GPU memory with OS tools. The native host sample and tracked GL buffers give only partial coverage.

**Automated evidence.** The 15-cycle run on both families used real Wasm and workers with simulated animation frames and WebGL. Buffer counts and bytes matched at cycles 10 and 15 and reached zero after disposal. Twenty Explorer and Solver switches preserved the selected board and paused hidden views. These checks supply no hardware frame-rate or battery measurements.

**Provisional targets.** On a named midrange phone aim for a usable game within 2 seconds, first interactive Family cube within 5 seconds and p95 frame time below 33 ms during continuous default orbit. Aim for 16.7 ms on the reference desktop. Use five cold launches and three 60-second orbit runs per device. Record the median launch times and each run's frame distribution. These are initial engineering targets, subject to the M1 baseline.

**Exit check.** Run the 15-cycle probe, compare tracked buffers at cycles 10 and 15 and verify cleanup on destruction. Follow with 20 screen switches and a 30-minute mixed session. Investigate persistent memory growth, thermal degradation or lost contexts. Verify a backgrounded app stops its own drawing and sensor activity. Report OS memory separately from the WebGL buffer counters.

## M6. Native files, sharing and smartcube support

**0.1.7 implementation · 17 December 2026.** The Windows and Android preview code is ready for the [file and hardware checks](../tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017). A Mac picker implementation still requires a Mac build. Core Bluetooth and the later iOS work are open. Packaging and replay tests cannot establish device compatibility.

### Save and share

- [x] Keep the [existing export targets](MODEL_EXPORT.md). GLB captures the settled Family cube. 3MF follows the active board, with **Change cube** selecting the Solver endpoint. Preserve assembled and spread GLB, all 27 mechanical parts and both assembly guides.
- [x] [Send exports and reports](../web/platform/documents.js) to Windows Save As or Android's [system document picker](https://developer.android.com/training/data-storage/shared/documents-files). Distinguish save success, cancellation and failure. Keep copyable game states and packing references. Android can also share models and text.
- [ ] Verify the macOS dialog. Add iOS document export or sharing during the iPhone phase.
- [x] Send bytes through a [binary bridge](https://v2.tauri.app/develop/calling-rust/) in bounded chunks if necessary. Use opaque destination handles, clean temporary files on cancellation, and handle permission denial or full storage. Open QR destinations and the optional schematic in the system browser. Preserve [mechanism attribution](../web/vendor/cube-mechanism/SOURCE.md).

**Exit check.** Reopen an exported GLB and inspect a 3MF archive from each OS. Verify names, units, physical ownership, part count and metadata against the browser fixtures. Cancel halfway through a large export, retry, and confirm no stale file is reported as saved.

### Connect a physical cube

[Provider selection](../web/platform/smartcube.js) queries the native host in an installed build. Browser development uses [Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API). Both use the same pinned library. The first [native adapter](../web/platform/native-smartcube.js) supports one service with notifications and command writes. It requests facelets and waits for decoded cube data before calibration. Manual MAC entry remains available. The [packaged replay](../tests/app/devices.mjs) reproduced 8 moves and 271 motion reports.

1. **Implemented.** Extract the provider from [bluetooth-controls.js](../web/ui/bluetooth-controls.js). Preserve the [controller's](../web/input/bluetooth-cube.js) connection, ordered event subscription, disconnect and cancellation behavior. Reuse existing replay samples for parity. Keep the browser adapter operational.
2. **Replay passed, Android connection reported.** The [phone report](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) confirms that one physical cube connected. Calibration, gesture accuracy and reconnect still need separate checks. [M8](#m8-broader-bluetooth-smartcube-support) covers additional protocols.
3. **Windows and Android implemented. Apple pending.** Implement [Windows GATT](https://learn.microsoft.com/en-us/windows/apps/develop/devices-sensors/gatt-client) and an [Android GATT](https://developer.android.com/develop/connectivity/bluetooth/ble/connect-gatt-server) adapter. Use [Tauri mobile plugins](https://v2.tauri.app/develop/plugins/develop-mobile/) for Kotlin and Swift integrations. Request applicable [Android scan and connect permissions](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions) only on Connect. For Apple, include the [Core Bluetooth usage description](https://developer.apple.com/documentation/corebluetooth) and test address resolution separately. Apple's [peer UUID](https://developer.apple.com/documentation/corebluetooth/cbpeer/identifier) cannot substitute for a device MAC. Retain manual address entry when the protocol needs it.
4. **Implemented and replayed.** Forward ordered `MOVE`, `GYRO` and `DISCONNECT` events. Preserve device and local timestamps, including null timestamps for recovered turns, quaternion axes and velocity bursts. Record monotonic capture times before crossing the bridge. Test batches and delayed delivery against [slice pairing](../web/input/slice-pairing.js). Coalesce display refreshes only after recognition has consumed the required motion samples.
5. **Controller tests passed, hardware pending.** Keep the [calibration and routing rules](BLUETOOTH.md). Only Stack It Up recognizes wide and paired slice gestures. Family receives face turns. Solver routes turns to one endpoint and gyro to both. Free Placement stays manual. Backgrounding, device loss or a target change clears pending commands. Keep diagnostics free of addresses and raw device identifiers.

**Exit check per OS and model.** Exercise permission denial, cancellation, pairing, U/F/R calibration, both resets, all face directions, slice and wide gestures, orientation drift, disconnect and reconnect. Compare a recorded sequence with the replay adapter and repeat on hardware. Require no missing or duplicate turns, no wrong-board mutations and a working manual fallback. Record device model, firmware and app build.

## M7. Package, test upgrades and release

**Deliverable** — Reproducible, versioned packages with explicit platform support and recovery instructions.

| Platform | First artifact | Release checks |
| --- | --- | --- |
| Windows x64 | NSIS installer | Sign the release. Test fresh install, resize, DPI changes, close/reopen, upgrade and uninstall. For offline installation on machines without WebView2, build the [offline installer variant](https://v2.tauri.app/distribute/windows-installer/). Account for the runtime separately. |
| macOS | Local `.app` bundle | Test offline startup on the target Mac, high-DPI resizing, trackpad input, keyboard shortcuts, file dialogs, quit and relaunch, and save retention across an update. Select the supported architectures and confirm signing and distribution before release. |
| Android arm64 | Debug APK, then signed APK for direct testing | Test a real phone, system Back, keyboard, rotation, app switching, process death, document sharing and permission revocation. Produce a signed [AAB](https://v2.tauri.app/distribute/google-play/) for a Play track if selected. |
| iOS · later | Signed iPhone test build | Repeat the packaged worker and WebGL tests. Verify safe areas, file sharing, restoration and BLE identity on hardware. |

### 0.1.8 implementation

- [x] Package the Windows x64 portable build and current-user installer with downgrade protection. Verify the installed executable, frontend identity, catalog, icons and checksums. The optional WebView2 bundle still needs a connected build and clean-machine trial.
- [x] Verify the Android ARM64 game and diagnostic pair against the previous local signer, version code and package name. Preserve the prior APKs with their checksums before replacing the current preview.
- [x] Protect an existing native save before an upgrade, reject newer writers, simulate interruptions and restore four modes through a checked backup. Include the frontend build ID and local credits in the cube dialog.
- [x] Add [package checks](../tests/app/test_packages.py), [manual desktop packaging](../.github/workflows/desktop-preview.yml), browser validation and [recovery instructions](RELEASE.md).
- [ ] Run [device upgrades and rollback](../tests/app/DEVICE_CHECKS.md#upgrade-and-recovery-in-018), the Mac build and clean offline installs. Review notices and signing per distribution channel before release.

### Continuous integration and release evidence

- [ ] **Every change.** Run the source and generation checks in [Development](DEVELOPMENT.md), `npm test`, `node tests/explorer-explode.mjs` and the separate `npm run test:browser`. The browser gate needs a working browser host. Add native Rust tests in the independent workspace and contract tests for storage, input, lifecycle and file adapters.
- [ ] **Every platform build.** Verify release contents, asset hashes, dependency notices, worker startup and file outputs in a packaged app. Check a fresh offline launch, recovery after an interrupted save and browser-to-app game import. Keep signing credentials out of the repository and out of unsigned test jobs.
- [ ] **Every release candidate.** Install over the previous build with saves in all four modes. Back up old data before migration, verify schema upgrades and simulate failure. Restore the previous binary with its matching backup. Never let an older app overwrite an unknown newer save. Keep the previous installer available.
- [ ] **Every published claim.** Record the build, supported OS and webview, physical hardware, passed checks and limitations. Keep automated replay, physical cube, real GPU and print-fit results separate. Document install, recovery, backup, support matrix and the new repository's agent workflow.

## M8. Broader Bluetooth smartcube support

**In progress, 21 December 2026.** Players should be able to choose **Connect**, pick their cube and use every input it provides without choosing a manufacturer or model. Aim to support any Bluetooth smartcube that can report compatible turns. Keep Manual available throughout.

**Starting point.** The [phone report](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) confirms one connection. The [bundled library](../tools/build.mjs) registers six protocol adapters in the 0.1.9 build. The original installed previews selected one of them, filtered scans by a single name prefix and opened one service. **Show all Bluetooth devices** widens discovery only. Keep the working connection as a regression case.

**0.1.11 implementation.** The [native endpoint list](../src-tauri/cube-profiles/smartcubes.json) covers six adapters across seven services. The [packaged tests](../tests/app/devices.mjs) exercise all 17 available recordings across five adapters. For the sixth, synthetic packets exercise the turn stream and optional motion sensor with the production decoder. This adapter receives notifications only and requires a turn and undo to connect. Turn-only U/F/R, slices, address retry and stale events after reconnect have automated coverage. The [inventory](SMARTCUBE_PROTOCOLS.md) separates remaining service variants and hardware checks from this evidence.

### Discovery and connection

- [x] Inventory the registered protocols. For each, document discovery hints, required services, reads, writes, notifications, address requirements, valid first reports and available test captures. Track additional protocols as gaps when a cube cannot be identified.
- [x] Replace the single-profile check in the [provider](../web/platform/smartcube.js) with capability discovery. Share protocol selection across [Android](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/SmartcubeRadio.kt) and [Windows](../src-tauri/src/cube/windows.rs). Use advertised hints and the selected device's services to match a decoder. Handle missing names, similar names and ambiguous matches. Keep browser replay and the planned Mac transport on the same interface.
- [x] Extend the [native bridge](../src-tauri/src/cube.rs) only for operations required by known profiles. Bind them to the selected device and active session. Keep service and characteristic access bounded. Ask for a MAC address only if the selected protocol needs it and automatic detection fails.
- [x] Verify a valid state or turn report according to the protocol before enabling input. Keep setup reports out of the puzzle. Distinguish an unsupported device from denied permission, timeout and disconnect. Allow retry without losing the position.

### Brand-neutral controls and calibration

- [x] Remove manufacturer and model references from app-authored [Bluetooth settings](../web/ui/bluetooth-controls.js), the [picker](../web/platform/native-smartcube.js), connection status, native errors, help, accessibility labels and examples. Use **Smartcube**, **Choose a cube** and **Looking for nearby cubes…**. Show each device's own advertised name in the picker so players can identify it. Give unnamed devices distinct labels. Preserve required license credits.
- [x] Support turn-only cubes. Complete U/F/R mapping without waiting for a gyro sample. Keep touch and mouse camera controls. Offer motion calibration, gyro reset, smoothing, diagnostics and motion-dependent gestures only when supported. Keep paired-turn recognition independent of optional motion data.
- [x] Normalize face direction, doubles, timestamps and motion axes before the [shared controller](../web/input/bluetooth-cube.js). Preserve [turn routing](BLUETOOTH.md#which-board-receives-input), Hold, saved positions and manual Free Placement. Clear pending input on disconnect, backgrounding or a destination change.

### Acceptance

- [x] Expand [packaged replay](../tests/app/devices.mjs) across the protocol inventory. Cover a turn-only cube, a motion-capable cube, absent address hints, an unnamed device, a non-cube and stale packets after reconnect. Test the Bluetooth interface for hard-coded brand prompts, including failure paths.
- [ ] Record [device results](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) separately by platform and protocol. Recheck the original phone connection and demonstrate a second protocol on physical hardware. Verify all six faces in both directions, supported gestures, screen changes, both Solver destinations, disconnect and reconnect. Each physical turn must reach the intended board exactly once.

**Exit check.** Account for all six bundled adapters with working tests or a documented blocker and follow-up. Demonstrate both turn-only and motion-capable play. A player with an unsupported cube receives a clear explanation and can continue manually. Publish verified capabilities separately from discovery and replay results.

## Next checks

**Continue [M8](#m8-broader-bluetooth-smartcube-support).** Recheck the original phone connection, pair a turn-only cube and run the [hardware procedure](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) on Windows and Android. Obtain a physical trace for the notification-only adapter before adding any command endpoints. Check the unrecorded variants listed in the [inventory](SMARTCUBE_PROTOCOLS.md).

1. **Windows.** Run the [0.1.7 file and cube checks](../tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017) and [the 0.1.6 performance checks](../tests/app/DEVICE_CHECKS.md#device-performance-in-016). Test [0.1.5 migration](../tests/app/DEVICE_CHECKS.md#native-profiles-in-015) in the same portable folder as the original. Verify [packing recovery](../tests/app/DEVICE_CHECKS.md#packing-recovery-in-014), [Free Placement recovery](../tests/app/DEVICE_CHECKS.md#free-placement-in-013), Hold, Escape, minimize and restore. Test a fresh installed profile separately. Complete the [four-mode checks](../tests/app/DEVICE_CHECKS.md#four-mode-circuit) and record the first usable frame.
2. **Android.** Test [document providers, sharing and smartcube reconnection](../tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017). Check [profile upgrades and transfer](../tests/app/DEVICE_CHECKS.md#native-profiles-in-015), [packing recovery](../tests/app/DEVICE_CHECKS.md#packing-recovery-in-014), both games and the [launcher and in-app logo](../tests/app/DEVICE_CHECKS.md#check-the-012-logo) after an in-place update. Run the [performance circuit](../tests/app/DEVICE_CHECKS.md#device-performance-in-016) while monitoring temperature and power.
3. **macOS.** Establish the [first packaged Mac check](../tests/app/DEVICE_CHECKS.md#macos). Record the host architecture and OS for each result.
4. **Shared development.** Complete the M4 interruption checks on disposable profiles. Verify backup transfer between Windows and Android. Repeat the [0.1.9 layout checks on devices](../tests/app/DEVICE_CHECKS.md#layout-and-input-in-019) and [performance measurements](#m5-control-memory-frame-pacing-and-battery-use) with the same saved positions. Use the [M7 upgrade checklist](../tests/app/DEVICE_CHECKS.md#upgrade-and-recovery-in-018) on disposable profiles before signing. Keep M6 hardware acceptance open until the results are recorded.
5. **Compare results.** Record offline launch, graphics recovery, memory, a sample cube notification and a file-save experiment separately on each platform. Use the results to finish the M2 lifecycle and platform services.
