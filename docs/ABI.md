# Wasm interface and saved state

The browser loads `cube_stack.wasm`. [src/abi.rs](../src/abi.rs) exposes numeric C ABI functions and reusable linear-memory buffers. [transport.js](../web/engine/transport.js) validates and copies results. The [generated signatures](../web/engine/wasm-exports.d.ts) list every export.

| Contract | Current format | Source |
| --- | --- | --- |
| Live Stack It Up snapshot | ABI 4, 226 unsigned 32-bit words | [engine-abi.json](../data/engine-abi.json) |
| Animation events | 86 words per record for either board | Same ABI schema |
| Free Placement result | 82 words on a successful placement | [Native entry point](../src/abi.rs) and [transport](../web/engine/transport.js) |
| Free Placement checkpoint | 59 words, version 1 | [Board codec](../src/free_save.rs) and [session codec](../web/free-placement/checkpoint.js) |
| Native Stack It Up save | Imports v1–v8, exports v2–v8 according to state | [game-contract.json](../data/game-contract.json) and [sharing.rs](../crates/puzzle-core/src/engine/sharing.rs) |
| Share text | `StackItUp-state` v1, dimensions `[3,3,3]` | [game/session.js](../web/game/session.js) |
| Installed screen preference | `stack-it-up.last-screen.v1` stores `game`, `free`, `explorer` or `solver` | [launch.js](../web/platform/launch.js) |
| Stack It Up autosave | `stack-it-up.session.game.0` and `.1`, envelope and payload v1. Reads `stack-it-up.saved-game.v1` when empty. | [local-game.js](../web/ui/local-game.js) and [checkpoint.js](../web/game/checkpoint.js) |
| Installed profile and backup | Native profile v1, separate `StackItUp-backup` v1 JSON | [Host](../src-tauri/src/profile.rs) and [backup.js](../web/platform/backup.js) |

Each version has its own purpose. A v4 runtime snapshot can accompany a v8 native payload inside a v1 share envelope. Appearance and input storage use independent preference formats.

## Reading memory

Pointers are byte addresses. Word lengths count elements. Call the pointer-producing function before its matching length function and copy the view before another export can reuse a buffer or grow memory. The save exporter instead returns the length first. Use the generated [S, S_LENGTH, E and E_LENGTH constants](../web/engine/snapshot.js) for offsets.

### Stack It Up snapshot

`state_ptr()` and `state_len()` describe the following layout. Each cell mask uses bit `x*9 + y*3 + z`, with the core at bit 13.

| Slots | Contents |
| --- | --- |
| 0–26, 27–53 | Board piece IDs (0 empty, 1–9 resolved pieces) and physical placement IDs |
| 54–55, 56–61 | Active mask, current queue ID and next six IDs |
| 62–68 | Pieces, clears, score, gravity face plus one, top-out, winning move bits, history depth |
| 69–74 | Last face plus one, last piece, cleared plane bits, revision, occupied count including floating cubies, ABI version |
| 75–79 | Automatic placement count and tier bits, clear count, pending choice bits, last placement mask |
| 80–133 | Six face maps of nine cell indices, in native face order U D F B R L |
| 134–139, 140–151 | Six classic display masks, then classic edge/corner inventory pairs. Use the [catalog](3d-implementation.md) for other pieces. |
| 152–157 | Unique face-choice masks only |
| 158–165 | Gravity mode, floating mask, fragment credits, fragment flag, floating count and overlaps, held ID, Hold used |
| 166–171 | Legacy bandage and random-cubie flags, rebuild mode, rebuild mask, pending reconstruction indicator, allowed-move bits |
| 172–198, 199–225 | Rebuilding piece color by cell, then connected white band ID by cell |

Slot 170 is zero when reconstruction is ready. Otherwise it reports the combined count of rebuild IDs and free groups. It is unsuitable for counting only the failed groups. Slot 68 is history depth. Use `game_can_undo()` for actual permission.

The transport decorates each copy with `gameplayRules`, `canUndo`, `rebuildIds` and `groupRequirements`. `active_group_at(cell)` returns a physical ID for a whole group or a high-bit-tagged fragment index. `rebuild_id_at` remains available for compatibility. `group_requirement_at` uses bits 0–8 for allowed shapes and bits 16–21 for connected, scattered, single, domino, bar and V respectively. Consult the group ID to distinguish absence from an empty allowed-shape mask. [Presentation](../web/engine/presentation.js) adds visual history, rotations and origin metadata outside the fixed snapshot.

