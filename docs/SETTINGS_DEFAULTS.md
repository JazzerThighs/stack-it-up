# Settings and startup defaults

The gear opens shared settings on all four integrated screens. Search by a control label or [setting ID](SETTING_IDS.md), or select a category. The gear remembers the last live page. The Bluetooth shortcut opens Input directly. On screens at least 900 CSS pixels wide, drag the settings title bar to move the panel. See [settings ownership](SETTINGS_REFACTOR_PLAN.md) for the six categories and standalone differences.

Hover over **(?)**, focus it with the keyboard or tap it on a phone to see the setting ID and field. Tap again or press Escape to dismiss. Find the matching `SID` comment in the defaults file. For example, search for `SID 1007` and add `explodeMenus: 0` to that profile to start with the outer controls hidden. Use a shared SID only when the change should apply to every view that uses the shared default.

## Customize startup values

Edit `createStartupDefaults()` in [startup-defaults.js](../web/ui/startup-defaults.js). Its return value is created once per module instance. The app applies defaults before reading valid stored preferences. A restored Stack It Up game brings its own rules and queue. Opening settings, searching, switching screens and mounting Explorer leave existing choices intact.

| Group | Purpose |
| --- | --- |
| `app` | Device quality, input source, Bluetooth discovery list and export dimensions and layout |
| `appearance` | Shared lighting, cubie geometry and scale, extra colors, ASCII, dithering and transparency tuning |
| `palette` | Six-digit hex colors by physical piece letter |
| `display` | Base assembly choices, viewport sizes, facemap sizing, overlap thickness and UI theme |
| `controls` | Turn timing, Bluetooth, projection, hover, guides and turn width |
| `orbit` | Mouse assignments, touch mode flags, axis selection, initial angles, snapping and response |
| `game` | Stack It Up setup, next-game pool, viewport defaults, model and compatibility values |
| `freePlacement` | Independent pool of IDs 1–9, randomizer, clears and gravity |
| `explorer` | Initial filters and standalone mode, demo timing and spin, color assignment, visible cubes and inherited appearance |
| `viewAppearance` | Overrides for the seven profiles below |
| `layerOrder` | Front-to-back game layer IDs, each present once. Enable `game.customLayers` to apply the custom order. |

For example, set `appearance.cubieScale` to `80` for thinner cubies or set `game.modelShape` to `'gameboy'` for the game model. Set `explorer.countMinO` to the string `'2'` for an initial count limit. Numeric sliders take numbers unless the authored control uses a string. Appearance switches use 0/1 and ordinary switches use booleans. Use the select's option value. For touch camera mode edit `touchCameraMode` near the top of the function. `'classic'` selects free orbit and `'confined'` selects XYZ Orbit. Mouse bindings remain independent.

**Effective values.** Schema defaults, authored choices and valid saved values apply in that order. Shared controls normalize numeric ranges. In this checkout `controls.turnAnimationSpeed` is authored as `10` and [the control schema](../data/controls-settings.json) caps it at `4`. The effective fresh value and control-store reset are **4×**. Filter presets, `?packings=classic`, reduced motion and a game import can independently change what is shown.

A value-only edit needs a rebuild for `dist/`. New schema fields, routes or IDs can also require generation. Follow [the development table](DEVELOPMENT.md). Keep end-of-line SIDs stable. Refer to [the SID index](SETTING_IDS.md) when planning changes. Profile subfields use the profile's SID plus the field name. The 90000 series contains compatibility values. Modern editors can inherit live defaults with ordinary IDs even when no backing input exists.

### Camera and interface defaults

The default mouse bindings use the left button to turn layers, the right button for free orbit and both buttons together for XYZ Orbit. The touch **XYZ Orbit** switch changes background drags. It leaves mouse assignments alone. Free Placement handles active-piece drags separately. The authored camera uses `orbitHorizontal`, `orbitVertical` and `orbitRoll` in degrees relative to F forward and U up. Those settings also define the Reset view and XYZ snap orientation.

The **Black and White** interface theme (`display.uiTheme = 'monochrome'`) styles the interface. The puzzle palettes below determine the piece colors separately.

## Profiles and reset behavior

