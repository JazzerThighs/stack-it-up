# Unified settings menu

## Goal

Give the app one settings tree, one search box and one canonical editor for each setting in its scope. Keep the gear, Bluetooth shortcut, New Game, viewport HUD and standalone Explorer as entry points into the same definitions. A player should be able to find a setting without knowing which app module implements it. An author should be able to choose a startup value once and see it used at startup and by the appropriate reset.

## Baseline before the migration

| Finding at the start of the refactor | Consequence for the refactor |
| --- | --- |
| `web/ui/shared-settings.js` owns a single modal, but switches between a game settings browser and an Explorer settings browser. It moves Explorer controls into another shadow root, provides a lookup facade and copies theme styles to the new host. | Removing two tab buttons alone leaves two route trees, searches and sets of bindings. Consolidate navigation and control ownership together. |
| `web/ui/settings-pages.js` derives pages from nested HTML and sometimes assigns sequential page IDs. `web/explorer/settings-pages.js` builds a separate page hierarchy in code. Both call the same appearance-page factory for all six profiles. | Define stable routes explicitly. Render one appearance editor for the selected profile. Reuse the existing search/sidebar component while changing its data source. |
| The game and Explorer HTML files have 202 and 217 statically declared inputs, selects and textareas with IDs, respectively. They share 84 ID names. These counts include hidden compatibility controls and controls outside Settings, and exclude runtime-generated appearance rows. | Use the intersection as an audit list. Decide equivalence by the setting's consumer, storage and scope. Identical IDs alone do not establish equivalence. |
| Schema-backed controls already have validation, aliases, generated markup and observable stores. Other settings read HTML directly. Free Placement's rule binder also reads its own versioned storage and supplies fallback values. Explorer demo timing and spin have controller-local persistence. | Keep working stores and compatibility readers. Move remaining DOM-owned values behind small domain APIs before deleting their controls. |
| The appearance store has six profiles. The defaults guide still lists five, and the authored override block omits Reconstructed. A model-opacity slider in Wireframes edits the same value as the main profile slider. | Generate the profile list from one declaration. Give surface opacity one searchable home and link to it from line settings. |
| New Game reuses rule controls, and `readGameSetup` reads a mixture of current and legacy control IDs. Bluetooth has a direct entry point and a multi-step calibration flow. | Treat setup as a scoped editor and calibration as a stateful operation. Moving either requires lifecycle tests. |

## Navigation

The gear opens the same tree in every integrated mode. Remember the last visited page for the session. A direct shortcut opens its specific destination. On narrow screens show the category list or the selected page, with a breadcrumb and Back. Desktop can show both panes. Search covers every available page, including collapsed profiles. Each result names the setting and its scope, takes the user to the control and focuses it.

| Top-level category | Pages and boundaries |
| --- | --- |
| **Game rules** | Stack It Up Game and Free Placement Game. Give each its own queue/bag, clears and gravity pages. Place reconstruction, freedom and placement rules under the game that implements them. New Game opens the applicable rules and setup actions. |
| **Cube appearances** | Active (current piece), Reconstructed pieces, Stack, Family Explorer, Family Explorer outer cubes, Solver Start and Solver Target. Use one profile editor with the same ordering wherever applicable: composition and shape, palette and color, model opacity, material and lighting, wireframes, outlines. Family-only exploded geometry options appear on the Family profile. Show applicable modes beside each profile in the selector. |
| **Camera & input** | Mouse and touch, orbit and snapping, turn gestures, keyboard controls where configurable, Bluetooth connection, calibration and gesture tuning. Make the Bluetooth icon land directly on the connection page. Separate shared orbit behavior from a particular view's starting orientation or projection. |
| **Viewport & interface** | Theme, HUD, facemaps, grids, labels, hover feedback, hints, game layer order, split/combined layout and interface motion. Keep navigation and overlays here. Keep piece lighting, outlines and palette in Cube appearances. |
| **Family Explorer & Solver** | Demo playback and camera spin, packing color assignment, Explorer/Solver view selection and model export. Keep interactive packing filters in Choose Packing; provide a shortcut there. Keep Demo, Explode and Facemaps available in the viewport. |
| **Session & tools** | How to play, live game info, forecast/replay and debug actions where supported. Describe which session an action affects. Keep commands such as resetting graphics, exporting a model or choosing the current piece outside preference persistence. |

### Concrete consolidation decisions

- Searching **theme** should find one interface theme editor. Searching **gravity** should find two clearly labeled rule pages. Similar rules in different games may use the same UI component and still have independent values.
- Searching **opacity** should distinguish a profile's surface opacity, wireframe opacity and outline opacity for whole pieces, individual/disconnected cubies and extras. Make the repeated surface slider a link to its canonical control. Preserve the same-set prerequisite for across-set outline merging.
- Keep all seven appearance profiles independently addressable. Free Placement uses Active and Stack. Reconstructed uses Active until customized. Camera zoom belongs to the active viewport shared by current and reconstructed pieces. The current piece, hold and queue continue to share the Active palette.
- Distinguish **which colors represent pieces** (profile palette) from **how Explorer assigns colors** (canonical, physical or locked). Distinguish demo turn duration and camera spin from shared input animation timing. Add search terms such as “gyro,” “hold color,” “piece picker” and “demo speed” where they help.
- A HUD toggle can edit the same value as its settings control. It is a shortcut, so search lists the canonical editor once. Status readouts, hardware actions and transient viewport state get an explicit classification in the inventory.

