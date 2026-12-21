# Stack It Up data sources

This directory holds source schemas and offline analysis. The browser receives a versioned packing index and family chunks generated from the repository's [results.7z](../results.7z). Both Explorer and Solver use that release. Neither the original CodePen data nor a remote catalog service is needed.

| Source | Role |
| --- | --- |
| [source.json](source.json) | Pins the annotated archive, the original archive hash, five member names, dataset ID and expected counts |
| [pieces.json](pieces.json) | Nine physical shapes, IDs, seeds and colors for the shared [piece catalog](../docs/3d-implementation.md) |
| [engine-abi.json](engine-abi.json) and [game-contract.json](game-contract.json) | Fixed snapshot/event layout, rule bits, native save framing and share metadata. See [ABI](../docs/ABI.md). |
| [Appearance](appearance-settings.json), [display](display-settings.json), [controls](controls-settings.json), [orbit](orbit-settings.json) | Settings metadata and validation. [Startup defaults](../docs/SETTINGS_DEFAULTS.md) apply authored overrides. |
| [self-symmetric-packings.json](self-symmetric-packings.json) | Original 397-record export used to verify the self-symmetric markers during conversion |

## Catalog identity

**tetracubes-v2** contains **1,871,891 source lines in 2,605 families**. A source line is a one-based packing ID. Family 562 contains the official line 50152. Its full collection has 1,170 members, 868 with spatial pieces and 302 planar-only members. Classic applies the planar restriction to the same source lines. Old dataset numbers such as 77451 describe a different enumeration.

Each record has six disjoint four-cell masks plus three extras. A cell's bit is `x*9+y*3+z`, with coordinates from 0 to 2. The archive's `schema.json` defines composition scores and face-bit order. Lowercase planar letters mark non-facebound placements. Lowercase `j` and `s` represent J/L and S/Z. Lowercase spatial `b`, `d` and `f` indicate a core-containing Branch, Right Screw or Left Screw. A [copied packing reference](../docs/EXPLORER.md) includes dataset, version, source line and code.

## Mirror references

In `results.7z`, every packing row in `refined_families.txt` ends with `mirror=<source line>` or `mirror=self`. The last column of `membership.csv` is `mirror_line` with the same number or `self`. A line number always identifies the original one-based source record. Headers, bag summaries and blank lines do not count toward it. Both members of each pair retain their own masks, identities and family assignments.

A reflection may be followed by any proper cube rotation and a permutation of the six sets. The extras stay a separate group. The 397 self-symmetric records match their own reflections. Of the 935,747 distinct pairs, 565,815 are within one family and 369,932 span two families. The arrangement of centers can distinguish a family from its reflection. For example, line 90 in family 8 reflects to line 322620 in family 25.

The offline generator lives in the sibling folder `stack-it-up-mirror-index`. With that folder present, run `node ../stack-it-up-mirror-index/index.mjs --check` from this checkout to recompute the pairs and check the archive. Use `--write` to regenerate the fields and update the pin. Normal builds consume the checked-in archive directly. The original hash identifies the unchanged reference export. The annotated archive hash selects a new cache. Existing saves revalidate the original line, family, masks and extras.

## Build and verify

[Setup](../docs/DEVELOPMENT.md) covers 7-Zip and toolchains. From the repository root, run the following.

```powershell
node tools/verify-data-source.mjs
npm run build
node tests/packing-data.mjs
node tests/packing-performance.mjs
```

[build-packing-data.mjs](../tools/build-packing-data.mjs) verifies the archive before consulting the cache. For a new conversion it extracts `families.csv`, `membership.csv`, `piece_catalog.csv`, `refined_families.txt` and `schema.json`. It validates masks, identities, counts, metadata, family membership, reciprocal mirror references and the self-symmetric line set before writing the manifest and gzip-compressed members. [The data test](../tests/packing-data.mjs) independently checks the geometry of every pair and self-match against the built assets.

The ignored `.packing-cache/<version>/` has `source/` and `built/` directories. The version combines an archive digest prefix and a compiler digest derived from the converter and [puzzle-shapes.js](../web/explorer/puzzle-shapes.js). It differs from the whole-app release hash. A warm build can reuse converted files. Keep the archive and source manifest together in Git. Leave expanded inputs, caches and `dist/` out of commits.

[version-build.mjs](../tools/version-build.mjs) moves the generated data into the release namespace. Read `dist/build-info.json` and append `/explorer/data/manifest.json` to its `assets` value under `dist/`. The root `dist/explorer/data/` is a staging location. The browser [loader](../web/explorer/asset-loader.js) checks compressed sizes and SHA-256 hashes before gzip decoding and verifies the expanded byte counts. Static hosts should serve the gzip files unchanged.

## Runtime format

All multibyte integers are little-endian. [data-worker.js](../web/explorer/data-worker.js) loads the manifest and index, then serializes requests. [data-store.js](../web/explorer/data-store.js) reuses a 32-bit selection buffer and evicts older decoded families when adding an entry would exceed eight families or 24 MiB.

| Asset | Layout |
| --- | --- |
| `manifest.json` | Format and dataset versions, source hash, counts, strides, piece catalog, identity bags, family invariants, source schema and per-asset integrity metadata |
| `index.bin.gz` | Format 2 uses 24 bytes per row. Family and bag IDs at 0 and 2, flags at 4, spatial/core/spanning masks at 5-7, extra-location and shape flags at 8-9, six ASCII identities at 10-15, within-family index at 16 and a 32-bit mirror line at 20. Zero marks self-symmetry. |
| `family-<id>.bin.gz` | 16 bytes per row. A 32-bit source line followed by six 16-bit piece catalog references |

Decoded records expose `selfSymmetric`, `mirrorTwinLine` and `mirrorFamilyId`. Both mirror references are `null` for self-symmetric records. Filtering and looking up the partner's family use only the preloaded index. The packing code and copied reference format are unchanged.

[Transition branches](../web/explorer/transition-branches.js) are imported separately from the transition walkthrough. [Filter counts](../web/explorer/filter-counts.js) applies the six physical-set descriptors, excluding extras. See [regeneration instructions](../docs/DEVELOPMENT.md) for the importer and picker markup.

The [clue analyzer](../tools/packing-clues/README.md) reads the extracted source. Its [completed free-shape summary](../packing-clues-free.summary.json) and per-target JSONL are offline results. They do not feed the browser build.
