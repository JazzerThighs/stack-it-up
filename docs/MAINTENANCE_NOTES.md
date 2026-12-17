# Maintenance notes

For native builds, start with [standalone setup](../STANDALONE.md). Track desktop and phone results independently in the [device checks](../tests/app/DEVICE_CHECKS.md).

Use the [implementation plan](IMPLEMENTATION_PLAN.md) for shipped behavior and remaining release checks. This guide keeps the regression cases and open design questions from earlier plans. The last section lists options for future work.

## Regression cases to keep

| Change | Exercise | What to preserve |
| --- | --- | --- |
| [Packing data](../data/README.md) | Open the official family 562, line 50152. Repeat with `?packings=classic` in the local preview. Check relative URLs with [the subpath test](../tests/version-build.mjs) and verify the packaged origin offline. | The v2 catalog has 1,871,891 source rows in 2,605 families. Family 562 has 1,170 rows in the full catalog and 302 in Classic. Keep source IDs, screw handedness, mirror distinctions and versioned relative URLs. |
| [Family filters](EXPLORER.md) | Exclude the currently displayed record during inspection, change a per-piece exclusion and then navigate explicitly. | A filter refresh normally preserves the working cube. Per-piece exclusions affect recognition. Whole-packing ranges decide whether a record matches. Explicit navigation applies the selection. |
| [Identity and retention](RetainedShapes.md) | Try duplicate letters, identical colors, turns that split and rejoin a piece, Undo and a different locked destination. | Pick by physical owner. Retain the captured cuts and orientations, hide internal caps on rejoin and distinguish Reset from Detected. Color and shape locks operate independently. |
| [Explode](EXPLORER.md) | Pin a shape, try Next placement and Pivot, undo the sequence, then start Demo. | An outer constraint can move with its shape intact. Demo clears locks. Check the highest panel's hit area as well as its drawing position at different spacing values. |
| [Stack It Up](GAMEPLAY_RULES.md) | Try ambiguous T, Branch and free choices, a crowded board with only core fits, and a clear with released groups. | Preserve spawn inventories, alternative masks and reconstruction checks. Branch and both screws also have core fallbacks. A preview must agree with the eventual locked cells and colors. |
| [Free Placement](GAMEPLAY_RULES.md) | Rotate off axis, translate on different faces, overlap the stack, fail a spawn and attempt a Hold recovery. | Snap on release, require explicit placement and try one swap before top-out. Preserve the other game's board and history. |
| [Solver](EXPLORER.md) | Swap endpoints, interrupt a demonstration, switch screens and return. Try a second endpoint with repeated colors or retained geometry. | Construct and verify a legal path to the declared target. Preserve a valid position on cancellation. Playback has no guarantee of optimality or original family-edge provenance. |
| [Settings](SETTINGS_REFACTOR_PLAN.md) | Open a route before Explorer mounts, reset a profile, cancel a New Game draft, deny storage and reload a legacy preference. | Keep unrelated preferences intact. Check all seven profiles, inherited values, zeroes, false values, stale keys and future envelopes. |

When comparing authored defaults with the UI, check schema bounds as well as saved preferences. For example, the current [turn speed](SETTINGS_DEFAULTS.md) is authored as 10 and limited to 4× by the control schema. Changing the limit or the authored choice is a separate tuning decision.

## Manual checks and useful evidence

- **Gestures and accessibility.** Record browser, viewport, focused control, gesture, expected and observed behavior. Include keyboard activation, wheel on inputs, native image/link dragging, context menus, pinch, long press, pointer cancellation and simultaneous buttons. Check focus return, text entry, contrast, reduced motion and names for icon controls. Verify essential distinctions without relying solely on color or hover.
- **Device coverage.** Exercise split and combined boards, narrow Solver tabs, all facemaps, Explode and both compact HUDs. Run [packaged checks](../tests/app/DEVICE_CHECKS.md) on Windows, macOS and Android, then on iOS when a build is available. Record the actual device and any gaps. Keep [physical cube calibration](BLUETOOTH.md) and [print fit](MODEL_EXPORT.md) results distinct from browser replay and mesh validation.
- **Recovery.** Try app suspension, graphics reset, denied storage and interrupted data loads. Check state, history, controls and GPU cleanup when returning to a hidden screen. Run builds serially with tests that consume `dist/`. See [development](DEVELOPMENT.md) for CI and local checks.
- **Performance.** Record build, hardware, renderer, packing, style, input and measurement boundaries. Compare cold and warm runs for first query, packing change, first hover, Jelly turns and retained cuts. The [browser benchmark](performance/BROWSER_BENCHMARK.md) measures a specific workload. See the [rendering audit](performance/RENDERING_AUDIT.md) for remaining work.

## Open design questions

- A future share format for Explorer or Solver would need to define dataset identity, endpoints, physical owners, history, filters and the treatment of appearance. Test round trips and rejection of stale imports without losing the current puzzle. The [existing share format](ABI.md) is for Stack It Up.
- Further path simplification should preserve verified endpoints and retain a fallback. Define whether a proposed orientation challenge also compares retained cuts before changing the match condition.
- Older plans deferred reflected deduplication, dataset renumbering, arbitrary cuboids and desktop or PWA distribution. They are outside the current main app. See the [3D migration record](3d-implementation.md) for the transition from the earlier catalog.
