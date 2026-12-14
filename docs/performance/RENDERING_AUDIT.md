# Jelly rendering audit

The original audit identified CPU clipping and capping as the largest cost in a sampled connected Jelly piece. Three changes followed. Explorer preserves cached mesh identity, the clipper avoids most temporary allocations, and connected packing views prepare geometry in workers. The figures below come from the checked-in historical reports. Use a fresh run to evaluate today's build.

## Reproduce the CPU check

From the app checkout, [build](../DEVELOPMENT.md) release Wasm and pass a separate output path.

```powershell
npm run build
npm run bench:geometry -- "$env:TEMP\stack-geometry.json"
npm run test:render
```

**Omitting the output path overwrites the tracked [original baseline](geometry-baseline.json).** [The Node benchmark](../../tools/benchmark-geometry.mjs) reads `dist/cube_stack.wasm` and the source JS modules, warms Wasm, then takes five samples per case with a fresh piece cache for each cold sample. It also times warm lookups and repeated preparation with and without a copy. The report records runtime, CPU, Wasm SHA-256, mesh bytes, triangle counts, medians and maxima. This sample size is too small for a dependable p95.

Use the [interactive browser probe](BROWSER_BENCHMARK.md) for worker queues, command-to-draw latency, uploads and tracked buffer counts. Its two recorded 15-cycle Jelly scenarios passed the cycle-10 to cycle-15 buffer comparison on that build. Neither benchmark measures full application input-to-presentation latency.

## Current rendering path

| Stage | Where the work happens | What can trigger new work |
| --- | --- | --- |
| Surface generation | [Rust mesh](../../crates/puzzle-core/src/mesh.rs) samples a scalar field and extracts triangles with marching tetrahedra. Shared crossing edges get ten refinement iterations. Normals use six field evaluations. Corner O uses an 80 by 40 parametric surface. | A different shape mask, scale, bevel, opening, profile or elbow setting can invalidate geometry. |
| Transport and color | [Transport](../../web/engine/transport.js) copies synchronous Wasm output. [Piece meshes](../../web/render/piece-mesh.js) cache raw and colored surfaces. Each vertex has nine floats for position, normal and RGB, with separate coverage. | Changing colors or coverage can require new composite data even with cached raw geometry. |
| Closed fragments | [Cell fragments](../../web/render/cell-fragments.js) and [slice mesh](../../web/render/slice-mesh.js) clip triangles against cell boundaries, weld intersections, assemble loops and close cut faces. | Turning can expose caps. Rejoining hides internal faces. The cache depends on immutable array identity. |
| Packing preparation | [Geometry worker](../../web/workers/geometry-worker.js) uses its own Wasm. [Preparation](../../web/workers/geometry-preparation.js) constructs geometry and motion partitions. [The client](../../web/workers/geometry-client.js) retains one running request and one replaceable queued request per owner. | A new revision can replace queued work or make a running result stale. Already running synchronous Wasm can finish. Transfer copies preserve the worker's cache. |
| Draw and turn | [PackingCube](../../web/explorer/cube-view.js) waits for motion geometry and applies transforms to prepared buffers. [Worker integration](../../web/explorer/worker-geometry.js) keeps the last ready scene during preparation and supports retry. | A finished turn can change recognition, membership or exposed surfaces. Retained assembly reuses original cuts. Whole assembly can create new shapes. |

The worker path covers connected packing, Family Explorer and Solver views. Synchronous preparation remains available. [Game rendering](../../web/render/renderer.js), clear effects and optional hover or guide geometry have separate main-thread work. See [architecture](../ARCHITECTURE.md) for worker lifetimes, Explode, outlines, shader stages and [retained geometry](../RetainedShapes.md).

## What the measurements showed

### Original CPU baseline

The [original samples](geometry-baseline.json) used Node v25.3.0 on Windows x64 with an AMD Ryzen 7 3700X. Each column reports the median CPU time in milliseconds. **Composite includes native generation**, so adding those two columns would double-count it.

| Shape/settings | Native mesh (ms) | Composite incl. native (ms) | Fragment preparation (ms) |
| --- | ---: | ---: | ---: |
| Jelly L, 100% | 18.2 | 44.2 | 342.2 |
| Jelly L, 40% | 37.3 | 90.4 | 594.2 |
| Jelly L, profile 6 | 57.6 | 86.6 | 373.5 |
| Jelly single cubie | 3.0 | 12.1 | 0.3 |

Reducing scale also reduces the sampling step down to the 40% clamp. With comparable bounds the lattice can contain about 15.6 times as many points at 40% as at 100%. Runtime depends on the field, triangles and cuts as well. The current slider commit policy and worker queue limit repeated requests but each newly requested mesh still has a computation cost.

### Preserving mesh identity

[Explorer mesh assembly](../../web/explorer/exploration-mesh.js) returns a lone cached part directly. The old single-part join copied the array, causing a fragment cache miss even when the content was unchanged. Multiple parts still need joining.

Repeated lookup and fragment preparation of the same L took **351.04 ms** median through the previous copy path and **0.16 ms** with preserved identity in the original run. This comparison applies to reusable cached geometry. [The cache regression test](../../tests/explorer-mesh-cache.mjs) covers reuse, coverage and invalidation when size or color changes.

### Reducing fragment allocations

The clipper now classifies triangles before allocating intersection vertices. It skips discarded triangles and writes uncut triangles, clipped geometry and caps directly to growable geometry and coverage buffers. Welding avoids temporary coordinate arrays. The change preserves cap triangulation, tolerances, winding and ownership interpolation.

The [before](geometry-fragments-before.json) and [after](geometry-fragments-after.json) reports used the same machine and Node version, with five cache misses per case. These are median closed-fragment preparation times from a separate comparison.

| Case | Before | After | Speedup |
| --- | ---: | ---: | ---: |
| Jelly L, 100% | 344.8 ms | 35.5 ms | 9.7× |
| Jelly L, 40% | 597.3 ms | 25.6 ms | 23.3× |
| Jelly L, profile 6 | 371.6 ms | 39.6 ms | 9.4× |
| Single cubie (no cuts) | 0.307 ms | 0.303 ms | unchanged |

The original isolated comparison recorded 390 byte-exact geometry and coverage matches across scaled, profiled, concave and disconnected cases, single planes, successive cuts and both ownership paths. [Slice tests](../../tests/slice-mesh.mjs) retain analytic volume, closure, repeated clipping, color, interpolation and input immutability checks. The figures above measure a CPU stage only.

## Remaining questions

- **Memory.** Raw geometry has a 192-entry limit. Colored geometry targets 16 MiB and fragments 24 MiB. These are separate insertion-order caches per module instance. Some coverage, retained sources, workers, textures and driver allocations fall outside the counters. Measure churn, retained bytes and disposal before changing budgets.
- **Responsiveness.** Measure cold and warm changes, first hover, arbitrary paths, repeated view switches, both games' clears, Explode and layered effects. Separate worker time, upload, draw submission and actual presentation. Compare equivalent hardware and fixtures.
- **Quality.** If testing adaptive sampling or shape reuse, verify narrow bevels, holes, elbows, chirality, retained cuts, coverage anchors and newly exposed surfaces. Preserve exact orientation and owner information in any cache key.
