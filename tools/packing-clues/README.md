# Packing clue analysis

The [native analyzer](src/main.rs) asks which combinations of shape counts, complete pieces and extra cells identify a unique packing. It uses the [app's source catalog](../../data/README.md) and parallelizes targets with Rayon. It runs independently of the web app, the main Cargo workspace and `npm test`. Use Rust 1.85 or newer for edition 2024. Cargo may download its dependencies on the first run.

## Published free-shape result

The [checked-in summary](../../packing-clues-free.summary.json) records a complete `free` run. Both `run.universe_count` and `summary.analyzed_source_rows` equal **1,871,891**. Each row competed against the full input. These results count source rows under the equivalence rules below.

| Minimum total clues, any combination | Source rows |
| --- | ---: |
| 3 | 864 |
| 4 | 220,787 |
| 5 | 1,435,942 |
| 6 | 214,298 |

Only two rows are identifiable with shapes alone, both needing six shape clues. Extras alone identify none. Use `summary.minima_histograms` for the other allowances. These are counts of clues, independent of how many turns reach the packing.

The absolute paths in `run.source` and `results_file` describe the machine that generated the summary. The per-target JSONL is large and excluded from Git. The summary alone cannot recover individual witnesses or resume the job.

## Run from the app root

Use [the development setup](../../docs/DEVELOPMENT.md) for the current archive and 7-Zip. A build normally populates `.packing-cache/`. If no extraction exists, run `node tools/build-packing-data.mjs`. The analyzer selects the directory by the [archive checksum](../../data/source.json) prefix and checks the configured row count. For a different universe, pass `--source PATH` to a directory containing `piece_catalog.csv` and `refined_families.txt`. The loader checks masks, overlaps, extras, source-ID uniqueness and rotation closure. It works offline once Cargo dependencies and the data are present.

The analyzer accepts both the original rows and rows with a trailing `mirror=` field. Both sides of a mirror pair remain independent candidates. To resume a job started before the annotation, pass its original extraction directory to `--source`. The annotated archive has a different cache path and input fingerprint.

Use a fresh output path for an experiment. These examples keep large files outside the checkout so they stay out of portable archives. For a long job use a durable location with sufficient free space.

```powershell
$manifest = 'tools/packing-clues/Cargo.toml'
cargo test --manifest-path $manifest
$out = Join-Path $env:TEMP 'stack-clue-batch.jsonl'

# Compare 100 targets against the complete catalog.
cargo run --release --manifest-path $manifest -- --limit 100 --threads 4 --output $out

# Extend that file to the first 200 targets.
cargo run --release --manifest-path $manifest -- --limit 200 --threads 4 --output $out --resume

# Inspect the official record with facebound distinctions.
$example = Join-Path $env:TEMP 'stack-clue-official.jsonl'
cargo run --release --manifest-path $manifest -- --id 50152 --shapes facebound --output $example
```

Omitting a target selector processes the full universe. To finish the batch above, use `cargo run --release --manifest-path $manifest -- --output $out --threads 4 --resume`. Omit `--shapes` for free JL and SZ, or choose `--shapes facebound` for the refined labels described below.

Relative `--output` paths resolve from the working directory. Without that option the default is `packing-clues-free.jsonl` or `packing-clues-facebound.jsonl` in the application root. The executable creates a new results file or appends when resuming. It **replaces** the adjacent `.summary.json` at completion. The default free summary is tracked, so use a different name to preserve the published result.

## Meaning of a clue

The profile is **[additional shape occurrences, complete placed pieces, extra
cells]**. Every clue has unit cost for the optional minimum-total statistic.

* Shape clues specify minimum occurrence counts, preserving duplicates. Two O
  clues require at least two O pieces. They reveal no locations or absences.
* A placement reveals the exact four-cell mask of one piece. Its shape is
  already known and costs nothing extra. Additional shape clues refer to other
  pieces. A placed O plus one additional O requires at least two O pieces.
* An extra clue reveals one cell not occupied by any tetracube. Extras have no
  individual identities. Cell indices use `x*9 + y*3 + z`, coordinates 0..2.

The free catalog includes **Branch, LeftScrew, RightScrew, JL, SZ, O, T**.
The two screws remain distinct under proper rotations. The straight four-cell
tetracube cannot fit inside this grid and has no placements in the catalog.
The catalog's physical `type` supplies the shape independently of display color
and lowercase core or non-facebound labels.

In `--shapes facebound` mode, exterior-face JL placements become J or L, and
exterior-face SZ placements become S or Z, using the catalog's `identity`.
Non-facebound JL and SZ keep their combined labels. Thus a shape-only J clue in
this mode also tells you it is facebound. O/T/Branch/screws retain their physical
type regardless of face/core status. Each piece has exactly one category in
either mode. A single query uses one classification scheme.

All spatial clues must match under **one common whole-cube rotation**. The
24 proper rotations are allowed. Reflections are excluded, so mirror twins remain different solutions. Uniqueness means one geometric packing, ignoring
piece order, color, and equivalent rotated duplicate rows. Such duplicate IDs
are included in `equivalent_source_ids` for auditing. Histogram totals count each source row separately.

## Results

The first JSONL line records the input universe, mode and input fingerprints. Every subsequent line describes one completed target.

| Field | Interpretation |
| --- | --- |
| `source_id` | Original `line=` identifier, independent of family position |
| `shape_inventory` | Complete multiset of shapes |
| `pareto` | All nondominated count profiles with one concrete identifying witness per profile. Equal-cost alternatives can exist. |
| `minimum_total` | Smallest sum of the three clue counts |
| `minima` | Minimum total for each single clue type, each pair and all three. `null` means impossible with that allowance. |

The summary counts minima and Pareto profiles. For proportions divide by `summary.analyzed_source_rows`. The `impossible` bucket counts rows without a solution under the given allowance. A pair category permits either or both types. One row can contribute to several Pareto profiles. Sort the per-target `minimum_total` values to find the hardest packings, then inspect their witnesses.

Only a complete run gives whole-catalog statistics. Target selection never
shrinks the competing universe. Dataset uniqueness implies uniqueness among all
valid cubes only if the input enumeration exhaustively covers those rules.

## Exact algorithm and running long jobs

The analyzer indexes stored-orientation piece masks, pairs of complete pieces,
all nonempty subsets of each packing's extras, and complete shape inventories.
A query rotates the entire spatial clue set together, scans the shortest
applicable posting list, and stops as soon as a nonequivalent rival is found.
Pair indexes avoid scanning every packing containing just one of several known
pieces. Extra-subset indexes apply all revealed extras at once. Shape-only
queries use inventory buckets. It never materializes 24 copies of every packing
and never searches move sequences.

Each of six pieces can be hidden, shape-only or fully placed. Each
of three extras is hidden or revealed. This gives at most `3^6 * 2^3 = 5,832`
candidate clue sets per target, with duplicate shape multisets deduplicated.
The 64 piece subsets and eight extra subsets are prepared once per target. The
queries store compact subset indices instead of allocating copies of their
masks and shape counts. Rotation queries use a fixed stack array.
Candidates are examined by increasing total cost. Once a profile identifies the
target, every componentwise-larger profile can be skipped. This exhaustively finds the Pareto frontier.

The full 1,871,891-target job can be expensive. Rayon workers share a read-only
index across targets. The loader temporarily holds the raw text, and memory scales with catalog size and
Rayon thread count. Use `--threads` to control concurrency. No full analysis is
run as part of compilation or tests.

The pair and extra-subset indexes add startup work and hold 22 32-bit
row references per packing (about 157 MiB for the current catalog before vector
capacity and hash-table overhead), in addition to the piece and inventory
indexes.

A 100-target comparison spread across the full current catalog, using four
Rayon threads and release builds, reduced the search phase from 8.2 seconds to
3.4 seconds (about 2.4x). Minima, Pareto profiles, inventories, and equivalent IDs
matched for all 100 targets. These sample timings exclude loading and index construction.
Full-run speedup remains unmeasured. Existing result files
remain compatible with `--resume` because the clue semantics and format did not
change. Reproduce the sampled target selection with `--shard 0/18718 --limit 100`.

## Select and resume targets

Selection runs in the following order. All targets still face every competitor.

| Option | Effect |
| --- | --- |
| `--start 1000` | Skip 1,000 rows in ascending source-ID order, starting at index zero. |
| `--id 1,3,5` | Keep explicit source IDs. |
| `--shard 0/4` | Select sorted row indices congruent to 0 modulo 4. Use 1/4, 2/4 and 3/4 for the other jobs with separate output files. |
| `--limit 100` | Take the first 100 selected targets before skipping completed rows. Repeating the same limit after a successful run adds no new rows. |
| `--resume` | Read completed IDs from the same file and skip them. Changes to selection are allowed. The run header, including canonical source path, data fingerprints and shape mode, must match. |

Each target is flushed on completion. Rayon can change the order. Ctrl+C can leave work in progress and an incomplete last line. If the parser identifies an interrupted record, preserve a backup and remove only the incomplete line before resuming. Use one writer per file. The summary is written at successful completion and includes earlier records in the file. To regenerate it from **existing** JSONL, pass that path with `--output` and `--resume --limit 0`. Check the path first. A missing file can start an empty run.

Tests use a small fixture from the current source, check both classification
modes, compare indexed queries and Pareto results with a brute-force oracle,
and check rotated duplicate handling. Fixtures are intentionally not the full
comparison universe and should not be used to infer real-catalog minima.