| Menu label | Key | Where the value is used |
| --- | --- | --- |
| Active (Game) | `active` | Current piece in both games, Hold and queue palette |
| Reconstructed pieces (Game) | `reconstructed` | Released groups in Stack It Up. Shares the Active viewport. |
| Stack (Game) | `stack` | Placed pieces in both games |
| Family Explorer | `family` | Central cube and Explode spacing |
| Family Explorer outer cubes | `familyOuter` | All six outer cubes, including their grids and controls |
| Start Cube (2 Packing) | `start` | Solver Start and the standalone Scrambled cube |
| Target Cube (2 Packing) | `target` | Solver Target and the standalone catalog Target |

The center and outer cubes have independent appearance profiles from the first render. Changing transparency or outlines, or resetting one profile, leaves the other intact. When loading older saves, the app moves the previously active grid and control choices to the outer profile. It retains the saved outer appearance.

An uncustomized Reconstructed profile follows Active. A first edit captures a full independent profile. **Use Active appearance** restores live inheritance for Reconstructed. **Reset this view** writes the published profile. Focus a supported control to see its published default. **Reset this setting** or **Alt+Backspace** invokes that control's edit path.

**Cube size** changes framing. **Cubie size** (`cubieScale`) changes geometry. **Family Explorer** controls **Exploded cube spacing** (3–8 cubies, initially 4). **Family Explorer outer cubes** controls **Show outer cube grids**, **Show outer cube controls** and the appearance of all six outer cubes. Expensive geometry sliders can preview a value during dragging and commit on release.

## Composition, transparency and lines

Choose separate representations for **Detected whole tetracubes**, **Cubie fragments** and **Extra cubies**. Whole geometry follows the current detection or [retained cuts](RetainedShapes.md). Extras have no whole-piece geometry. The facemaps use the matching view and category.

Each profile has independent controls for whole pieces, individual/disconnected cubies and extras. **Transparency** owns model opacity. **Wireframes** and **Outlines** each have their own enable switches, opacity, color, thickness and shader-following option. **Edit model opacity** returns to Transparency. At 0% model opacity the fill disappears. Visible outlines can remain. Legacy `*Transparency` defaults run in the opposite direction to model opacity.

**Dither-style transparency** starts enabled. It uses pixel coverage with depth testing. **Transparency grain** sets the pixel pattern size and **Opacity response** adjusts coverage. Turn the option off for smooth blending and depth sorting in supported styles. The Dithered screen shader and recent-placement ghost still use pixel coverage. See [the draw pipeline](../web/render/pipeline.js) for these exceptions.

| Outline merge control | Scope |
| --- | --- |
| Whole tetrominos | Group the complete accepted piece into one outline |
| Same set | Merge overlapping outlines within a set |
| Across sets | Combine sets within the same cube. Requires same-set merging. |
| Across views | Opt in each participating view on the same canvas. Each Explode satellite is treated as a separate view. |

## Wrong shapes in Stack It Up

On **Active (Game)** or **Reconstructed pieces (Game)**, set **Detected whole tetracubes** to **Whole Tetrominos / Retained Shapes**. **Show wrong shapes as whole tetrominos** starts checked to preserve the previous appearance. Uncheck it to use fragment styling for incorrect shapes. Choose individual cubies or solids under **Cubie fragments**. Retained mode uses separate cubies for an incorrect whole shape.

Active checks the queued piece, including either mirror for J/L and S/Z free choices. When the game supplies five or six active cubies, the matching four form the piece and spare cubies keep their fragment styling. If more than one shape fits, hover or focus a placement choice to preview its exact four cubies.

Reconstructed pieces use their own allowed shapes regardless of whether the current piece is complete. The whole-piece outline merge applies only to accepted shapes. The separate same-set and across-set merge controls still apply to fragments. For individual outlines, enable outlines for fragments and leave same-set merging off.

## Combining shaders

Open **Settings → Cube Appearances**, choose a view and open **Shader gallery**. The Combinations category replaces all four stages. Switch the gallery category to change just one stage. For example, choose **Arcade cabinet** and then change Surface shader to **Wood grain**. The CRT screen and EGA colors stay in place. The [gallery samples](../web/ui/shader-gallery.png) use a fixed scene so you can compare effects. Your own lighting, palette and tuning affect the live result.

Use **Shader combinations** for precise control. Each view has four stages.

