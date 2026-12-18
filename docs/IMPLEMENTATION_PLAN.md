# Stack It Up implementation plan

The installed Windows, macOS and Android apps share this implementation. iOS follows later. See [the standalone plan](STANDALONE_APP_PLAN.md) for delivery milestones and [the build record](../STANDALONE.md) for available previews.

This plan tracks what is implemented in the main app and what still needs evidence. **Implemented** means the behavior has a source owner and a verification path. The open checklist below tracks work that automated tests alone cannot settle. The [settings refactor](SETTINGS_REFACTOR_PLAN.md), [3D migration](3d-implementation.md) and [maintenance notes](MAINTENANCE_NOTES.md) retain their own decisions and history.

**Next milestone · [M8. Broader Bluetooth smartcube support](STANDALONE_APP_PLAN.md#m8-broader-bluetooth-smartcube-support).** Expand native protocol coverage, support cubes without motion sensors and remove brand-specific wording from the connection flow. The [mobile report](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) confirms a successful connection and a working layout.

## Current delivery status

| Area | Implemented behavior | Verification entry point |
| --- | --- | --- |
| Navigation | One integrated header with QR links, title, four-screen menu, gear, Bluetooth shortcut and Reset Graphics. Explorer opens by default in a browser and on first install. Installed builds remember the last successful screen. Both games work during a catalog failure. | [Top bar](../tests/topbar.mjs), [switching](../tests/view-switching.mjs) and [recovery](../tests/app/launch.mjs) |
| Stack It Up | Nine physical pieces, J/L and S/Z free choices, automatic fits, multi-placement selection, core alternatives, configurable release and gravity, saves and forecast replay | [Gameplay](GAMEPLAY_RULES.md), `npm run test:core`, `npm run test:engine` and `npm run test:game` |
| Free Placement | Separate board, manual place, snapped rotation and translation, ghost preview, Hold recovery, bag choices, optional gravity, animated clears and session recovery | [Free Placement](../tests/free-placement.mjs), [session recovery](../tests/free-session.mjs) and [browser scenarios](../tests/real-browser.mjs) |
| Family Explorer | Official v2 start, filter inspection, transition counts, Reset and Detected records, physical identities and independent shape/color locks | [Explorer guide](EXPLORER.md), [filters](../tests/filter-counts.mjs) and [locks](../tests/family-lock.mjs) |
| Explode and Demo | Six outer set views, physical menus, placement and shape constraints, completion checks, pivots, grouped undo, demo speed and camera spin | Run [explorer-explode.mjs](../tests/explorer-explode.mjs) directly. Also check browser interaction. |
| A to B Solver | Pair selection, swap, compatible endpoint alignment, verified construction, cancellation and scramble after matching | [Practice paths](../tests/practice-path.mjs) and [playback](../tests/playback-controller.mjs) |
| Settings | One integrated navigator, separate New Game draft, standalone Explorer routes, preference owners and seven appearance profiles | [Settings plan](SETTINGS_REFACTOR_PLAN.md) and `npm run test:settings` |
| Rendering | Retained fragments, packing geometry workers, per-category model and line opacity, outline merging, shader stages and gallery | [Rendering architecture](ARCHITECTURE.md), `npm run test:render` and [browser benchmark](performance/BROWSER_BENCHMARK.md) |
| Smartcube | Pairing, U/F/R and grip calibration, separate resets, face routing, game slice/wide recognition and gyro monitor | [Bluetooth guide](BLUETOOTH.md), `npm run test:input` and browser replay |
| Export | Family GLB, spread layout and a 27-part 3MF for the active board | [Export guide](MODEL_EXPORT.md), [GLB tests](../tests/model-export.mjs) and [kit tests](../tests/printable-cube.mjs) |

## Acceptance criteria carried forward

### Navigation and session boundaries

- Tap the cube logo beside **Stack It Up** to open the QR dialog. It currently links to the legacy website and repository. Follow the [website transition checklist](STANDALONE_APP_PLAN.md#retiring-the-website) before the site closes. Keep the visible URLs, QR images and [header test](../tests/topbar.mjs) synchronized. Choose packing has its own text control.
- Keep the header usable on phones and desktop, including long game names. The gear opens shared settings. The Bluetooth shortcut selects Bluetooth and opens Input directly. New Game has an isolated Stack It Up draft. Standalone Explorer keeps a separate page with its own applicable controls.
- Switching screens preserves the running games. Family and Solver share a mounted Explorer. Changing Explorer modes can end playback and release family locks. Graphics recovery preserves game and puzzle state.
- The two game HUDs can collapse independently. Check that essential controls remain usable when compact and that the full layout restores the conditional actions.

### Input and facemaps

- Stack It Up turns affect active and released cubies. Free Placement uses direct manipulation. Both games support Split Stack and Facemaps. Family Explorer places **Lock Shapes**, **Lock Colors**, **Facemaps**, **Explode** and **Demo** together.
- Facemaps wrap above the toolbar. Preserve all nine positions in each of six face and three slice grids, even when cells are empty. Draw M, E and S inward from L, D and F.
- Map filled pieces and cubies to their view colors. Extras can use ghost outlines, balls use circles and solids show the face count of the represented solid. Overlap outlines and all sticker contents move with the same drag boundary during forward motion, reversal, cancellation and completion.
- A calibrated cube routes regular physical reports to Family Explorer or one selected Solver endpoint. Both Solver views follow the grip. Only Stack It Up recognizes paired slices and gyro-assisted wide turns. Recalibrating face identities and changing the neutral grip remain separate actions.

### Packing and rendering

- Preserve the distinction between source record, current shape, physical set, retained cuts and displayed color. Verify duplicate letters, both screw directions, queue aliases and the three extras.
- A family lock replays from its starter and sets the destination checkpoint after success. An outer shape constraint can move without changing its shape. Demo clears locks and constructs successive packings. Solver playback verifies endpoints. No feature here promises shortest paths.
- Profile changes must preserve puzzle state and obey their declared scope. Test the central family cube and its outer cubes separately, including outlines at overlaps and shader effects on lines.

## Remaining verification

Use [the development workflow](DEVELOPMENT.md) for the current build and CI commands. Record the build, device, browser, settings, action and observed result for each manual check.

- [ ] **Physical smartcube.** Repeat connection on each supported platform and protocol. Verify reconnect, all face directions, neutral correction, wide and slice return, Solver routing and both reset actions on a real device. Replay events cover software routing only.
- [ ] **Desktop and mobile interaction.** Check the header and HUD at 320 and 390 CSS pixels, near layout breakpoints and on wide screens. Exercise touch cancellation, screen rotation, keyboard focus, all nine facemaps, Explode menus at the top of the viewport and both games' compact layouts.
- [ ] **Visual and resource checks.** Inspect retained cuts, front outlines at occlusion boundaries, layered shaders, context recovery and repeated screen changes. Compare current hardware results with the [recorded scope](performance/BROWSER_BENCHMARK.md) before making performance claims.
- [ ] **Physical kit.** Print and assemble a representative 3MF, record printer and material, inspect moving clearances and report any resampled cells. Mesh checks alone do not establish mechanical fit.

The older navigation milestones and five-step facemap rollout are represented above. Further candidate work belongs in [maintenance notes](MAINTENANCE_NOTES.md) until selected. Keep proposed changes separate from current behavior and evidence.