## Settings and defaults architecture

1. **Build a catalog over the existing owners.** For each setting, record its stable key and existing SID where assigned, canonical route, label, search terms, scope, schema or validator, authored default location, persistence owner, applicability and live-update behavior. Generate repeated entries from the profile and category lists. Reference schema fields for ranges and choices. Keep DOM IDs as compatibility details while migrating.
2. **Keep one authored defaults entry point.** Retain `createStartupDefaults()` in `web/ui/startup-defaults.js`. Group defaults by domain and make each settings page's entries easy to locate by key or SID. Add missing coverage for reconstructed appearance, Free Placement and demo preferences. Define Free Placement bag defaults using stable piece IDs. Validate authored values against the catalog. Ordinary edits to a startup value should require no HTML or generator edits.
3. **Resolve values before rendering controls.** For a preference, resolve the schema fallback, authored default and valid saved preference in that order. Resolve profile inheritance explicitly. A restored game supplies its own session rules. URL overrides, reduced-motion handling and transient hardware state retain their existing precedence in their respective domains. Opening a menu, searching, switching profiles or mounting Explorer must never reseed the app.
4. **Preserve existing saves by default.** Keep current storage keys during navigation work. If a domain eventually needs a new format, migrate in its adapter with tests for missing, malformed, partial, old and future-version data. Preserve explicit zeroes and false values, legacy bag options, customized palettes and already-independent reconstruction profiles. Never overwrite an unknown future version.
5. **Make defaults discoverable.** Generate the existing SID reference from the same catalog, with route, scope and authored key. In Settings, show the effective default and offer a scoped reset where the domain supports it. Distinguish “Reset this profile” from “Use Active appearance” for reconstruction. A reset to published defaults and removing a local override are different operations. Keep developer-authored startup defaults separate from player preferences saved on one device.
6. **Let controllers subscribe to values.** The UI dispatches a validated change to its owner. Renderers, facemaps, HUD previews and controllers subscribe to that owner. Preserve cheap redraws for colors or uniforms where supported, mesh rebuilds for geometry changes and existing commit timing for expensive sliders. A settings page can unmount without disconnecting a cube, cancelling a demo or discarding a game.

## Delivery sequence

| Milestone | Work | Exit condition |
| --- | --- | --- |
| **1. Inventory and baseline** | Map controls from both documents, both page builders, generated schemas, dynamic profiles and controller-local storage. Classify each as shared preference, scoped preference, session rule, action, status, alias or retired. Record existing deep links, reset behavior, availability and side effects. | Every currently reachable control has a destination or a documented alias. Snapshot tests cover stored profiles, both game rule sets, reconstructed inheritance and standalone Explorer startup. |
| **2. One navigator, first shared pages** | Introduce the explicit route catalog and a single settings shell. Migrate Interface theme, shared orbit settings and the seven appearance pages first. Index catalog metadata for search, independent of which pages have mounted. Route unmigrated sections to their current controls through temporary adapters. Remove a duplicate editor as its canonical route lands. | From any integrated mode, theme search returns one setting, all seven palettes are reachable, and editing one value updates every intended consumer exactly once. Browser tests open the same routes on desktop and at 320 px. |
| **3. Unify default resolution** | Move uncovered preference defaults behind their owners, starting with Free Placement rules and demo timing. Add explicit per-profile overrides and inheritance tests. Replace DOM-value fallbacks as each domain moves. Extend the existing alternate-defaults tests and update the SID reference. | Changing an authored default reaches a fresh install and scoped reset. Saved settings, inherited settings and restored game rules each retain their documented precedence. |
| **4. Migrate game rules and stateful tools** | Replace setup's dependence on moved live DOM nodes with a rules editor bound to the appropriate session/setup state. Preserve existing live-versus-new-game semantics. Migrate Bluetooth and calibration as one stateful panel. Wire HUD, How to play, Free Placement and Bluetooth shortcuts to stable routes. | Opening or cancelling setup leaves an existing game intact. Starting a game applies its selected rules once. Navigating Settings preserves Bluetooth state and work in progress. Mock-device tests cover routing; record a physical GAN check separately. |
| **5. Finish Explorer and Solver integration** | Move demo, view, color-assignment and export controls. Share the shell with standalone Explorer using the capabilities available there. Index integration routes before Explorer loads; load its controller only when a setting or action needs it. Remove the two scope tabs, duplicate search state, control portal and hidden authoring controls once their final consumers have moved. | Gear navigation works before and after lazy mount; standalone Explorer has a complete relevant menu. Closing and reopening Settings preserves selection, turn history, undo, demo state and geometry caches. |
| **6. Cleanup and release** | Remove dead bindings and generated duplicate markup, retaining only required compatibility readers. Update authoring docs, default/SID reference, navigation assertions and CI checks. Review keyboard focus, labels, disabled reasons, mobile scrolling and theme contrast. | Inventory has no unaccounted controls or duplicate canonical routes. Settings, game/render and real-browser suites pass against the built Pages artifact. |