| Stage | Examples | Controls |
| --- | --- | --- |
| Surface shader | Crystal, Chrome, Velvet, Marble, Aurora, Hammered copper | Surface strength, pattern coordinates and scale |
| Illustration shader | Hologram, Crosshatching, Stained glass, Ink wash, Circuit board | Illustration strength, ink density, drawing ink and paper for print styles |
| Color processing | Game Boy green, Cyanotype, Heat vision, Film noir, Depth gradient | Color processing strength |
| Screen shader | CRT, VHS, Braille, Neon glow, Mosaic, Oil paint | Screen detail size and strength. ASCII and Dithered have dedicated controls. |

Try **Crystal** under Surface shader and **Hologram** under Illustration shader to recreate the last example below.

![One angular T piece with Default, Crystal, Hologram, and both effects combined](shader-combinations.png)

From left to right, the same angular T piece uses Default, Crystal, Hologram, and Crystal with Hologram. These samples were rendered directly with the app's shaders in ANGLE.

**Shader preset** on the view page selects a complete set of stages and keeps the tuning values. Custom indicates a combination without a named preset. Older saved shader selections load as equivalent presets. **Reset this view** restores all appearance defaults for that view.

- Surface strength and illustration strength blend each stage independently. Crystal simulates facets and reflected light without changing the model geometry.
- Animation speed starts at zero. Increase it for Hologram, Plasma, Lava lamp, Aurora, Water caustics, Galaxy, VHS or Ripple glass. The system reduced-motion preference pauses these animations.
- Piece coordinates keep the pattern on a moving piece. Cubie coordinates repeat it on each cell. Cube coordinates follow the playfield. Screen coordinates hold the pattern still as the cube turns.
- Pattern scale, rotation and seed affect both Crystal and Hologram. Turn off **Keep piece hues** to choose a filter color and its influence. Brightness and contrast apply to the combined shading.
- Duotone maps shadow and highlight values to **Drawing ink** and **Paper**. Use **Hue shift angle** for Hue shift, or choose **Color splash target** to keep one family of hues in an otherwise grayscale scene.
- The Outlines and Wireframes pages have separate switches to apply the model shader to those lines. Model opacity remains on the Transparency page.

To give Active both effects with slow animation, replace its empty entry inside `viewAppearance` and keep the existing SID comment.

```js
active: {
  surfaceShader: 'crystal',
  illustrationShader: 'hologram',
  shaderSpeed: 0.5,
  shaderSpace: 'piece'
}, // SID 1001: viewAppearance.active
```

## Cube appearance palettes

Each profile's **Color palette** selector sits above the composition controls. [Palette presets](../web/render/palette-presets.js) update all nine piece swatches in the current view. Individual edits can produce a Custom palette. Standard Tetris is the startup palette. Saved preferences take precedence.

Extra Corners, Extra Edges, Extra Centers and Extra Core follow the piece swatches. Their shared `appearance` keys are `extraCornerColor`, `extraEdgeColor`, `extraCenterColor` and `extraCoreColor`. The defaults are white, white, black and grey. Each profile can override them separately. Changing a piece preset leaves extras intact. **Reset this view** restores the authored extra colors. Older profiles inherit missing fields, and historical packing markers do not override the cell-type colors.

## Device preferences and session state

- **Game rules** edits the running Stack It Up rules. The pool is for the next game. Choose-next travels with the session. New Game copies rules into a separate draft and Cancel discards it.
- **Reset Free Placement rules** restores its pool, randomizer, clear and gravity choices. Bag changes redeal the previews while preserving the current and held pieces.
- **Family Explorer & Solver** exposes Demo duration (100–2,000 ms) and spin (0–360 degrees per second), packing colors, export and the picker. Reset demo settings restores the authored duration and spin. Visible cubes applies to standalone catalog browsing. Filter inspection is saved separately from the interactive query.
- **Camera & input** persists the two gesture windows in milliseconds. Zero disables that recognizer. Recognition timing, gyro smoothing, game animation and Demo timing are separate controls. See [Bluetooth](BLUETOOTH.md).

## Test a change

Run `npm run test:settings`. [Alternate-default tests](../tests/defaults-customization.mjs) exercise customized profiles in isolated processes without editing the authored file. Startup and reset tests compare with the current policy. Gameplay and renderer scenarios use [explicit fixtures](../tests/fixtures/behavior-defaults.mjs) loaded before application modules. The browser test injects a scenario profile into its own local server. A scenario value is insufficient evidence of the shipped default.

After rebuilding, exercise fresh and saved preferences, a scoped reset and a screen switch. For a different device preference, check storage and inheritance before changing schema values.
