# Development workflow

Run commands in the folder containing [package.json](../package.json), [Cargo.toml](../Cargo.toml) and [results.7z](../results.7z). Use the [architecture map](ARCHITECTURE.md) for ownership and the [implementation plan](IMPLEMENTATION_PLAN.md) for current verification gaps.

## Build from a checkout

The Pages workflow uses Node 22 and Rust 1.91.1. Install Node with npm, Rust through rustup, the native platform linker and 7-Zip. Windows can use `C:\Program Files\7-Zip\7z.exe`. Other installations can put `7z` or `7zz` on PATH or set `SEVEN_ZIP` to the full executable path. Linux CI installs `p7zip-full`.

```powershell
npm ci --ignore-scripts
rustup target add wasm32-unknown-unknown
npm run build
npm start
```

The install needs access to the pinned npm dependencies and smartcube source archive. The main Rust workspace builds offline. The first build verifies and converts the [packing archive](../data/README.md). Later builds can reuse the local cache. The independent [clue analyzer](../tools/packing-clues/README.md) has its own Cargo manifest and dependencies.

Use [localhost](http://127.0.0.1:4173/) with WebGL 2, WebAssembly, module workers, Web Crypto and gzip `DecompressionStream`. Use the screen fragments `#game`, `#free-placement` and `#solver`, or `?packings=classic` for the planar collection. The standalone page is [explorer/index.html](http://127.0.0.1:4173/explorer/index.html). The server uses the `PORT` environment variable or 4173. Stop it with Ctrl+C.

`npm start` has no watcher or build step. [start.ps1](../start.ps1) builds and opens port 4173. [build.mjs](../tools/build.mjs) checks generated settings, rule metadata, ABI, Wasm types, strict JS types and piece catalog, compiles release Wasm, replaces `dist/`, copies `web/`, bundles the smartcube dependency and licenses, converts data and [versions the release](../tools/version-build.mjs). Let it finish before starting tests or other builds that read or replace that directory.

## Choose the check

Start with a reproducible screen, input and expected result. Focused suites use [tools/test.mjs](../tools/test.mjs) and [the suite manifest](../tools/test-suites.json). They do not rebuild. Build first for release Wasm, distributed modules or packing data. A useful default after a source change is `npm run build` followed by the focused suite. Run individual tests from the root with `node tests/<name>.mjs`.

| Change | Start here | Additional targeted checks |
| --- | --- | --- |
| Piece identities, rules, gravity, state versions | `npm run test:core` | `cargo test --offline -p cube-stack --test core_choices` or substitute the relevant Rust test name |
| Wasm, provenance, forecast, commands | `npm run test:engine` | `npm run typecheck` and `node tests/game-controller.mjs` |
| Either game, session or screen switching | `npm run test:game` | `node tests/free-placement.mjs`, `node tests/face-map.mjs` and `node tests/group-requirements.mjs` |
| Catalog, filters, family or Solver | `npm run test:explorer` | `node tests/packing-data.mjs`, `node tests/filter-counts.mjs`, `node tests/practice-path.mjs` and `node tests/explorer-explode.mjs` |
| Preference ownership, defaults, menus | `npm run test:settings` | `node tests/settings-authoring.mjs` and both application smoke tests after a build |
| Gestures and smartcube | `npm run test:input` | `node tests/wide-turns.mjs` uses real Wasm. Record [physical checks](BLUETOOTH.md) separately. |
| Geometry preparation, GLB or 3MF | `npm run test:geometry-worker` | `node tests/model-export.mjs` and `node tests/printable-cube.mjs` |
| Shaders, outlines, lighting, meshes | `npm run test:render` | `node tests/view-appearance.mjs`, `node tests/view-effects.mjs` and actual browser inspection |
| Release or cross-cutting change | `npm test` followed by `npm run test:browser` | Check the Pages selection below. Run `node tests/explorer-explode.mjs` separately for the packer. |

`npm test` runs the `all` array, starting with a build. The runner prints each command, inherits its output and stops at the first failure. The aggregate does **not** include `tests/real-browser.mjs` or `tests/explorer-explode.mjs`. The smoke tests `frontend-smoke.mjs` and `explorer-smoke.mjs` import real modules with [mock DOM/WebGL](../tests/fixtures/browser.mjs). Keep each in its own process.

## Reproduce the Pages checks

[pages.yml](../.github/workflows/pages.yml) runs on pushes to `main` and manual dispatch. It has a separate test list. Its build job uploads `dist/` only after the browser gate. The dependent deployment job publishes that artifact. A local run does not deploy.

The following PowerShell sequence follows the workflow's checks after dependency and toolchain installation. For exact Rust parity install `rustup toolchain install 1.91.1 --profile minimal --target wasm32-unknown-unknown` and use `$env:RUSTUP_TOOLCHAIN = '1.91.1'` in that shell. Use Node 22 for parity. Host OS, installed browser and graphics support can still differ from Ubuntu CI.

```powershell
$checks = @(
  'node tools/check-conflicts.mjs'
  'node tools/generate-pieces.mjs --check'
  'node tests/piece-catalog.mjs'
  'node tools/test.mjs settings'
  'cargo test --workspace --offline'
  'node tools/build.mjs'
  'node tests/engine-contract.mjs'
  'node tests/frontend-smoke.mjs'
  'node tests/packing-data.mjs'
  'node tests/packing-performance.mjs'
  'node tests/model-export.mjs'
  'node tests/explorer-model.mjs'
  'node tests/official-presentation.mjs'
  'node tests/explorer-smoke.mjs'
  'node tests/family-exploration.mjs'
  'node tests/version-build.mjs'
  'node tests/render-performance.mjs'
  'node tests/spatial-rendering.mjs'
  'node tests/solid-identities.mjs'
  'node tests/real-browser.mjs'
)
foreach ($check in $checks) {
  $program, $arguments = $check -split ' ', 2
  $commandArgs = $arguments -split ' '
  Write-Host "> $check"
  & $program @commandArgs
  if ($LASTEXITCODE -ne 0) { throw "Failed ($LASTEXITCODE) running $check" }
}
```

[The browser test](../tests/real-browser.mjs) starts its own loopback server and isolated headless Chrome or Edge profile with software WebGL. Set `BROWSER_PATH` to an installed executable if auto-detection fails. The harness supplies explicit scenario preferences and a Bluetooth replay adapter. It exercises loading, navigation, narrow layouts, appearances, export, playback controls and graphics recovery. It cannot establish hardware GPU speed or pair a physical device.

## Edit the source of truth

| Edit | Regenerate | Derived files or consumers |
| --- | --- | --- |
| [Piece definitions](../data/pieces.json) | `npm run catalog:generate` | `crates/puzzle-core/src/pieces.rs`, `web/engine/pieces.js` |
| [Snapshot and events](../data/engine-abi.json) | `node tools/generate-abi.mjs` | `src/abi_layout.rs`, `web/engine/snapshot.js` and `snapshot.d.ts` |
| [Rules and state framing](../data/game-contract.json) | `node tools/generate-game-contract.mjs` | `crates/puzzle-core/src/game_contract.rs` and `web/engine/game-contract.js` |
| [Native exports](../src/abi.rs) | `npm run types:generate` | `web/engine/wasm-exports.d.ts`. Check signatures with `npm run typecheck`. |
| `data/{appearance,display,controls,orbit}-settings.json` and marked control sources | `npm run settings:generate` | `web/ui/*-schema.js`, marked HTML and CSS blocks, picker counts, setup draft and embedded Explorer routes |
| [Defaults](../web/ui/startup-defaults.js), control inventory or routes | `node tools/generate-setting-ids.mjs` | [Setting IDs](SETTING_IDS.md). Changing only a value generally leaves the index unchanged. |
| Updated transition walkthrough | `node tools/import-transition-branches.mjs ../tetracube-transitions/tetracube-transitions.html` | `web/explorer/transition-branches.js`. The sibling input is only needed to reimport. Regenerate settings, then the SID index. |

For settings, edit the live `gameplaySettings` section of [web/index.html](../web/index.html), the source groups of [Explorer HTML](../web/explorer/index.html) and [Explorer route definitions](../web/ui/explorer-settings-routes.js). Edit `web/ui/game-settings.css` and `web/ui/explorer-settings.css` for generated navigation styles, and `web/ui/settings-components.css` for shared components. [Filter counts](../web/explorer/filter-counts.js) owns count definitions and presets. The generated slots are checked into source control. Review the resulting diff and run `npm run test:settings`.

The QR dialog uses the two PNGs in `web/images/`. [The header test](../tests/topbar.mjs) compares them byte-for-byte with the PNGs under `docs/` and checks both destinations. [generate-qr.py](../tools/generate-qr.py) handles the separate SVG files.

## Troubleshooting and release

- **Stale generated file.** Use the matching command above. A stale SID index is checked by the settings suite independently of the build. Rebuilding alone cannot repair a stale source file.
- **Failed command.** Rerun the printed command directly. For native failures, for example, use `cargo test --offline -p cube-stack --test modes -- --nocapture`. For browser failures, keep the last passing step and the full exception or process log. A closed debugging pipe during launch requires checking browser startup before attributing it to a page.
- **Failed packing load.** Run `node tools/verify-data-source.mjs`, check 7-Zip, then rebuild. Check `dist/build-info.json` and its `assets` directory. Serve `.bin.gz` files as raw bytes. Browser code validates compressed sizes and hashes before decompression.
- **Static deployment.** Publish the entire finished `dist/` with Wasm served as `application/wasm`. The integrated and standalone HTML entry points use a common content-hashed release tree. Keep relative asset URLs for Pages subpaths. A hard refresh can clear an old entry page.
- **Portable archive.** `python tools/package.py` rebuilds and writes `../stack-it-up-rust.zip` under a `stack-it-up/` prefix. It skips `.git`, `target`, `node_modules`, `__pycache__` and `.packing-cache`. It walks the filesystem independently of Git ignore rules, so use a clean source tree to avoid bundling multi-gigabyte analysis output or local logs.
- **Documentation.** Follow links from the [README](../README.md), verify any command lists against the manifest and workflow, then run `node tools/generate-setting-ids.mjs --check`, `node tools/check-conflicts.mjs` and `git diff --check`. Rebuild for in-app help or files under `web/`.

For measurements see the [browser benchmark](performance/BROWSER_BENCHMARK.md) and [Jelly audit](performance/RENDERING_AUDIT.md). Keep benchmark reports separate from functional smoke results.
