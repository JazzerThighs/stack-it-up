# Cultivating startup defaults

Edit `createStartupDefaults()` in `web/ui/startup-defaults.js`.
It runs once when the application modules load, before stored preferences are read.
The game and explorer apply their own control defaults before starting their controllers.
Opening settings, switching apps, or wrapping an existing explorer never reapplies them.

| Group | What to customize |
| --- | --- |
| `appearance` | Lighting, Jelly/Tengen tuning, cubie scale, ASCII, dithering and transparency tuning |
| `palette` | Piece-letter to hex-color mapping |
| `display` | Assembly and size for game active/stack, family, practice start and target cubes; UI theme |
| `controls`, `orbit` | Shared input, feedback, camera and mouse settings |
| `game` | Game rules, queue pool, game model/effect, transparency, grids and hints |
| `freePlacement` | Bag piece IDs, randomizer, clears, gravity direction and timing |
| `viewAppearance` | Per-view overrides for the seven appearance profiles |
| `explorer` | Demo turn duration in milliseconds, camera spin in degrees per second, initial filter ranges, mode, explorer model/effect, colors, transparency and visible cubes |
| `layerOrder` | Rendering layers, front to back; keep each layer exactly once |

For example, change `appearance.cubieScale` from `100` to `80`,
`game.modelShape` to `gameboy`, or `explorer.countMinO` to `2`.
Edit the corresponding literal inside the function; do not add calls to UI setters.
Appearance switches use numeric 0/1, ordinary switches use booleans,
and selects use their option values. The schema files list legal choices and ranges.

Saved preferences override these defaults. Preference-reset buttons use the curated
values. A restored/shared puzzle still restores its own rules and state. Reduced-motion
preferences can disable animations. An explicit classic-collection URL overrides the
initial dataset. Commands such as selecting a filter preset or resetting filters keep
their stated behavior; they are not startup-default application.

No settings regeneration is required just to change this function. Rebuild with
`npm run build` to update the running `dist` application. Run `npm run test:settings`
to check the configuration. Schemas still own control labels, validation and generated
HTML; a newly added schema field falls back to its schema default until you add an
override to this function.

## Tests do not prescribe your preferences

Startup, fallback and reset tests compare against the curated defaults, including
palette colors. They validate supported keys, types and values, not a particular
choice of color, effect, camera, size or game rule. `tests/defaults-customization.mjs`
runs those contracts with alternate preferences in isolated processes and is part
of the settings CI suite. It does not edit your defaults file.

Gameplay, input and rendering scenarios import `tests/fixtures/behavior-defaults.mjs`
before loading application modules. Its JSON profile supplies explicit, repeatable
test inputs; it is not the product default policy. Built-app smoke tests apply it to
their own module instances. The real-browser test serves that profile from its local
test server without modifying `dist` or the published application. When adding a
scenario, explicitly configure any required settings rather than assuming the user's
startup choices. Keep startup-policy tests separate from this scenario fixture.

## One settings dialog

The gear opens the same navigator in all four modes. Family Explorer & Solver contains demo playback, visible cubes, color assignment and model export. Both games can edit Explorer preferences before loading the packing data. Export and Choose Packing load the controller when needed. Shared input, theme and appearance editors have one home. Standalone Explorer retains its own settings surface.
The Stack It Up queue pool is a device preference for the next game. The choose-next option travels with the saved game. New Game opens a separate draft of the game rules and queue choices. Cancel discards the draft. Start applies the selected rules once.

## Cube appearance palettes

Settings > Cube Appearances groups Active (Game), Reconstructed pieces (Game), Stack (Game), Family Explorer, Family Explorer outer cubes, Start Cube (2 Packing), and Target Cube (2 Packing). Each page has a Color palette selector above the composition controls. Presets are authored in web/render/palette-presets.js; individual color edits show Custom. Selecting a preset affects only that view and is saved with its appearance profile. Standard Tetris is the startup palette; saved preferences still take precedence.

Piece color swatches sit directly below each view palette selector, followed
by Extra Corners, Extra Edges, Extra Centers and Extra Core. The shared
`appearance.extraCornerColor`, `extraEdgeColor`, `extraCenterColor` and
`extraCoreColor` defaults in startup-defaults.js are white, white, black and
grey respectively. Each view can override these independently. Presets affect
piece colors only; Reset this view restores authored extra-color defaults.
Old saved profiles inherit missing extra-color fields, while historical extra
color markers in packing data no longer override type-based rendering.

## Bluetooth gesture timing

`controls.bluetoothSliceWindow` and `controls.bluetoothWideWindow` in
startup-defaults.js set the authored slice-pairing and gyro-assisted wide-turn
completion windows in milliseconds. Saved controls override these values;
each Bluetooth timing slider has its own reset button. Zero disables the
corresponding recognizer. Timing changes recognition latency, not animation
speed; `controls.turnAnimationSpeed` remains independent. See BLUETOOTH.md for
direction rules, gyro tolerance, timing tradeoffs and physical validation.

## Stable setting IDs for menu design

Every authored setting has an end-of-line `SID` comment in `startup-defaults.js`. Use these numbers to describe menu layouts; see [the complete setting ID index](SETTING_IDS.md). IDs in the 90000+ range are legacy-only or have no modern behavior. Shared defaults that seed modern views retain their IDs. The index also identifies superseded controls and native compatibility defaults. Keep IDs stable when reordering settings or changing defaults.

Use Active appearance makes reconstructed pieces follow the current piece again, including future edits. Reset this view restores the authored appearance for that profile.

Free Placement rules can be edited before starting a Free Placement game. Reset Free Placement rules restores the authored pool, randomizer, clear and gravity options. A running game deals a new preview queue if its bag configuration changes. Reset demo settings restores the authored turn duration and spin speed. Both commands save the restored values on the current device.

When adding a startup setting, assign its SID in the defaults function and run `node tools/generate-setting-ids.mjs`. The settings suite verifies the index against every authored key, including the Touch Camera Mode choice.

Family Explorer outer cubes follow the center appearance until first customized. One outer profile styles all six satellites. Spacing, outer grid visibility, and physical controls belong to the exploded scene under Family Explorer.

## Device preferences and resets

The viewport store owns the integrated layout, facemaps, grid, hint, motion and layer settings. The Explorer preferences store owns demo timing, color assignment, visible cubes and filter inspection. Each store resolves valid saved fields over the authored defaults. The existing demo, inspect and top-out keys continue to work. Packing filters are interactive query inputs, and a restored game supplies its own session rules.

Focus a settings control to see its published default. **Reset this setting** or **Alt+Backspace** applies that value through the same handler as an edit. A profile reset applies the published profile, while **Use Active appearance** makes reconstructed pieces follow future Active edits.
