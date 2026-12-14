# Settings refactor and ownership

The unified settings migration is implemented in the main app. This page records its boundaries and remaining verification. Use [Settings defaults](SETTINGS_DEFAULTS.md) for customization and the [SID and control inventory](SETTING_IDS.md) to locate a particular choice.

## What shipped

| Original milestone | Current result | Where to check |
| --- | --- | --- |
| 1. Inventory | The generator maps authored SIDs to editor locations, native compatibility consumers and retired entries. It classifies static controls in both documents, including drafts, commands, status and HUD aliases. | [settings-inventory.mjs](../tools/settings-inventory.mjs) and [generator](../tools/generate-setting-ids.mjs) |
| 2. Navigation | The gear opens the same six categories in all four integrated screens. Search and breadcrumbs use the live route tree. The last visited live page survives closing the dialog. Wide layouts support title-bar dragging. | [Integrated pages](../web/ui/settings-pages.js), [browser](../web/ui/settings-browser.js), [dragging](../web/ui/settings-drag.js) |
| 3. Defaults | Shared schema values, authored defaults and valid saved preferences resolve in the owning domain. Supported fields expose a default inspector and reset. The seven profile editors share one implementation. | [Startup policy](../web/ui/startup-defaults.js), [field defaults](../web/ui/setting-default.js), [profiles](../web/ui/view-appearance.js) |
| 4. Rules and stateful tools | Stack It Up setup edits a generated draft. Live rules stay with the running engine. Free Placement has independent rules. The Bluetooth shortcut opens the connection controls and calibration survives closing Settings. | [Game setup](../web/ui/game-setup.js), [session](../web/ui/session.js), [Free Placement](../web/free-placement/settings.js), [Bluetooth](../web/ui/bluetooth-controls.js) |
| 5. Explorer and Solver | Integrated routes are available before the controller mounts. The embedded viewport removes the standalone panel. Both page builders use the same Explorer route definitions, preference stores and profile editor. | [Shared settings](../web/ui/shared-settings.js), [mount](../web/explorer/mount.js), [standalone pages](../web/explorer/settings-pages.js) |
| 6. Cleanup and verification | Compatibility values are read from their owners. Schema generation checks markup and CSS. Inventory and preference-ownership tests run in the settings suite. Physical-device and visual release checks remain separate. | [Ownership tests](../tests/preference-ownership.mjs), [authoring tests](../tests/settings-authoring.mjs), [release checklist](IMPLEMENTATION_PLAN.md) |

The original audit counted duplicate HTML controls and proposed a single route catalog. The current implementation shares navigation components and explicit Explorer routes. Integrated pages also derive routes from the markup, and standalone Explorer builds the subset it needs. A SID identifies an authored setting. It is independent of the DOM route, stored key and native bit number.

## Where players edit settings

| Category | Scope |
| --- | --- |
| Game rules | Stack It Up gameplay and next-game queue, plus separate Free Placement clears, gravity, bag and randomizer |
| Cube Appearances | Active, Reconstructed, Stack, Family Explorer, Family Explorer outer cubes, Solver Start and Solver Target. Each has composition, palette, shader, model opacity, wireframe and outline controls. |
| Camera & input | Input source, calibration, gesture recognition, mouse and touch behavior, orbit, hover feedback and turn animation timing |
| Viewport & interface | Interface theme, view layout, grids, hints, layer order, facemaps and related HUD preferences |
| Family Explorer & Solver | Choose packing shortcut, demo, color assignment, standalone visible cubes and model export |
| Session & tools | Stack It Up information and How to play. Availability depends on the active screen. |

The Bluetooth shortcut and How to play open specific destinations. New Game uses a scoped rules navigator with its own search. The viewport buttons can invoke commands or edit the same preference as an editor. A status readout or an export parameter does not become a saved preference merely because it is displayed in Settings.

## State owners

| Owner | Contract |
| --- | --- |
| [Shared store](../web/ui/settings-store.js) | Schema validation, defaults, change notifications and versioned persistence. Preserve explicit zeroes and false values, read supported legacy aliases and leave future envelopes intact. Storage denial still allows in-memory interaction. |
| [Gameplay editor](../web/ui/gameplay-settings.js) and [game session](../web/game/session.js) | Current rules come from the engine. Choose-next travels with the game. New Game cancellation discards the draft. [Queue preferences](../web/ui/queue-preferences.js) supply the next-game pool. |
| [Free Placement rules](../web/free-placement/settings.js) | Reads v2 and legacy v1 preferences. Historical paired entries expand to their two physical pieces. Pool or randomizer changes redeal the preview queue. |
| [Viewport](../web/ui/viewport-preferences.js) | Split/combined, facemaps, motion, forecast, grids, hints, top-out behavior and layer order. The two compact HUD buttons manage page-local state. |
| [Explorer preferences](../web/ui/explorer-preferences.js) | Color assignment, visible catalog cubes, filter inspection, demo timing and spin. Historical scalar keys remain supported through [preference-storage.js](../web/ui/preference-storage.js). Picker ranges belong to the catalog query. |
| [Appearance editor](../web/ui/view-appearance.js) | A first edit captures an independent profile. Reconstructed can follow Active. Outer cubes initially follow Family. A profile reset writes the published defaults. |
| [Input](../web/input/control-settings.js) and [orbit](../web/input/orbit-settings.js) | Persist tuning separately from connection state. Touch mode publishes both orbit flags together. Camera mode, mouse assignment, calibration and motion limits remain distinct. |

## Keeping the migration intact

1. Locate the consumer and decide whether the value is a preference, rule, temporary input, command or readout. Avoid introducing a hidden control to store a value.
2. Edit the owner and its canonical source. Add a stable SID for a new authored setting. For profile fields, use the profile SID plus the field key. Keep compatibility readers while old saves depend on them.
3. Follow the [regeneration table](DEVELOPMENT.md). Check both HTML sources, generated setup markup, Explorer slots and stylesheet ownership. Review the inventory for unclassified or duplicated controls.
4. Run `npm run test:settings`. Include alternate defaults, invalid and future storage, profile inheritance, draft cancellation and opening a route before Explorer mounts. Rebuild before the game, Explorer and real-browser suites.

For release verification, exercise an interface theme, a Family outline, a Reconstructed palette, Free Placement gravity and Demo duration. Try keyboard search, Back, reset, disabled controls and narrow layouts. Ensure one edit yields one logical update, expensive geometry edits commit on release, and opening a page does not rebuild a mesh, reset a session or start hardware pairing. See the [implementation checklist](IMPLEMENTATION_PLAN.md).
