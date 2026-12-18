# Stack It Up standalone project guide

Work in this repository unless the user names another checkout. The [README](README.md) maps the four screens. Match the requested behavior to the current source, relevant tests and saved-state contracts. Keep refactors separate from gameplay changes.

## Standalone boundaries

- Develop the installed apps in `stack-it-up-app`. Windows, macOS and Android are the primary targets. iOS follows later. Start with [native setup](STANDALONE.md) and [the standalone plan](docs/STANDALONE_APP_PLAN.md). Track actual builds and device results separately from planned support.
- The browser is a local development and regression tool. Keep the [validation workflow](.github/workflows/validate-app.yml) free of Pages deployment. Leave the sibling web checkout, live site and its retirement to the owner. See [transition tasks](docs/STANDALONE_APP_PLAN.md#retiring-the-website) for QR links and existing saves.
- Use the local CLI via `npm run tauri -- ...`. Keep the native host and its lockfile in `src-tauri/`, separate from the offline Wasm workspace. Keep rules, geometry and the four modes shared with the browser build.
- After a build, run `npm run test:app` and `cargo test --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol` to compare embedded assets with the verified release. Run builds serially. Use [the device sheet](tests/app/DEVICE_CHECKS.md) to record runtime evidence.
- Keep [launch preferences](web/platform/launch.js) separate from [screen routing and recovery](web/shell/navigation.js). Preserve explicit browser routes, the installed last-screen preference and both catalog-free game entry points. Check `node tests/app/launch.mjs` after a build. Run `node tests/game-controller.mjs` when changing save timing.
- Keep [host events](web/platform/lifecycle.js) separate from [screen ownership](web/shell/screens.js) and [Back handling](web/shell/back.js). Guard delayed callbacks after a pause. Run `node tests/app/lifecycle.mjs` after building and `node tests/bluetooth-cube.mjs` for input changes. Test native Back and real backgrounding separately on the phone.
- Follow [packaging and recovery](docs/RELEASE.md) for a version bump. Run `python tests/app/test_packages.py`, verify the generated manifests and preserve earlier installers and APK pairs. Keep release keys separate from preview jobs. Record any untested platforms or update paths.
- The [Android project](src-tauri/gen/android/) contains the activity, launcher resources and Gradle wrapper. Preserve them when updating Tauri. Use [the Windows helper](tools/android-preview.cmd) for the local toolchain or [the preview builder](tools/android-preview.py) with a configured SDK. The [Android preview job](.github/workflows/android-preview.yml) runs only on manual dispatch. Keep `.android-local/`, generated bindings, APKs and signing material out of source control. Record [phone results](tests/app/DEVICE_CHECKS.md#android-phone) separately.

## Before editing

1. Use the [development guide](docs/DEVELOPMENT.md) to find the owner, generator and smallest meaningful test. Check local changes and preserve unrelated work. Use the [architecture map](docs/ARCHITECTURE.md) when behavior crosses modules.
2. Reproduce the symptom in the relevant screen, input mode and settings profile. Distinguish Stack It Up from Free Placement, embedded Explorer from standalone Explorer, and Solver Start from Target.
3. Check [delivery status](docs/IMPLEMENTATION_PLAN.md), [settings migration](docs/SETTINGS_REFACTOR_PLAN.md) or [maintenance notes](docs/MAINTENANCE_NOTES.md) for remaining constraints. Historical measurements and retired controls describe earlier work.

## Ownership and verification

- Keep Stack It Up rules in `crates/puzzle-core/`. Free Placement owns its queue and gestures in `web/free-placement/` and uses a separate Rust board through `src/abi.rs`. Preserve [ABI, save and share formats](docs/ABI.md).
- Preserve source-line IDs, handedness, physical ownership, coordinate frames and move numbering. Colors, detected letters and retained surfaces can change independently. Check both the [Explorer guide](docs/EXPLORER.md) and [data contract](data/README.md) for packing changes.
- Edit source schemas, authored defaults and canonical HTML/CSS sections. Regenerate their outputs with the [documented commands](docs/DEVELOPMENT.md). Keep SIDs stable. Leave `dist/`, caches and offline enumeration output out of source edits.
- Run the nearest regression checks. Build before tests reading Wasm or `dist/`. Keep builds serial with consumers of the release tree. `npm test` and `npm run test:browser` are separate. Exercise Explode directly with `node tests/explorer-explode.mjs`.
- Update the affected guide when behavior, ownership, commands or plan status changes. Report checks run, failures and remaining verification. Distinguish mocked UI, actual browser behavior, hardware GPU measurements, physical smartcube tests and print fit.