Each milestone can land separately. The first user-visible milestone removes duplicate appearance and interface editors. The later milestones retire the old implementation after its consumers have migrated. No change to Rust game rules, the Wasm ABI, cube coordinates or the WebGL pipeline is needed for the menu consolidation identified here.

## Verification before retiring either settings tree

- **Coverage and search:** Assert unique canonical keys and routes; require aliases to resolve. Search across both games and all seven profiles. Confirm shared values appear once and scoped results identify the owner. Keep the user's search and focus coherent after changing a setting.
- **Persistence and defaults:** Run `node tools/test.mjs settings`, including low/high alternate defaults. Cover fresh storage, legacy storage, existing profiles, invalid values, future versions, zero opacity, per-field reset and profile inheritance. Verify that resetting one scope preserves sibling scopes.
- **Real user paths:** Build the app and run `node tests/real-browser.mjs`. Exercise startup, mode switching, both new-game paths, palette selection, direct Bluetooth navigation, Explorer demo controls, solver appearances and standalone Explorer. Test keyboard-only navigation and narrow mobile layouts.
- **Behavior and cost:** Count subscriptions after repeated opening and closing. A single change should produce one logical update per consumer. Verify that search and navigation trigger no geometry rebuild or engine command. Exercise a geometry-changing slider, a uniform-only opacity change and a session-rule edit to test all three update paths.
- **Retirement:** Search for each removed control ID in HTML, initializers, generated output, controller lookups and tests. Reclassify remaining reads explicitly before deleting the last compatibility element.

## First implementation slice

Trace **Interface theme**, **Family Explorer → Outlines**, **Reconstructed pieces → Palette**, **Free Placement → Gravity type** and **Family Explorer demo → Turn duration** from UI to consumer and back through persistence/reset. These five paths cover a shared schema store, generated profile controls, profile inheritance, DOM-backed game rules and controller-local storage. Use them to validate the catalog design before migrating the remaining controls.

## Completed implementation

The integrated gear has six categories across all four screens. The seven independently addressable appearance profiles include the Family Explorer outer cubes. The gear remembers the last live page. New Game opens its own rule draft, and the Bluetooth shortcut opens the connection page.

| Area | Owner and behavior |
| --- | --- |
| Stack It Up rules | The running engine supplies live rules. The session owns the choose-next flag in local and shared saves. The next-game pool has its own preference store. New Game copies the current choices into a separate draft. Cancel discards it. Start validates the pool and submits the draft once. The native setup adapter reads compatibility defaults directly. |
| Free Placement | The Free Placement rules store supplies the pool, randomizer, clear rules and gravity to the controller. It reads v2 and legacy v1 settings and expands historical paired bag entries. |
| Viewport and HUD | The viewport store owns split layout, facemaps, animations, forecast, grids, placement hints, top-out behavior and layer order. Settings and HUD shortcuts edit the same values. |
| Explorer and Solver | Both entry points bind demo timing, camera spin, color assignment and visible cubes to the Explorer preferences store. The inspect option lives with the packing filters. Demo timing, spin, inspect and top-out retain their historical storage keys. |
| Appearance | The profile editor reads shared rendering, display and palette fallbacks and applies per-profile overrides. Reconstructed pieces can inherit Active, and the outer cubes inherit Family Explorer until customized. A profile reset applies its published defaults. |
| Integrated and standalone menus | Both shells use the same Explorer route definitions, search component and appearance editor. Integrated preferences work before Explorer loads. The embedded viewport omits the standalone settings panel. Export and Choose Packing can load Explorer on demand. |

### Audit and verification

The generated index maps the 277 authored SIDs to their editors, compatibility consumers or retired status. It also classifies the controls, session inputs, commands, HUD shortcuts and readouts in the two entry points. Filters that still affect the packing query are accessible in Choose Packing. Native compatibility fields and inherited appearance defaults have no hidden editor. See [the settings inventory](SETTING_IDS.md).

Focus a supported field to inspect its published default and reset that field. The same inspector supports the generated profile controls. Expensive geometry sliders preview their value while dragging and commit on release.

The full suite includes alternate authored defaults, old and future storage formats, profile inheritance, New Game cancellation, engine behavior, render updates and mock Bluetooth. The real-browser suite exercises shared routes before and after Explorer loads, narrow layouts, profile edits and standalone Explorer. Physical GAN pairing and calibration require a device and remain unverified for this refactor.
