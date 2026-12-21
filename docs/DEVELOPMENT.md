# Development workflow

Run commands in the folder containing [package.json](../package.json), [Cargo.toml](../Cargo.toml) and [results.7z](../results.7z). Use the [architecture map](ARCHITECTURE.md) for ownership and the [implementation plan](IMPLEMENTATION_PLAN.md) for current verification gaps.

Develop the Windows, macOS and Android apps in this checkout. Keep the local browser preview for rapid iteration and repeatable tests. Validate platform behavior in the corresponding installed build. The [release plan](STANDALONE_APP_PLAN.md#m7-package-test-upgrades-and-release) tracks packaging and future iOS work.

## Build from a checkout

The [standalone workflow](../.github/workflows/validate-app.yml) uses Node 22, Rust 1.91.1 and Python 3.12. The packaging tools require Python 3.11 or newer. Install Node with npm, Rust through rustup, the native platform linker and 7-Zip. Windows can use `C:\Program Files\7-Zip\7z.exe`. Other installations can put `7z` or `7zz` on PATH or set `SEVEN_ZIP` to the full executable path. For the native targets, follow [standalone setup](../STANDALONE.md).

```powershell
npm ci --ignore-scripts
rustup target add wasm32-unknown-unknown
npm run build
npm start
```

The install needs access to the pinned npm dependencies and smartcube source archive. The main Rust workspace builds offline. The first build verifies and converts the [packing archive](../data/README.md). Later builds can reuse the local cache. The independent [clue analyzer](../tools/packing-clues/README.md) has its own Cargo manifest and dependencies.

Use [localhost](http://127.0.0.1:4173/) with WebGL 2, WebAssembly, module workers, Web Crypto and gzip `DecompressionStream`. Use the screen fragments `#game`, `#free-placement`, `#explorer` and `#solver`, or `?packings=classic` for the planar collection. The standalone page is [explorer/index.html](http://127.0.0.1:4173/explorer/index.html). The server uses the `PORT` environment variable or 4173. Stop it with Ctrl+C.

`npm start` has no watcher or build step. [start.ps1](../start.ps1) builds and opens port 4173. [build.mjs](../tools/build.mjs) checks generated settings, rule metadata, ABI, Wasm types, strict JS types and piece catalog, compiles release Wasm, replaces `dist/`, copies `web/`, bundles the smartcube dependency and licenses, converts data and [versions the release](../tools/version-build.mjs). Let it finish before starting tests or other builds that read or replace that directory.

## Choose the check

Start with a reproducible screen, input and expected result. Focused suites use [tools/test.mjs](../tools/test.mjs) and [the suite manifest](../tools/test-suites.json). They do not rebuild. Build first for release Wasm, distributed modules or packing data. A useful default after a source change is `npm run build` followed by the focused suite. Run individual tests from the root with `node tests/<name>.mjs`.

| Change | Start here | Additional targeted checks |
| --- | --- | --- |
| Piece identities, rules, gravity, state versions | `npm run test:core` | `cargo test --offline -p cube-stack --test core_choices` or substitute the relevant Rust test name |
| Wasm, provenance, forecast, commands | `npm run test:engine` | `npm run typecheck` and `node tests/game-controller.mjs` |
| Either game, session or screen switching | `npm run test:game` | `node tests/free-session.mjs` exercises restart and interrupted clears. Use `node tests/face-map.mjs` and `node tests/group-requirements.mjs` for display changes. |
| Board layout, mode switching or interrupted gestures | `node tests/app/layout.mjs` and `node tests/mouse-bindings.mjs` | Build first for `node tests/packing-sessions.mjs` and `npm run test:browser`. Check [phone rotation and desktop resizing](../tests/app/DEVICE_CHECKS.md#layout-and-input-in-019) separately. |
| App launch, pause, resume, Back or Escape | `npm run test:app` after `npm run build:app` | `node tests/app/lifecycle.mjs`, `node tests/bluetooth-cube.mjs` and [phone interruption checks](../tests/app/DEVICE_CHECKS.md#check-the-011-update) |
| Native profiles, migrations, backups or saved geometry | `node tests/app/profile.mjs` and `node tests/packing-sessions.mjs` after rebuilding | `cargo test --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` checks real files. Follow the [device sheet](../tests/app/DEVICE_CHECKS.md#native-profiles-in-015) for updates, termination and transfer. Keep the host and frontend key lists in sync. |
| Catalog, filters, family or Solver | `npm run test:explorer` | `node tests/packing-sessions.mjs` checks restart and interrupted playback. Use `node tests/packing-data.mjs`, `node tests/filter-counts.mjs`, `node tests/practice-path.mjs` and `node tests/explorer-explode.mjs` for their individual contracts. |
| Preference ownership, defaults, menus | `npm run test:settings` | `node tests/settings-authoring.mjs` and both application smoke tests after a build |
| Native documents, sharing, BLE or smartcube adapter | `node tests/app/devices.mjs` after building | Follow with `npm run test:app`, native tests and [real-device checks](../tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017). |
| Gestures and smartcube | `npm run test:input` | `node tests/wide-turns.mjs` uses real Wasm. Record [physical checks](BLUETOOTH.md) separately. |
| Geometry preparation, GLB or 3MF | `npm run test:geometry-worker` | `node tests/model-export.mjs` and `node tests/printable-cube.mjs` |
| Shaders, outlines, lighting, meshes | `npm run test:render` | `node tests/view-appearance.mjs`, `node tests/view-effects.mjs` and actual browser inspection |
| Packages, version checks or signing identity | `python tests/app/test_packages.py` | Follow [packaging and recovery](RELEASE.md). Run the [desktop](../.github/workflows/desktop-preview.yml) and Android preview jobs on demand. Verify output with `python tools/preview.py <manifest>`. |
| Release or cross-cutting change | `npm test` followed by `npm run test:browser` | Check the native build below. Run `node tests/explorer-explode.mjs` separately for the packer. |

`npm test` runs the `all` array, starting with a build. The runner prints each command, inherits its output and stops at the first failure. The aggregate does **not** include `tests/real-browser.mjs` or `tests/explorer-explode.mjs`. The smoke tests `frontend-smoke.mjs` and `explorer-smoke.mjs` import real modules with [mock DOM/WebGL](../tests/fixtures/browser.mjs). Keep each in its own process.

### Trace an interruption

The [Android activity](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/MainActivity.kt) forwards pause, resume and a cancellable Back event to the WebView. [Lifecycle handling](../web/platform/lifecycle.js) combines those events with page visibility and navigation. A visible page still waits for a paused activity to resume. Losing focus alone cancels input.

The [screen host](../web/shell/screens.js) decides which controller is active. Family Explorer and Solver share one owner. The [game HUD](../web/ui/game-hud.js) updates independently of the render loop. Check [Back handling](../web/shell/back.js) for dismissal order. Escape follows the same path if the focused control has not handled it. Use a real phone to verify that an unhandled press reaches Android.

## Reproduce Windows validation

[validate-app.yml](../.github/workflows/validate-app.yml) checks pushes, pull requests and manual runs. There is no publish step. Use Node 22, the Rust 1.91.1 MSVC toolchain with the Wasm target, 7-Zip and WebView2. The host needs access to the locked Rust dependencies on the first build.

```powershell
npm.cmd ci --ignore-scripts
node tools/check-conflicts.mjs
python tests/app/test_packages.py
npm.cmd run app:icons
npm.cmd test
node tests/explorer-explode.mjs
npm.cmd run test:app
cargo test --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol
npm.cmd run app:build -- --debug
npm.cmd run test:browser
```

Run each command after the previous one succeeds. `npm test` builds `dist/`. `npm run test:app` checks the release assets, worker recovery and [launch behavior](../tests/app/launch.mjs). It covers denied storage, retry, game access and a late failure after a screen change. The Rust tests read Tauri's embedded assets. The debug build produces an executable and rebuilds the frontend. The final step runs the separate real-browser suite. Run [device checks](../tests/app/DEVICE_CHECKS.md) separately.

[The browser test](../tests/real-browser.mjs) starts its own loopback server and isolated headless Chrome or Edge profile with software WebGL. Set `BROWSER_PATH` to an installed executable if auto-detection fails. The harness supplies explicit scenario preferences and a Bluetooth replay adapter. It exercises loading, navigation, narrow layouts, appearances, export, playback controls and graphics recovery. It cannot establish hardware GPU speed or pair a physical device.

If the browser's GPU process exits with `-1073741790` before game startup in a restricted session, compare the same build in a normal Windows terminal. For Brave installed in Program Files, use **Command Prompt** from the project root.

```cmd
set "BROWSER_PATH=C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
echo %BROWSER_PATH%
npm.cmd run test:browser
```

Keep the executable path with the result. The final line reports the browser's user agent. A complete run ends with `PASS: real` and the tab reuse and recovery summary. The two context loss and restoration checks are intentional. Record the [packaged app result](../tests/app/DEVICE_CHECKS.md) separately.

## Edit the source of truth

| Edit | Regenerate | Derived files or consumers |
| --- | --- | --- |
| [Piece definitions](../data/pieces.json) | `npm run catalog:generate` | `crates/puzzle-core/src/pieces.rs`, `web/engine/pieces.js` |
| [Snapshot and events](../data/engine-abi.json) | `node tools/generate-abi.mjs` | `src/abi_layout.rs`, `web/engine/snapshot.js` and `snapshot.d.ts` |
| [Rules and state framing](../data/game-contract.json) | `node tools/generate-game-contract.mjs` | `crates/puzzle-core/src/game_contract.rs` and `web/engine/game-contract.js` |
| [Native exports](../src/abi.rs) | `npm run types:generate` | `web/engine/wasm-exports.d.ts`. Check signatures with `npm run typecheck`. |
| `data/{appearance,display,controls,orbit}-settings.json` and marked control sources | `npm run settings:generate` | `web/ui/*-schema.js`, marked HTML and CSS blocks, picker counts, setup draft and embedded Explorer routes |
| [Defaults](../web/ui/startup-defaults.js), control inventory or routes | `node tools/generate-setting-ids.mjs` | [Setting IDs](SETTING_IDS.md) and the [in-app lookup](../web/ui/setting-ids.generated.js). Changing only a value generally leaves the index unchanged. |
| Updated transition walkthrough | `node tools/import-transition-branches.mjs ../tetracube-transitions/tetracube-transitions.html` | `web/explorer/transition-branches.js`. The sibling input is only needed to reimport. Regenerate settings, then the SID index. |

For settings, edit the live `gameplaySettings` section of [web/index.html](../web/index.html), the source groups of [Explorer HTML](../web/explorer/index.html) and [Explorer route definitions](../web/ui/explorer-settings-routes.js). Edit `web/ui/game-settings.css` and `web/ui/explorer-settings.css` for generated navigation styles, and `web/ui/settings-components.css` for shared components. [Filter counts](../web/explorer/filter-counts.js) owns count definitions and presets. The generated slots are checked into source control. Review the resulting diff and run `npm run test:settings`.

The [cube artwork](../src-tauri/app-icon.svg) follows the Explorer reference for family 2570, line 1597286. The frontend build copies it into the versioned assets for the title bar, startup card and tab icon. After changing the SVG, run `npm run app:icons` to [generate native icons](../tools/generate-app-icons.mjs) and rebuild the app. Android's adaptive foreground has extra space around the cube for launcher masks. Keep the generated Android resources in `src-tauri/gen/android/app/src/main/res/` synchronized with the artwork.

The cube button still opens the QR dialog. Its two PNGs live in `web/images/`. [The header test](../tests/topbar.mjs) compares them byte-for-byte with the PNGs under `docs/` and checks both destinations. [generate-qr.py](../tools/generate-qr.py) handles the separate QR SVG files. During the [website transition](STANDALONE_APP_PLAN.md#retiring-the-website), review the links in [the header](../web/index.html), both image formats and the test expectations together. Scan the final codes on a phone.

The [Android preview workflow](../.github/workflows/android-preview.yml) and the Windows command `tools\android-preview.cmd` use [one builder](../tools/android-preview.py) for the diagnostic and game APKs. It runs [the APK inspector](../tests/app/check-apk.py) against each matching frontend, checks alignment and compares the signing certificates. The [Android activity](../src-tauri/gen/android/app/src/main/java/io/github/jazzerthighs/stackitup/MainActivity.kt) handles insets for both entry pages. See [Android setup](../STANDALONE.md#android-arm64) for prerequisites and [phone checks](../tests/app/DEVICE_CHECKS.md#android-phone) for runtime acceptance.

## Troubleshooting and release

- **Stale generated file.** Use the matching command above. A stale SID index is checked by the settings suite independently of the build. Rebuilding alone cannot repair a stale source file.
- **Failed command.** Rerun the printed command directly. For native failures, for example, use `cargo test --offline -p cube-stack --test modes -- --nocapture`. For browser failures, keep the last passing step and the full exception or process log. A closed debugging pipe during launch requires checking browser startup before attributing it to a page.
- **Failed packing load.** On the integrated page, select **Retry loading packings**. Both games remain usable while the catalog is unavailable. For a repeat failure run `node tools/verify-data-source.mjs`, check 7-Zip, then rebuild. Check `dist/build-info.json` and its `assets` directory. Serve `.bin.gz` files as raw bytes. Browser code validates compressed sizes and hashes before decompression.
- **Static web preview.** Serve the entire finished `dist/` with Wasm served as `application/wasm`. The integrated and standalone HTML entry points use a common content-hashed release tree. Keep relative asset URLs so a subpath or embedded origin works. A hard refresh can clear an old entry page.
- **Portable archive.** The inherited web utility `tools/package.py` writes a sibling archive with the same name as the upstream utility. Keep it out of native release work. Use the [native build](../STANDALONE.md) instead.
- **Documentation.** Follow links from the [README](../README.md), verify any command lists against the manifest and workflow, then run `node tools/generate-setting-ids.mjs --check`, `node tools/check-conflicts.mjs` and `git diff --check`. Rebuild for in-app help or files under `web/`.

The [performance benchmark](performance/BROWSER_BENCHMARK.md) runs inside an installed app and from `npm run bench:browser`. Both launch the same isolated page. After a build, `node tests/app/performance.mjs` runs one simulated cycle per family and a background cancellation. Append `--full` to check the 10-to-15 cycle buffer plateau. `node tests/explorer-worker-smoke.mjs` exercises worker retirement, wake and retained geometry. `node tests/packing-sessions.mjs` includes twenty screen switches. `npm run bench:report -- path/to/report.json` reads both benchmark and session reports. Keep [hardware measurements](../tests/app/DEVICE_CHECKS.md#device-performance-in-016), the [Jelly audit](performance/RENDERING_AUDIT.md) and functional smoke tests separate.
