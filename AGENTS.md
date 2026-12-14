# Stack It Up project guide

Work in this repository unless the user names another checkout. The [README](README.md) maps the four screens. Match the requested behavior to the current source, relevant tests and saved-state contracts. Keep refactors separate from gameplay changes.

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