### Commands and choices

- `game_init(seed)` starts Stack It Up. `game_turn(move)`, `game_hold()`, `game_choose(id)` and `game_undo()` return 1 on acceptance and 0 on rejection. Numbered moves 0–14 cover six faces, three slices and six wide turns. Add 15 for the opposite direction. Use [notation helpers](../web/engine/coordinates.js) for displayed directions.
- `game_piece_pool()` exposes the enabled mask. `game_set_piece_pool(mask, redeal)` accepts a nonempty subset of `0x7ff` subject to game guards. Bit `id-1` selects a queue ID. A full redeal belongs before the first placement. IDs 10 and 11 are J/L and S/Z choices. Only IDs 1–9 appear as resolved board colors.
- Pending choices use IDs 0–5 for a face with exactly one fit. Same-face alternatives and spatial fits receive consecutive IDs from 6. Check all six face slots, then enumerate `game_choice_mask(id)` from 6 until zero. `game_choice_piece(id)` supplies the resolved shape. Slot 78 sets bit `min(id,31)` and cannot encode all candidate details. Spatial locks have no last face.
- A core inventory uses active bit 13. Enumerate `game_core_option(i)` from zero until a zero mask. `game_select_core(mask,0)` previews. `game_select_core(mask,1)` confirms subject to occupancy and reconstruction. The JS adapter exposes `game_preview_core` and `game_place_core`.
- `previews_ptr(move)` and `previews_len()` return triples of destination mask, piece code and source mask. The adapter deduplicates destinations and unions sources.
- `game_debug_piece(held,piece)` and `game_set_next(piece)` handle explicit piece selection. Keep debug permission and the session's choose-next flag distinct.

### Events, meshes and Free Placement

`events_ptr()` selects the Stack It Up trace. `free_events_ptr()` selects Free Placement. Read the shared `events_len()` immediately after the desired pointer. Each record contains kind, mask, face/plane field, 27 board values, 27 placement IDs, 27 origins, floating mask and fragment credits. Kinds 1–5 represent target lock, clear, gravity, fragment lock and release. The free board records clear and gravity events during resolution.

`mesh_ptr()` and `mesh_len()` expose interleaved float32 positions, normals and RGB, nine floats per vertex. The `band_mesh_*_ptr` family supplies connected geometry at different levels of style tuning. Copy using `band_mesh_len()` before another mesh request. Test-only fixtures stay out of release builds.

`free_game_reset()` clears the separate board. `free_game_place(piece,mask,config,slice_gravity,random_face)` accepts a physical catalog ID, legal four-cell placement and no stack overlap. The JS caller supplies the configured clear/gravity bits and a random face. Rejection returns zero. Success returns one and writes the following result at `game_transfer_ptr()`.

| Words | Meaning |
| --- | --- |
| 0–26 | Settled board colors |
| 27 | Cumulative planes cleared |
| 28–54 | Settled placement IDs |
| 55–81 | Pre-resolution cell index for each resulting position, used to restore retained mesh segments |

Copy all 82 words immediately. Both games reuse the same transfer area for import and export.

### Free Placement checkpoint

`free_game_export()` returns the number of words written to `game_transfer_ptr()`. Copy a complete record there before calling `free_game_import(len)`. Import returns one only after validating the record. On rejection it returns zero and leaves both games unchanged.

| Words | Version 1 |
| --- | --- |
| 0–1 | Little-endian `FREE` magic and version |
| 2–3 | Placement count and planes cleared |
| 4 | Last eligible gravity plane plus one, or zero if none |
| 5–31 | Settled piece IDs, zero for empty |
| 32–58 | Placement IDs, zero for empty |

The [session](../web/free-placement/session.js) stores the native words together with the snapped pose, retained source masks and origins, five previews, Hold state, top-out, rule values, piece pool, randomizer and independent xorshift32 states for draws and gravity. The next placement supplies new rule bits, slice gravity and the next random face. A source object is shared by the surviving segments of one placement.

Two profile keys, `stack-it-up.session.free.0` and `stack-it-up.session.free.1`, hold alternating full records. Each has an envelope version, mode, payload format, revision and checksum. On reload, try the highest valid revision first. Unknown newer formats block writes. See [recovery tests](../tests/free-session.mjs) and [gameplay rules](GAMEPLAY_RULES.md).

