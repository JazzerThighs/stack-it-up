# Browser performance measurements

Use this probe to measure the production packing renderer and its workers in a visible browser. It runs a controlled Jelly workload against the built catalog. For CPU-only mesh and clipping costs, see the [rendering audit](RENDERING_AUDIT.md). For the separate functional browser gate, see [development](../DEVELOPMENT.md).

## Run and read a report

From the app checkout, run the following commands.

```powershell
npm run build
npm run bench:browser
```

1. Open [the local probe](http://127.0.0.1:4174/). [The server](../../tools/benchmark-browser.mjs) binds to loopback and uses `PORT` or 4174. It serves the existing versioned build and probe without changing the shipped app or saved preferences.
2. Select **1** cycle for an integration check, **10** for a shorter sample or **15** for both buffer checkpoints. The default and maximum are 15.
3. Select **Run benchmark**. Keep the tab visible and leave reduced motion off. A hidden tab invalidates the run. **Stop after current turn** ends the sample early. Download a checkpoint if needed and treat partial data as incomplete.
4. Select **Download JSON report**. Reload before starting another run. Stop the server with Ctrl+C.

Use `npm run bench:report -- path/to/report.json` to summarize a new download. To verify the historical reports, run the commands below.

```powershell
npm run bench:report -- docs/performance/browser-quick-check.json
npm run bench:report -- docs/performance/browser-15-cycle-baseline.json
```

[The reporter](../../tools/report-browser-performance.mjs) prints overall and first/last-five-cycle latency distributions and sampled page heap maxima. It flags incomplete or invalidated runs, runtime errors, missing scenarios or turns, failed buffer plateaus and buffers remaining after destruction. Short runs can pass with a null plateau because they never reach both checkpoints.

Compare the same workload, browser, renderer, hardware, viewport and settings. Keep other workloads light. Record the build, CPU, OS and concurrent work alongside each report. Check the actual WebGL renderer before interpreting results as hardware measurements.

## Scenarios

[The probe](../../tools/browser-probe.mjs) initializes a data worker, chooses the smallest family with at least two packings and the largest family using ID as a tie-breaker, and checks the queried family ID. It records the first and four subsequent queries per family. These costs include worker communication and any required reads or decompression.

For each family the probe creates a fresh connected `PackingCube` with whole Jelly pieces, fixed piece colors, a dedicated geometry worker and 180 ms playback. It measures cold preparation, five unchanged-state requests, scale changes to 40% and 100%, and a burst of profile changes from 6 to 4 to 3. The last revision must win.

Each cycle plays numeric moves `[0, 2, 4, 19, 17, 15]`, or `U B L L' B' U'` in [Explorer notation](../../web/engine/coordinates.js). The sequence returns to the starting owners and colors. The probe resets history while preserving session branches. It records checkpoints after cycles 1, 5, 10, 15 and the final cycle when reached, destroys the cube, checks GL buffer cleanup and disposes the data worker.

## Measurement definitions

| Field | Meaning and limits |
| --- | --- |
| `commandToDrawMs` | Command invocation through geometry readiness and draw submission at the next animation frame. Includes the intentional 180 ms turn animation. Does **not** measure GPU completion, compositor presentation, or physical input latency |
| `preparation` | Most recent accepted worker stage/upload/request timings. Unchanged-state samples can reuse the last diagnostics without starting a worker job |
| `liveBuffers`, `bufferBytes` | Observed WebGL buffer objects and their most recent allocated sizes, including transparency coverage buffers. Excludes textures, VAOs and driver overhead |
| `peakBuffers`, `peakBufferBytes` | Exact observed maxima for tracked buffer allocations during that scenario |
| `uploads`, `uploadBytes` | Cumulative `bufferData`/`bufferSubData` calls and transferred data bytes. Allocation-only `bufferData(size)` contributes no uploaded bytes |
| `uploadsPerDraw`, `uploadBytesPerDraw` | Upload deltas between draw calls, including uploads prepared between frames. Multiple draw calls can occur in one display frame |
| `heapBytes` | Sampled `performance.memory.usedJSHeapSize` when available. Excludes worker/process memory, is GC-sensitive, and includes the growing benchmark report itself |
| `worker` | Requested/started/completed jobs, replaced queued jobs, stale replies, failures and current pending count. Pending jobs can be replaced and stale replies rejected. Running Wasm continues |
| `bufferPlateau` | Exact agreement in live buffer count and allocated bytes at cycle 10 versus cycle 15. Total memory can still change |
| `longTasks` | Main-page long-task entries, when the browser supports them. Worker computation is not included |

All latency summaries use the nearest-rank percentile. The report keeps raw samples. Five observations are too few for a reliable settings p95. Playback has six turn samples per cycle. Compare early and late windows in addition to the overall distribution before drawing a degradation conclusion. These windows overlap on short runs.

The two checked-in reports retain the Jelly samples from an earlier build. They establish performance for that build and device only. Global run metadata (such as long tasks and run timestamps) describes the original capture and is not attributed exclusively to the retained scenarios.

## Recorded quick check

[browser-quick-check.json](browser-quick-check.json) records a completed one-cycle run for both retained Jelly scenarios on Windows 10, Chrome 157, ANGLE/D3D11 with NVIDIA GeForce RTX 2070 SUPER, 640×480 canvas at DPR 1 (build `ecfbd8fd64861d97`). There were no reported runtime errors. Every renderer returned its tracked live GL buffer count to zero on destruction. Each setting burst recorded one queued replacement and one stale reply, with no failed worker jobs.

| Family | Effect | Median command-to-draw | Allocated buffer MiB at cycle 1 |
| --- | --- | ---: | ---: |
| 1282, small | Jelly | 495 ms | 62.22 |
| 310, large | Jelly | 504 ms | 59.90 |

Only six turns per row were sampled, including the intentional 180 ms animation. This short run checks integration. It cannot establish a 15-cycle plateau.

## Recorded 15-cycle baseline

[browser-15-cycle-baseline.json](browser-15-cycle-baseline.json) contains both retained 15-cycle Jelly scenarios (90 turns each), using the same build, Chrome 157 and RTX 2070 SUPER setup as the quick check. Both Jelly scenarios passed the cycle-10 to cycle-15 buffer plateau and released every tracked buffer on destruction. No runtime errors were reported.

| Family/effect | Median draw latency | p95 draw latency | First five cycles p95 | Last five cycles p95 | Buffers / MiB at cycles 10 and 15 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small / Jelly | 414 ms | 567 ms | 611 ms | 560 ms | 176 / 62.22 |
| Large / Jelly | 429 ms | 585 ms | 696 ms | 583 ms | 176 / 59.90 |

Both the median and p95 fell between the first and last five cycles in each scenario. The measured workload showed no progressive slowdown during that run. A comparison of two builds would require separate measurements under equivalent conditions.

## Remaining coverage

The probe ends at draw submission. Full application input-to-presentation latency, total and worker memory, arbitrary Solver paths, Explode with six outer cubes, shader combinations, other assembly modes and both games still need separate measurements.

Use `npm run test:performance-metrics` for accounting and `npm run test:geometry-worker` for queue diagnostics. Both are part of `npm run test:render`. The functional `npm run test:browser` uses software WebGL and has separate pass criteria.
