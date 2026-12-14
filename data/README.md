# Stack It Up data sources

This directory holds source schemas and offline analysis. The browser receives a versioned packing index and family chunks generated from the repository's [results.7z](../results.7z). Both Explorer and Solver use that release. Neither the original CodePen data nor a remote catalog service is needed.

| Source | Role |
| --- | --- |
| [source.json](source.json) | Pins the source archive, SHA-256, five member names, dataset ID and expected counts |
| [pieces.json](pieces.json) | Nine physical shapes, IDs, seeds and colors for the shared [piece catalog](../docs/3d-implementation.md) |
| [engine-abi.json](engine-abi.json) and [game-contract.json](game-contract.json) | Fixed snapshot/event layout, rule bits, native save framing and share metadata. See [ABI](../docs/ABI.md). |
| [Appearance](appearance-settings.json), [display](display-settings.json), [controls](controls-settings.json), [orbit](orbit-settings.json) | Settings metadata and validation. [Startup defaults](../docs/SETTINGS_DEFAULTS.md) apply authored overrides. |
| [self-symmetric-packings.json](self-symmetric-packings.json) | Separate 397-record export with source metadata and archive hash. The live index keeps mirror-related source records. |

## Catalog identity

**tetracubes-v2** contains **1,871,891 source lines in 2,605 families**. A source line is a one-based packing ID. Family 562 contains the official line 50152. Its full collection has 1,170 members, 868 with spatial pieces and 302 planar-only members. Classic applies the planar restriction to the same source lines. Old dataset numbers such as 77451 describe a different enumeration.

Each record has six disjoint four-cell masks plus three extras. A cell's bit is `x*9+y*3+z`, with coordinates from 0 to 2. The archive's `schema.json` defines composition scores and face-bit order. Lowercase planar letters mark non-facebound placements. Lowercase `j` and `s` represent J/L and S/Z. Lowercase spatial `b`, `d` and `f` indicate a core-containing Branch, Right Screw or Left Screw. A [copied packing reference](../docs/EXPLORER.md) includes dataset, version, source line and code.

## Build and verify

[Setup](../docs/DEVELOPMENT.md) covers 7-Zip and toolchains. From the repository root, run the following.

```powershell
node tools/verify-data-source.mjs
npm run build
node tests/packing-data.mjs
node tests/packing-performance.mjs
```

[build-packing-data.mjs](../tools/build-packing-data.mjs) verifies the archive before consulting the cache. For a new conversion it extracts `families.csv`, `membership.csv`, `piece_catalog.csv`, `refined_families.txt` and `schema.json`. It validates masks, identities, counts, metadata and family membership before writing the manifest and gzip-compressed members.

The ignored `.packing-cache/<version>/` has `source/` and `built/` directories. The version combines an archive digest prefix and a compiler digest derived from the converter and [puzzle-shapes.js](../web/explorer/puzzle-shapes.js). It differs from the whole-app release hash. A warm build can reuse converted files. Keep the archive and source manifest together in Git. Leave expanded inputs, caches and `dist/` out of commits.

[version-build.mjs](../tools/version-build.mjs) moves the generated data into the release namespace. Read `dist/build-info.json` and append `/explorer/data/manifest.json` to its `assets` value under `dist/`. The root `dist/explorer/data/` is a staging location. The browser [loader](../web/explorer/asset-loader.js) checks compressed sizes and SHA-256 hashes before gzip decoding and verifies the expanded byte counts. Static hosts should serve the gzip files unchanged.

## Runtime format

All multibyte integers are little-endian. [data-worker.js](../web/explorer/data-worker.js) loads the manifest and index, then serializes requests. [data-store.js](../web/explorer/data-store.js) reuses a 32-bit selection buffer and evicts older decoded families when adding an entry would exceed eight families or 24 MiB.

| Asset | Layout |
| --- | --- |
| `manifest.json` | Format and dataset versions, source hash, counts, strides, piece catalog, identity bags, family invariants, source schema and per-asset integrity metadata |
| `index.bin.gz` | 20 bytes per row. Family and bag IDs at 0 and 2, flags at 4, spatial/core/spanning masks at 5–7, extra-location and shape flags at 8–9, six ASCII identities at 10–15 and within-family index at 16 |
| `family-<id>.bin.gz` | 16 bytes per row. A 32-bit source line followed by six 16-bit piece catalog references |

[Transition branches](../web/explorer/transition-branches.js) are imported separately from the transition walkthrough. [Filter counts](../web/explorer/filter-counts.js) applies the six physical-set descriptors, excluding extras. See [regeneration instructions](../docs/DEVELOPMENT.md) for the importer and picker markup.

The [clue analyzer](../tools/packing-clues/README.md) reads the extracted source. Its [completed free-shape summary](../packing-clues-free.summary.json) and per-target JSONL are offline results. They do not feed the browser build.