## Rule configuration

`game_configure_rules(word)` validates the current Stack It Up rules. `game_rules()` returns that word or `0xffffffff` for legacy mode. [gameplay-settings.js](../web/ui/gameplay-settings.js) and [rules.rs](../crates/puzzle-core/src/engine/rules.rs) consume generated constants. At least one clear type is required and enabled release needs an eligible size.

| Bits | Meaning in the configured word |
| --- | --- |
| 0 | For Science |
| 1–4 | Full face, ring face, full slice, ring slice |
| 5, 6–7, 8 | Gravity enabled, direction (toward, away, down, random), after every turn/placement |
| 9, 10–13 | Release enabled and eligible sizes 1 through 4 |
| 14, 15 | Require connection at lock, legacy facebound restriction |
| 16–17 | One attempt per plane, one per new piece, or all after a clear |
| 18–19 | Equal by group, random cell, largest first, smallest first |
| 20 | At most one cell of fall per event |
| 21–23 | Queue-enabled shapes, original shape choices, modern shape-rule semantics |
| 24 | Move whole layers |

Slice-triggered gravity is a separate flag. Plane IDs 0–5 are faces and 6–8 are the X, Y and Z middle planes. In the save, 9 indicates no remembered plane. Legacy setters for bandaging, early lock, slice mode and release policies remain for old games and configuration compatibility. The older `game_set_release_rules` selection codes include a cubie-weighted option. Use the table above for the modern word.

## Native saves and browser envelopes

`game_export()` returns a word count. Copy that many unsigned values from `game_transfer_ptr()`. To import, write up to 512 unsigned words and call `game_import(length)`. The generated validator checks section sizes, counts, version and complete consumption. Native decoding checks semantics before replacing state. `game_restore(length)` uses the same validator and clears the previous Undo history only on success. `game_import(length)` keeps manual imports undoable. This addition leaves ABI 4 and the exported word layout unchanged.

| Version | Added capability |
| --- | --- |
| 1 | Base header, board, placement IDs, queue, floating cubies, rebuild IDs, bands and last clears |
| 2 | Slice gravity and single-cell fall flags |
| 3 | Release options, last release turn and free-group masks |
| 4 | Configured rule word and remembered plane |
| 5 | Spatial pieces and piece pool. Legacy mode can use the sentinel rule word. |
| 6 | New reconstruction semantics with the v5 layout |
| 7 | Eleven queue options, free-choice origin pairs and plane gravity |
| 8 | One original shape mask per free group. Older imports derive fragment origins from the loaded position. |

The share codec writes hexadecimal `words` plus preview masks and `chooseNext`. Loading validates the format, dimensions, version and hex words, then passes the words to the engine. Editing preview masks alone has no effect. Neither sharing nor autosave carries the previous session's Undo stack or GPU resources.

Local autosave stores numeric words and `chooseNext`. Its visual record uses a table of original masks indexed by placement, separate 27-cell stack and floating layers, and 27 solid rotations. Occupied cells reference a source index, original cell and rotation index. Two identical masks can belong to different placements. A pre-0.1.5 save can reconstruct only the information in its engine words. Save after accepted changes and Undo, before presentation. Skip identical records.

### Installed profile and interchange

The app reads the highest verified native revision before constructing the preference stores. Each native record has a version, revision, allowlisted string map and SHA-256 of the serialized version, revision and sorted map. The host chooses the directory and filenames. Both generations use the same limits of 512 KiB per entry and 2 MiB per file. A stale token cannot overwrite newer progress.

The separate `StackItUp-backup` v1 JSON document contains `format`, `version`, `createdAt`, `values` and a hexadecimal SHA-256 checksum of its compact JSON body without the checksum. This detects accidental changes. It provides no encryption or proof of authorship. Preview validates the data again using an isolated engine and the local catalog. Each included mode contributes one verified save. Confirmation replaces preferences and the listed modes in one native generation, then reloads. See [backup and restore](../STANDALONE.md#backup-and-restore).

After schema or signature changes follow the [regeneration table](DEVELOPMENT.md). Run `npm run test:core`, rebuild, then run `npm run test:engine` and `npm run test:game`. [Sharing regressions](../tests/sharing.rs) cover version compatibility and rejected input. [Free Placement tests](../tests/free-placement.mjs) cover board isolation and placement.
