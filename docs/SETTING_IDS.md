# Startup setting identification numbers

The `SID` comments in [startup-defaults.js](../web/ui/startup-defaults.js) identify authored settings for design and review. For instance, SID 6001 is the turn animation speed under Camera & input. Storage keys, native rule bits and DOM IDs have their own contracts. See [startup and reset behavior](SETTINGS_DEFAULTS.md) and [editor ownership](SETTINGS_REFACTOR_PLAN.md).

Hover, focus or tap **(?)** next to a setting to see its SID and default path. Search Settings for `6001`, `SID 6001` or `#6001`. For a profile, combine the number with a field, such as `1007 explodeMenus`. The optional shared SID points to the value that seeds a field before customization. Use the profile SID to change one view only.

Search results follow the current menu and its visibility rules. For example, the Hold pocket selector (8064) appears when Debug mode is enabled. **Choose packing** shows IDs in the picker itself. Look up any ID directly in the defaults file, even if that menu is closed. Actions, readouts and one-time inputs such as a Bluetooth address have no startup setting.

The generator also writes the [in-app lookup](../web/ui/setting-ids.generated.js). Keep existing IDs when moving or renaming a setting without changing its meaning. Reserve retired IDs. Allocate the next unused ID in the appropriate range for a new setting. Edit the authored source and run `node tools/generate-setting-ids.mjs` after any required settings generation. Everything below the generated marker comes from [the inventory](../tools/settings-inventory.mjs) and [the generator](../tools/generate-setting-ids.mjs).

| Range | Scope |
| --- | --- |
| 1001-1999 | Per-view override profiles |
| 2001-2999 | Layer order |
| 3001-3999 | Palette colors |
| 4001-4999 | Shared appearance defaults |
| 5001-5999 | Display defaults |
| 6001-6999 | Controls, Bluetooth and animation |
| 7000-7999 | Touch camera mode, orbit and mouse |
| 8001-8999 | Modern game defaults |
| 10001-10999 | Explorer defaults |
| 11001-11999 | Free Placement rules |
| 12001-12999 | Device preferences, Bluetooth selection and model export defaults |
| 90001+ | Legacy-only / no modern behavior |

Each per-view object has a profile SID. Pair that SID with the field name, such as SID 1001 / `extraCornerColor`. An empty profile inherits its base values. The layer-order list has a single SID for the entire ordering.

Shared appearance, model, assembly, palette and opacity defaults seed the seven profile editors. The game and Explorer read those fallback values from their owners. The packing picker owns the filter inputs.

The native setup adapter still accepts the legacy gameplay defaults before applying the modern rules word. Imported games supply their own rules. Reserved appearance SIDs identify superseded choices whose controls have been removed.

## Fields inside an appearance profile

Use these keys inside the matching `viewAppearance` entry. The suffix `<category>` expands to `Whole`, `Fragments` or `Extras`.

| Editor | Profile fields | Scope or alias |
| --- | --- | --- |
| Composition and shape | `whole`, `fragments`, `extras`, `modelShape`, `effect` | All seven profiles |
| Wrong shapes | `showWrongShapes` | Active and Reconstructed pieces only. Set to 0 to treat incorrect whole shapes as fragments. Defaults to 1. |
| Shader combinations | `surfaceShader`, `illustrationShader`, `screenShader`, `colorProcessing` | Each view accepts a preset through `effect` or independent stages. See [Combining shaders](SETTINGS_DEFAULTS.md#combining-shaders). |
| Shader tuning | `shaderSurfaceStrength`, `shaderIllustrationStrength`, `shaderScreenSize`, `shaderScreenStrength`, `shaderColorStrength`, `shaderHue`, `shaderAccent`, `shaderInkDensity`, `shaderInk`, `shaderPaper`, `shaderSpace`, `shaderScale`, `shaderRotation`, `shaderSeed`, `shaderSpeed`, `shaderPreserveColors`, `shaderTint`, `shaderColorInfluence`, `shaderBrightness`, `shaderContrast` | Per-profile ranges, options and defaults live in `web/render/shader-settings.js`. |
| Cube size | `size` | Reconstructed pieces use the Active viewport size |
| Palette | `palette` and the four `extra*Color` fields | Preset and nine piece swatches edit one palette. Extra colors can be set individually. |
| Transparency | `opacity<category>` | The Wireframes shortcut returns to this editor |
| Wireframes | `wire<category>`, `wireOpacity<category>`, `wireWidth`, `wireColor`, `wireFollowShader` | All profiles |
| Outlines | `outline<category>`, `outlineOpacity<category>`, `outlineWidth`, `outlineColor`, `outlineFollowShader`, `wireMergeWhole`, `wireMergeSet`, `wireMergeAcross`, `wireMergeLayers` | Across-set merging requires same-set merging and stays inside one cube. Across-view merging is independent and applies between opted-in views on the same canvas. Each outer cube is a separate view. |
| Material, lighting and model tuning | Keys listed under `appearance` in the SID table | Each profile accepts its own overrides |
| Exploded scene | `explodeSpacing` | Family Explorer (1003) owns spacing. |
| Outer cubes | `explodeOuterGrids`, `explodeMenus` | Family Explorer outer cubes (1007) owns grid and control visibility for all six outer cubes. |
| Reset and inheritance | **Reset this view**, **Use Active appearance** | Each profile has a reset. Reconstructed pieces also have the inheritance action. |

## Authored settings

<!-- generated setting IDs -->

| SID | Authored key | Canonical home | Status / notes |
| --- | --- | --- | --- |
| 1001 | `viewAppearance.active` | Cube appearances / Active (Game) | Live override profile |
| 1002 | `viewAppearance.stack` | Cube appearances / Stack (Game) | Live override profile |
| 1003 | `viewAppearance.family` | Cube appearances / Family Explorer | Live override profile |
| 1004 | `viewAppearance.start` | Cube appearances / Start Cube (2 Packing) | Live override profile |
| 1005 | `viewAppearance.target` | Cube appearances / Target Cube (2 Packing) | Live override profile |
| 1006 | `viewAppearance.reconstructed` | Cube appearances / Reconstructed pieces (Game) | Live override profile |
| 1007 | `viewAppearance.familyOuter` | Cube appearances / Family Explorer outer cubes | Live override profile |
| 2001 | `layerOrder` | Viewport & interface / Layer order | Live default |
| 3001 | `palette.O` | Cube appearances / each profile | Live default |
| 3002 | `palette.T` | Cube appearances / each profile | Live default |
| 3003 | `palette.L` | Cube appearances / each profile | Live default |
| 3004 | `palette.J` | Cube appearances / each profile | Live default |
| 3005 | `palette.S` | Cube appearances / each profile | Live default |
| 3006 | `palette.Z` | Cube appearances / each profile | Live default |
| 3007 | `palette.B` | Cube appearances / each profile | Live default |
| 3008 | `palette.D` | Cube appearances / each profile | Live default |
| 3009 | `palette.F` | Cube appearances / each profile | Live default |
| 4001 | `appearance.extraCornerColor` | Cube appearances / each profile | Live default |
| 4002 | `appearance.extraEdgeColor` | Cube appearances / each profile | Live default |
| 4003 | `appearance.extraCenterColor` | Cube appearances / each profile | Live default |
| 4004 | `appearance.extraCoreColor` | Cube appearances / each profile | Live default |
| 4005 | `appearance.solidUniform` | Cube appearances / each profile | Live default |
| 4006 | `appearance.solidColor` | Cube appearances / each profile | Live default |
| 4007 | `appearance.solidFixed` | Cube appearances / each profile | Live default |
| 4008 | `appearance.solidGray` | Cube appearances / each profile | Live default |
| 4009 | `appearance.ditherTransparency` | Cube appearances / each profile | Live default |
| 4010 | `appearance.lightAzimuth` | Cube appearances / each profile | Live default |
| 4011 | `appearance.lightElevation` | Cube appearances / each profile | Live default |
| 4012 | `appearance.lightIntensity` | Cube appearances / each profile | Live default |
| 4013 | `appearance.lightAmbient` | Cube appearances / each profile | Live default |
| 4014 | `appearance.ditherLevels` | Cube appearances / each profile | Live default |
| 4015 | `appearance.ditherSize` | Cube appearances / each profile | Live default |
| 4016 | `appearance.ditherContrast` | Cube appearances / each profile | Live default |
| 4017 | `appearance.ditherMidpoint` | Cube appearances / each profile | Live default |
| 4018 | `appearance.asciiSize` | Cube appearances / each profile | Live default |
| 4019 | `appearance.asciiExposure` | Cube appearances / each profile | Live default |
| 4020 | `appearance.asciiDensity` | Cube appearances / each profile | Live default |
| 4021 | `appearance.asciiCoverage` | Cube appearances / each profile | Live default |
| 4022 | `appearance.asciiBlend` | Cube appearances / each profile | Live default |
| 4023 | `appearance.lightPieces` | Cube appearances / each profile | Live default |
| 4024 | `appearance.lightCubies` | Cube appearances / each profile | Live default |
| 4025 | `appearance.lightSolids` | Cube appearances / each profile | Live default |
| 4026 | `appearance.lightOther` | Cube appearances / each profile | Live default |
| 4027 | `appearance.jellyCornerO` | Cube appearances / each profile | Live default |
| 4028 | `appearance.jellyBevel` | Cube appearances / each profile | Live default |
| 4029 | `appearance.jellyProfile` | Cube appearances / each profile | Live default |
| 4030 | `appearance.jellyElbows` | Cube appearances / each profile | Live default |
| 4031 | `appearance.jellyOpening` | Cube appearances / each profile | Live default |
| 4032 | `appearance.cubieScale` | Cube appearances / each profile | Live default |
| 4033 | `appearance.transparencyGrain` | Cube appearances / each profile | Live default |
| 4034 | `appearance.transparencyResponse` | Cube appearances / each profile | Live default |
| 5001 | `display.familyPieces` | Cube appearances / Family Explorer, Family Explorer outer cubes | Live default |
| 5002 | `display.practiceStartPieces` | Cube appearances / Start Cube (2 Packing) | Live default |
| 5003 | `display.practiceTargetPieces` | Cube appearances / Target Cube (2 Packing) | Live default |
| 5004 | `display.activePieces` | Cube appearances / Active (Game), Reconstructed pieces (Game) | Live default |
| 5005 | `display.stackPieces` | Cube appearances / Stack (Game) | Live default |
| 5006 | `display.gameActiveSize` | Cube appearances / Active (Game), Reconstructed pieces (Game) | Live default |
| 5007 | `display.gameStackSize` | Cube appearances / Stack (Game) | Live default |
| 5008 | `display.familySize` | Cube appearances / Family Explorer, Family Explorer outer cubes | Live default |
| 5009 | `display.faceMapSize` | Viewport & interface / Face map Faces & middle slices | Live default |
| 5010 | `display.practiceStartSize` | Cube appearances / Start Cube (2 Packing) | Live default |
| 5011 | `display.practiceTargetSize` | Cube appearances / Target Cube (2 Packing) | Live default |
| 5012 | `display.uiTheme` | Viewport & interface / Interface theme | Live default |
| 5013 | `display.overlapThickness` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 6001 | `controls.turnAnimationSpeed` | Camera & input / Turn animations | Live default |
| 6002 | `controls.bluetoothSliceWindow` | Camera & input / Input | Live default |
| 6003 | `controls.bluetoothGyroSmoothing` | Camera & input / Input | Live default |
| 6004 | `controls.bluetoothGyroResponse` | Camera & input / Input | Live default |
| 6005 | `controls.bluetoothGyroSpeed` | Camera & input / Input | Live default |
| 6006 | `controls.bluetoothGyroAcceleration` | Camera & input / Input | Live default |
| 6007 | `controls.bluetoothNeutralCutoff` | Camera & input / Input | Live default |
| 6008 | `controls.bluetoothNeutralDelay` | Camera & input / Input | Live default |
| 6009 | `controls.bluetoothNeutralSpeed` | Camera & input / Input | Live default |
| 6010 | `controls.bluetoothNeutralTolerance` | Camera & input / Input | Live default |
| 6011 | `controls.bluetoothWideWindow` | Camera & input / Input | Live default |
| 6012 | `controls.hoverRings` | Viewport & interface / Hints and analysis / Hover feedback | Live default |
| 6013 | `controls.ringLabels` | Viewport & interface / Hints and analysis / Hover feedback | Live default |
| 6014 | `controls.hoverOutline` | Viewport & interface / Hints and analysis / Hover feedback | Live default |
| 6015 | `controls.hoverIdentities` | Viewport & interface / Hints and analysis / Hover feedback | Live default |
| 6016 | `controls.showArrows` | Camera & input / Input | Live default |
| 6017 | `controls.arrowGuides` | Camera & input / Input | Live default |
| 6018 | `controls.classicControls` | Camera & input / Input | Live default |
| 6019 | `controls.freeOrbit` | Camera & input / Camera | Live default |
| 6020 | `controls.perspectiveCamera` | Camera & input / Camera | Live default |
| 6021 | `controls.wideTurns` | Camera & input / Input | Live default |
| 6022 | `controls.bluetoothPackingNeutral` | Camera & input / Input | Live default |
| 6023 | `controls.bluetoothGestureTightness` | Camera & input / Input | Live default |
| 6024 | `controls.bluetoothGestureTolerance` | Camera & input / Input | Live default |
| 6025 | `controls.bluetoothGyroTightness` | Camera & input / Input | Live default |
| 6026 | `controls.bluetoothWideSensitivity` | Camera & input / Input | Live default |
| 7000 | `orbit.touchCameraMode` | Camera & input / Orbit controls | Authoring choice for orbitSettling and orbitConfined |
| 7001 | `orbit.mouseLeft` | Camera & input / Camera / Orbit controls / Mouse buttons | Live default |
| 7002 | `orbit.mouseRight` | Camera & input / Camera / Orbit controls / Mouse buttons | Live default |
| 7003 | `orbit.mouseBoth` | Camera & input / Camera / Orbit controls / Mouse buttons | Live default |
| 7004 | `orbit.mouseBothEnabled` | Camera & input / Camera / Orbit controls / Mouse buttons | Live default |
| 7005 | `orbit.orbitSettling` | Camera & input / Orbit controls | Live default |
| 7006 | `orbit.orbitConfined` | Camera & input / Orbit controls | Live default |
| 7007 | `orbit.orbitSnap` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 7008 | `orbit.orbitDiagonalRoll` | Camera & input / Camera / Orbit controls / Axis zones | Live default |
| 7009 | `orbit.orbitAxisLock` | Camera & input / Camera / Orbit controls / Drag response | Live default |
| 7010 | `orbit.orbitDebug` | Camera & input / Camera / Orbit controls / Diagnostics | Live default |
| 7011 | `orbit.orbitDebugOverlay` | Camera & input / Camera / Orbit controls / Diagnostics | Live default |
| 7012 | `orbit.orbitCubeUD` | Camera & input / Camera / Orbit controls / Axis zones | Live default |
| 7013 | `orbit.orbitCubeLR` | Camera & input / Camera / Orbit controls / Axis zones | Live default |
| 7014 | `orbit.orbitCubeFB` | Camera & input / Camera / Orbit controls / Axis zones | Live default |
| 7015 | `orbit.orbitDragGuide` | Camera & input / Camera / Orbit controls / Drag response | Live default |
| 7016 | `orbit.orbitDeadZone` | Camera & input / Camera / Orbit controls / Drag response | Live default |
| 7017 | `orbit.orbitSensitivity` | Camera & input / Camera / Orbit controls / Drag response | Live default |
| 7018 | `orbit.orbitSmoothing` | Camera & input / Camera / Orbit controls / Drag response | Live default |
| 7019 | `orbit.orbitSettleTime` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 7020 | `orbit.orbitSettleDelay` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 7021 | `orbit.orbitHorizontal` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 7022 | `orbit.orbitVertical` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 7023 | `orbit.orbitRoll` | Camera & input / Camera / Orbit controls / Release alignment | Live default |
| 8001 | `game.combined` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8002 | `game.poolPiece1` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8003 | `game.poolPiece2` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8004 | `game.poolPiece4` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8005 | `game.poolPiece3` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8006 | `game.poolPiece5` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8007 | `game.poolPiece6` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8008 | `game.poolPiece7` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8009 | `game.poolPiece8` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8010 | `game.poolPiece9` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8011 | `game.poolPiece10` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8012 | `game.poolPiece11` | Game rules / Stack It Up rules / Queue pieces | Live default |
| 8013 | `game.scienceMode` | Game rules / Stack It Up rules / Debug mode | Live default |
| 8014 | `game.chooseNext` | Game rules / Stack It Up rules / Debug mode | Live default |
| 8015 | `game.clearFullFace` | Game rules / Stack It Up rules / Clear types | Live default |
| 8016 | `game.clearRingFace` | Game rules / Stack It Up rules / Clear types | Live default |
| 8017 | `game.clearFullSlice` | Game rules / Stack It Up rules / Clear types | Live default |
| 8018 | `game.clearRingSlice` | Game rules / Stack It Up rules / Clear types | Live default |
| 8019 | `game.gravityEnabled` | Game rules / Stack It Up rules / Gravity | Live default |
| 8020 | `game.planeGravity` | Game rules / Stack It Up rules / Gravity | Live default |
| 8021 | `game.sliceGravity` | Game rules / Stack It Up rules / Gravity | Live default |
| 8022 | `game.gravityDirection0` | Game rules / Stack It Up rules / Gravity / Direction | Live default |
| 8023 | `game.gravityDirection1` | Game rules / Stack It Up rules / Gravity / Direction | Live default |
| 8024 | `game.gravityDirection2` | Game rules / Stack It Up rules / Gravity / Direction | Live default |
| 8025 | `game.gravityDirection3` | Game rules / Stack It Up rules / Gravity / Direction | Live default |
| 8026 | `game.gravityOccurrence0` | Game rules / Stack It Up rules / Gravity / Timing | Live default |
| 8027 | `game.gravityOccurrence1` | Game rules / Stack It Up rules / Gravity / Timing | Live default |
| 8028 | `game.fallOneCell` | Game rules / Stack It Up rules / Gravity / Fall distance | Live default |
| 8029 | `game.freedomEnabled` | Game rules / Stack It Up rules / Release stack pieces | Live default |
| 8030 | `game.freeSize4` | Game rules / Stack It Up rules / Release stack pieces / Eligible group sizes | Live default |
| 8031 | `game.freeSize3` | Game rules / Stack It Up rules / Release stack pieces / Eligible group sizes | Live default |
| 8032 | `game.freeSize2` | Game rules / Stack It Up rules / Release stack pieces / Eligible group sizes | Live default |
| 8033 | `game.freeSize1` | Game rules / Stack It Up rules / Release stack pieces / Eligible group sizes | Live default |
| 8034 | `game.fragmentsConnected` | Game rules / Stack It Up rules / Release stack pieces / Reconstruction | Live default |
| 8035 | `game.rebuildQueueShapes` | Game rules / Stack It Up rules / Release stack pieces / Reconstruction | Live default |
| 8036 | `game.rebuildOriginalShape` | Game rules / Stack It Up rules / Release stack pieces / Reconstruction | Live default |
| 8037 | `game.freedomEvent0` | Game rules / Stack It Up rules / Release stack pieces / When to free pieces | Live default |
| 8038 | `game.freedomEvent1` | Game rules / Stack It Up rules / Release stack pieces / When to free pieces | Live default |
| 8039 | `game.freedomEvent2` | Game rules / Stack It Up rules / Release stack pieces / When to free pieces | Live default |
| 8040 | `game.freedomMethod0` | Game rules / Stack It Up rules / Release stack pieces / Selection | Live default |
| 8041 | `game.freedomMethod1` | Game rules / Stack It Up rules / Release stack pieces / Selection | Live default |
| 8042 | `game.freedomMethod2` | Game rules / Stack It Up rules / Release stack pieces / Selection | Live default |
| 8043 | `game.freedomMethod3` | Game rules / Stack It Up rules / Release stack pieces / Selection | Live default |
| 8044 | `game.placementGlow` | Viewport & interface / Hints and analysis / Hover feedback | Live default |
| 8045 | `game.queueForecast` | Viewport & interface / Hints and analysis / Queue search | Live default |
| 8046 | `game.modelShape` | Cube appearances / inherited profile defaults | Live default |
| 8047 | `game.pieceAppearance` | Cube appearances / inherited profile defaults | Live default |
| 8048 | `game.animations` | Camera & input / Turn animations | Live default |
| 8049 | `game.activeSpheres` | Game rendering fallback | Live default |
| 8050 | `game.rebuildSolidIdentities` | Retired | Reserved SID. The profile composition editor owns this choice. |
| 8051 | `game.activeTransparency` | Cube appearances / inherited profile defaults | Live default |
| 8052 | `game.centerTransparency` | Game rendering fallback | Live default |
| 8053 | `game.stackTransparency` | Cube appearances / inherited profile defaults | Live default |
| 8054 | `game.controlGrid` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8055 | `game.stackGrid` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8056 | `game.xray` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8057 | `game.combinedGrid` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8058 | `game.rearGridOnly` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8059 | `game.activeOutlines` | Viewport & interface / Visibility and layers / Grids and outlines | Live default |
| 8060 | `game.customLayers` | Viewport & interface / Visibility and layers / Depth ordering | Live default |
| 8061 | `game.topOutNewGame` | Viewport & interface / Visibility and layers / Top out | Live default |
| 8062 | `game.stageFaceMap` | Viewport & interface / Face map Faces & middle slices | Live default |
| 8063 | `game.debugCurrent` | Game rules / Stack It Up rules / Debug mode | Live default |
| 8064 | `game.debugHeld` | Game rules / Stack It Up rules / Debug mode | Live default |
| 10001 | `explorer.familySelect` | Choose packing | Live default |
| 10002 | `explorer.navigationTarget` | Choose packing | Live default |
| 10003 | `explorer.countMinO` | Choose packing | Live default |
| 10004 | `explorer.countMaxO` | Choose packing | Live default |
| 10005 | `explorer.countMinT` | Choose packing | Live default |
| 10006 | `explorer.countMaxT` | Choose packing | Live default |
| 10007 | `explorer.countMinJ` | Choose packing | Live default |
| 10008 | `explorer.countMaxJ` | Choose packing | Live default |
| 10009 | `explorer.countMinL` | Choose packing | Live default |
| 10010 | `explorer.countMaxL` | Choose packing | Live default |
| 10011 | `explorer.countMinS` | Choose packing | Live default |
| 10012 | `explorer.countMaxS` | Choose packing | Live default |
| 10013 | `explorer.countMinZ` | Choose packing | Live default |
| 10014 | `explorer.countMaxZ` | Choose packing | Live default |
| 10015 | `explorer.countMinJL` | Choose packing | Live default |
| 10016 | `explorer.countMaxJL` | Choose packing | Live default |
| 10017 | `explorer.countMinSZ` | Choose packing | Live default |
| 10018 | `explorer.countMaxSZ` | Choose packing | Live default |
| 10019 | `explorer.countMinB` | Choose packing | Live default |
| 10020 | `explorer.countMaxB` | Choose packing | Live default |
| 10021 | `explorer.countMinF` | Choose packing | Live default |
| 10022 | `explorer.countMaxF` | Choose packing | Live default |
| 10023 | `explorer.countMinD` | Choose packing | Live default |
| 10024 | `explorer.countMaxD` | Choose packing | Live default |
| 10025 | `explorer.countMinExtraSingle` | Choose packing | Live default |
| 10026 | `explorer.countMaxExtraSingle` | Choose packing | Live default |
| 10027 | `explorer.countMinExtraDomino` | Choose packing | Live default |
| 10028 | `explorer.countMaxExtraDomino` | Choose packing | Live default |
| 10029 | `explorer.countMinExtraV` | Choose packing | Live default |
| 10030 | `explorer.countMaxExtraV` | Choose packing | Live default |
| 10031 | `explorer.countMinExtraBar` | Choose packing | Live default |
| 10032 | `explorer.countMaxExtraBar` | Choose packing | Live default |
| 10033 | `explorer.countMinExtraCore` | Choose packing | Live default |
| 10034 | `explorer.countMaxExtraCore` | Choose packing | Live default |
| 10035 | `explorer.countMinExtraCenters` | Choose packing | Live default |
| 10036 | `explorer.countMaxExtraCenters` | Choose packing | Live default |
| 10037 | `explorer.countMinExtraEdges` | Choose packing | Live default |
| 10038 | `explorer.countMaxExtraEdges` | Choose packing | Live default |
| 10039 | `explorer.countMinExtraCorners` | Choose packing | Live default |
| 10040 | `explorer.countMaxExtraCorners` | Choose packing | Live default |
| 10041 | `explorer.countMinFacebound` | Choose packing | Live default |
| 10042 | `explorer.countMaxFacebound` | Choose packing | Live default |
| 10043 | `explorer.countMinSurfaceNonface` | Choose packing | Live default |
| 10044 | `explorer.countMaxSurfaceNonface` | Choose packing | Live default |
| 10045 | `explorer.countMinCorePieces` | Choose packing | Live default |
| 10046 | `explorer.countMaxCorePieces` | Choose packing | Live default |
| 10047 | `explorer.datasetSelect` | Choose packing | Live default |
| 10048 | `explorer.familyBag` | Choose packing | Live default |
| 10049 | `explorer.spatialComposition` | Choose packing | Live default |
| 10050 | `explorer.planarSpanning` | Choose packing | Live default |
| 10051 | `explorer.corePieceType` | Choose packing | Live default |
| 10052 | `explorer.oneOfEach` | Choose packing | Live default |
| 10053 | `explorer.allSurfaceIdentities` | Choose packing | Live default |
| 10054 | `explorer.officialOnly` | Choose packing | Live default |
| 10055 | `explorer.surfaceOnly` | Choose packing | Live default |
| 10056 | `explorer.nonSurfaceOnly` | Choose packing | Live default |
| 10057 | `explorer.nonFaceboundSurface` | Choose packing | Live default |
| 10058 | `explorer.iTunnelOnly` | Choose packing | Live default |
| 10059 | `explorer.somaVOnly` | Choose packing | Live default |
| 10060 | `explorer.somaSetOnly` | Choose packing | Live default |
| 10061 | `explorer.dominoGapOnly` | Choose packing | Live default |
| 10062 | `explorer.extraEdges` | Choose packing | Live default |
| 10063 | `explorer.extraCorners` | Choose packing | Live default |
| 10064 | `explorer.extraCenters` | Choose packing | Live default |
| 10065 | `explorer.familyInspectFilters` | Choose packing | Live default |
| 10066 | `explorer.familyExploreMode` | Explorer settings / Explorer mode | Live default |
| 10067 | `explorer.practiceMode` | Explorer settings / Explorer mode | Live default |
| 10068 | `explorer.canonicalColors` | Family Explorer & Solver / Packing color assignment | Inverse of positionalColors |
| 10069 | `explorer.positionalColors` | Family Explorer & Solver / Packing color assignment | Live default |
| 10070 | `explorer.showSolved` | Family Explorer & Solver / Visible cubes | Live default |
| 10071 | `explorer.showScrambled` | Family Explorer & Solver / Visible cubes | Live default |
| 10072 | `explorer.targetTransparency` | Cube appearances / inherited profile defaults | Live default |
| 10073 | `explorer.modelShape` | Cube appearances / inherited profile defaults | Live default |
| 10074 | `explorer.pieceAppearance` | Cube appearances / inherited profile defaults | Live default |
| 10075 | `explorer.targetComposite` | Retired | Reserved SID. The profile composition editor owns this choice. |
| 10076 | `explorer.familyDemoSpeed` | Family Explorer & Solver / Family Explorer demo | Live default |
| 10077 | `explorer.familyDemoSpin` | Family Explorer & Solver / Family Explorer demo | Live default |
| 10078 | `explorer.countMinInventory2edges2corners` | Choose packing | Live default |
| 10079 | `explorer.countMaxInventory2edges2corners` | Choose packing | Live default |
| 10080 | `explorer.countMinInventory3edges1corner` | Choose packing | Live default |
| 10081 | `explorer.countMaxInventory3edges1corner` | Choose packing | Live default |
| 10082 | `explorer.countMinInventory1center1edge2corners` | Choose packing | Live default |
| 10083 | `explorer.countMaxInventory1center1edge2corners` | Choose packing | Live default |
| 10084 | `explorer.countMinInventory1center2edges1corner` | Choose packing | Live default |
| 10085 | `explorer.countMaxInventory1center2edges1corner` | Choose packing | Live default |
| 10086 | `explorer.countMinInventory1center3edges` | Choose packing | Live default |
| 10087 | `explorer.countMaxInventory1center3edges` | Choose packing | Live default |
| 10088 | `explorer.countMinInventory2centers1edge1corner` | Choose packing | Live default |
| 10089 | `explorer.countMaxInventory2centers1edge1corner` | Choose packing | Live default |
| 10090 | `explorer.countMinInventory2centers2edges` | Choose packing | Live default |
| 10091 | `explorer.countMaxInventory2centers2edges` | Choose packing | Live default |
| 10092 | `explorer.countMinInventory1core1center1edge1corner` | Choose packing | Live default |
| 10093 | `explorer.countMaxInventory1core1center1edge1corner` | Choose packing | Live default |
| 10094 | `explorer.countMinInventory1core1center2edges` | Choose packing | Live default |
| 10095 | `explorer.countMaxInventory1core1center2edges` | Choose packing | Live default |
| 10096 | `explorer.countMinInventory1core2centers1edge` | Choose packing | Live default |
| 10097 | `explorer.countMaxInventory1core2centers1edge` | Choose packing | Live default |
| 10098 | `explorer.countMinInventory1core3centers` | Choose packing | Live default |
| 10099 | `explorer.countMaxInventory1core3centers` | Choose packing | Live default |
| 10100 | `explorer.countMinInventory2edges2cornersBranchJL` | Choose packing | Live default |
| 10101 | `explorer.countMaxInventory2edges2cornersBranchJL` | Choose packing | Live default |
| 10102 | `explorer.countMinInventory3edges1cornerBranchB` | Choose packing | Live default |
| 10103 | `explorer.countMaxInventory3edges1cornerBranchB` | Choose packing | Live default |
| 10104 | `explorer.countMinInventory1center1edge2cornersBranchT` | Choose packing | Live default |
| 10105 | `explorer.countMaxInventory1center1edge2cornersBranchT` | Choose packing | Live default |
| 10106 | `explorer.countMinInventory1center2edges1cornerBranchDFJLOSZ` | Choose packing | Live default |
| 10107 | `explorer.countMaxInventory1center2edges1cornerBranchDFJLOSZ` | Choose packing | Live default |
| 10108 | `explorer.countMinInventory1center3edgesBranchT` | Choose packing | Live default |
| 10109 | `explorer.countMaxInventory1center3edgesBranchT` | Choose packing | Live default |
| 10110 | `explorer.countMinInventory2centers1edge1cornerBranchB` | Choose packing | Live default |
| 10111 | `explorer.countMaxInventory2centers1edge1cornerBranchB` | Choose packing | Live default |
| 10112 | `explorer.countMinInventory2centers2edgesBranchDFJL` | Choose packing | Live default |
| 10113 | `explorer.countMaxInventory2centers2edgesBranchDFJL` | Choose packing | Live default |
| 10114 | `explorer.countMinInventory1core1center1edge1cornerBranchDF` | Choose packing | Live default |
| 10115 | `explorer.countMaxInventory1core1center1edge1cornerBranchDF` | Choose packing | Live default |
| 10116 | `explorer.countMinInventory1core1center2edgesBranchBT` | Choose packing | Live default |
| 10117 | `explorer.countMaxInventory1core1center2edgesBranchBT` | Choose packing | Live default |
| 10118 | `explorer.countMinInventory1core2centers1edgeBranchDFOSZ` | Choose packing | Live default |
| 10119 | `explorer.countMaxInventory1core2centers1edgeBranchDFOSZ` | Choose packing | Live default |
| 10120 | `explorer.countMinInventory1core2centers1edgeBranchJL` | Choose packing | Live default |
| 10121 | `explorer.countMaxInventory1core2centers1edgeBranchJL` | Choose packing | Live default |
| 10122 | `explorer.countMinInventory1core3centersBranchT` | Choose packing | Live default |
| 10123 | `explorer.countMaxInventory1core3centersBranchT` | Choose packing | Live default |
| 10124 | `explorer.countMinInventory1core3centersBranchB` | Choose packing | Live default |
| 10125 | `explorer.countMaxInventory1core3centersBranchB` | Choose packing | Live default |
| 10126 | `explorer.symmetry` | Choose packing | Live default |
| 11001 | `freePlacement.gravity` | Game rules / Free Placement rules / Gravity | Live default |
| 11002 | `freePlacement.timing` | Game rules / Free Placement rules / Gravity | Live default |
| 11003 | `freePlacement.randomizer` | Game rules / Free Placement rules / Piece bag | Live default |
| 11004 | `freePlacement.pool` | Game rules / Free Placement rules / Piece bag | Live default |
| 11005 | `freePlacement.freeFullFace` | Game rules / Free Placement rules / Plane clears | Live default |
| 11006 | `freePlacement.freeFullSlice` | Game rules / Free Placement rules / Plane clears | Live default |
| 11007 | `freePlacement.freeRingFace` | Game rules / Free Placement rules / Plane clears | Live default |
| 11008 | `freePlacement.freeRingSlice` | Game rules / Free Placement rules / Plane clears | Live default |
| 11009 | `freePlacement.freeSliceGravity` | Game rules / Free Placement rules / Gravity | Live default |
| 11010 | `freePlacement.freePlaneGravity` | Game rules / Free Placement rules / Gravity | Live default |
| 11011 | `freePlacement.freeOneStep` | Game rules / Free Placement rules / Gravity | Live default |
| 12001 | `app.deviceQuality` | performanceDialog | Live default |
| 12002 | `app.gameInputSource` | Camera & input / Input | Live default |
| 12003 | `app.bluetoothShowAll` | Camera & input / Input | Live default |
| 12004 | `app.familyExportSize` | Family Explorer & Solver / Export 3D model | Live default |
| 12005 | `app.familyExportLayout` | Family Explorer & Solver / Export 3D model | Live default |
| 12006 | `app.familyExportGap` | Family Explorer & Solver / Export 3D model | Live default |
| 90001 | `game.sliceClearMode` | Native compatibility | Legacy: Legacy rule only; use game.clearFullSlice / game.clearRingSlice. |
| 90002 | `game.gravityMode` | Native compatibility | Legacy: Overridden by modern gravityEnabled / gravityOccurrence rules. |
| 90003 | `game.gravityOneStep` | Native compatibility | Legacy: Overridden by game.fallOneCell. |
| 90004 | `game.fragmentPerk` | Native compatibility | Legacy: Legacy release mode; modern freedom rules govern release. |
| 90005 | `game.bandagedFragments` | Native compatibility | Legacy: Legacy bandaging; modern fragmentsConnected governs groups. |
| 90006 | `game.randomCubies` | Native compatibility | Legacy: Legacy release mode; use modern freeSize / freedom rules. |
| 90007 | `game.rebuildMode` | Native compatibility | Legacy: Legacy reconstruction; use modern freedom / rebuild shape rules. |
| 90008 | `game.releaseTrigger` | Native compatibility | Legacy: Legacy release trigger; use modern freedomEvent rules. |
| 90009 | `game.releaseBandaged` | Native compatibility | Legacy: Legacy bandaging; modern fragmentsConnected governs groups. |
| 90010 | `game.earlyLock` | Native compatibility | Legacy: Disabled by modern configure_rules; no modern equivalent. |
| 90011 | `game.releaseSelection` | Native compatibility | Legacy: Legacy selection; modern freedomMethod overrides it during selection. |
| 90012 | `game.releaseScattered` | Native compatibility | Legacy: Disabled by modern configure_rules; use modern reconstruction rules. |
| 90013 | `explorer.familySolidIdentities` | Retired | Reserved SID. The profile composition editor owns this choice. |

## Controls, commands and readouts

The table follows the shipped markup in each document. New Game edits a draft. The seven generated appearance pages use the profile keys above. Each profile also has a palette preset, nine piece swatches, extra colors, categorized opacity controls and a profile reset. Reconstructed additionally offers Use Active appearance. Layer ordering, packing navigation, move and placement choices, and Bluetooth address history generate their command buttons from live state.

| Surface | Location | Classification | Control IDs or button labels |
| --- | --- | --- | --- |
| game | App / viewport | Readout | `profileNotice`, `startup-engine`, `startup-graphics`, `startup-saved`, `startup-explorer`, `packingLoadBar`, `packingLoadCount`, `packingWorkLabel`, `packingWorkBar`, `packingWorkCount`, `packingCacheStatus`, `startupError`, `calibrationSteps`, `cubeCalibrationStatus`, `fragmentBadge`, `pieceName`, `heldShape`, `holdStatus`, `score`, `forecastReplayStatus`, `emptyStack`, `gameOver`, `finalScore`, `hint`, `coreChoiceStatus`, `groupRequirements`, `message`, `engineStatus`, `freePieceName`, `freeHeldShape`, `freeHoldStatus`, `freeCount`, `freeScore`, `freeStatus`, `catalogError`, `graphicsStatus` |
| game | App / viewport | Action | `profileRetry`, `retryStartup`, `dismissStartup`, `qrOpen`, `screenSelect`, `gameTab`, `explorerTab`, `solverTab`, `freeTab`, `settingsOpen`, `bluetoothOpen`, `resetGraphics`, `calibrationConfirm`, `calibrationCancel`, `holdPiece`, `gameHudToggle`, `forecastStep`, `forecastRestore`, `forecastExit`, `openHowToPlay`, `setNextPiece`, `lockBands`, `resetView`, `bluetoothUfrReset`, `bluetoothGyroReset`, `stageUndo`, `overUndo`, `overNew`, `tab-face`, `tab-slice`, `tab-wide`, `undo`, `corePrevious`, `coreNext`, `corePlace`, `freeHoldPiece`, `freePlace`, `freeHudToggle`, `freeDragMode`, `freeResetView`, `freeNew`, `packingUfrReset`, `packingGyroReset`, `solverTurnTarget`, `retryCatalog`, `catalogPlayGame`, `catalogPlayFree`, `Close`, `Reset view`, `settingsClose`, `shareState`, `new`, `navgameRules`, `navcontrolSettings`, `navviewportSettings`, `navexplorerSettings`, `navinfoSettings`, `profileBackup`, `performanceSettings` |
| game | qrDialog | Action | `qrClose` |
| game | App / viewport | Session or command input | `calibrationRoll`, `nextPiece` |
| game | App / viewport | HUD shortcut | `turnWidth`, `orbitDragToggle`, `viewMode`, `toggleFacemaps`, `freeSplit`, `freeMapToggle`, `freeOrbitToggle` |
| game | App / viewport | Generated command list | `moves` |
| game | Move | Generated command list | `freeMoves` |
| game | Rotate | Generated command list | `freeTurns` |
| game | New Game / Stack It Up rules | Readout | `setup-rulesEditStatus`, `setup-settingsRulesSummary`, `setup-piecePoolNote`, `setup-legacyRuleNote`, `setup-gameplayValidation`, `setup-debugEditNote`, `setup-gravityDependency`, `setup-freedomDependency`, `setup-freedomMethodNote` |
| game | New Game / Stack It Up rules | New Game draft | `setup-poolPiece1`, `setup-poolPiece2`, `setup-poolPiece4`, `setup-poolPiece3`, `setup-poolPiece5`, `setup-poolPiece6`, `setup-poolPiece7`, `setup-poolPiece8`, `setup-poolPiece9`, `setup-poolPiece10`, `setup-poolPiece11`, `setup-scienceMode`, `setup-chooseNext`, `setup-debugCurrent`, `setup-debugHeld`, `setup-clearFullFace`, `setup-clearRingFace`, `setup-clearFullSlice`, `setup-clearRingSlice`, `setup-gravityEnabled`, `setup-planeGravity`, `setup-sliceGravity`, `setup-gravityDirection0`, `setup-gravityDirection1`, `setup-gravityDirection2`, `setup-gravityDirection3`, `setup-gravityOccurrence0`, `setup-gravityOccurrence1`, `setup-fallOneCell`, `setup-freedomEnabled`, `setup-freeSize4`, `setup-freeSize3`, `setup-freeSize2`, `setup-freeSize1`, `setup-fragmentsConnected`, `setup-rebuildQueueShapes`, `setup-rebuildOriginalShape`, `setup-freedomEvent0`, `setup-freedomEvent1`, `setup-freedomEvent2`, `setup-freedomMethod0`, `setup-freedomMethod1`, `setup-freedomMethod2`, `setup-freedomMethod3` |
| game | New Game / Stack It Up rules | Action | `setup-applyCurrent`, `setup-applyHeld`, `setupCancel`, `setupStart` |
| game | performanceDialog | Action | `performanceClose`, `fullQuality`, `recordSession`, `copySession`, `saveSession`, `openBenchmark` |
| game | performanceDialog | Preference | `deviceQuality` |
| game | performanceDialog | Readout | `qualityStatus`, `recordResult`, `benchmarkError` |
| game | performanceDialog | Session or command input | `sessionReport` |
| game | backupDialog | Action | `backupClose`, `backupCreate`, `backupCopy`, `backupDownload`, `backupOpen`, `backupPrevious`, `backupPreview`, `backupRestore` |
| game | backupDialog | Session or command input | `backupText`, `backupFile` |
| game | backupDialog | Readout | `backupStatus` |
| game | stateDialog | Session or command input | `stateText` |
| game | stateDialog | Readout | `stateStatus` |
| game | stateDialog | Action | `copyState`, `loadState`, `stateClose` |
| game | Game rules / Free Placement rules | Action | `resetFreeRules` |
| game | Game rules / Free Placement rules / Plane clears | Preference | `freeFullFace`, `freeRingFace`, `freeFullSlice`, `freeRingSlice` |
| game | Game rules / Free Placement rules / Gravity | Preference | `freeGravity`, `freeTiming`, `freeSliceGravity`, `freePlaneGravity`, `freeOneStep` |
| game | Game rules / Free Placement rules / Piece bag | Preference | `freeRandomizer`, `freePool1`, `freePool2`, `freePool3`, `freePool4`, `freePool5`, `freePool6`, `freePool7`, `freePool8`, `freePool9` |
| game | Game rules / Stack It Up rules | Readout | `rulesEditStatus`, `settingsRulesSummary`, `legacyRuleNote`, `gameplayValidation` |
| game | Game rules / Stack It Up rules / Queue pieces | Next-game pool preference | `poolPiece1`, `poolPiece2`, `poolPiece4`, `poolPiece3`, `poolPiece5`, `poolPiece6`, `poolPiece7`, `poolPiece8`, `poolPiece9`, `poolPiece10`, `poolPiece11` |
| game | Game rules / Stack It Up rules / Queue pieces | Readout | `piecePoolNote` |
| game | Game rules / Stack It Up rules / Debug mode | Game rule or queue selection | `scienceMode`, `chooseNext` |
| game | Game rules / Stack It Up rules / Debug mode | Debug piece selection | `debugCurrent`, `debugHeld` |
| game | Game rules / Stack It Up rules / Debug mode | Action | `applyCurrent`, `applyHeld` |
| game | Game rules / Stack It Up rules / Debug mode | Readout | `debugEditNote` |
| game | Game rules / Stack It Up rules / Clear types | Game rule or queue selection | `clearFullFace`, `clearRingFace`, `clearFullSlice`, `clearRingSlice` |
| game | Game rules / Stack It Up rules / Gravity | Game rule or queue selection | `gravityEnabled`, `planeGravity`, `sliceGravity` |
| game | Game rules / Stack It Up rules / Gravity | Readout | `gravityDependency` |
| game | Game rules / Stack It Up rules / Gravity / Direction | Game rule or queue selection | `gravityDirection0`, `gravityDirection1`, `gravityDirection2`, `gravityDirection3` |
| game | Game rules / Stack It Up rules / Gravity / Timing | Game rule or queue selection | `gravityOccurrence0`, `gravityOccurrence1` |
| game | Game rules / Stack It Up rules / Gravity / Fall distance | Game rule or queue selection | `fallOneCell` |
| game | Game rules / Stack It Up rules / Release stack pieces | Game rule or queue selection | `freedomEnabled` |
| game | Game rules / Stack It Up rules / Release stack pieces | Readout | `freedomDependency` |
| game | Game rules / Stack It Up rules / Release stack pieces / Eligible group sizes | Game rule or queue selection | `freeSize4`, `freeSize3`, `freeSize2`, `freeSize1` |
| game | Game rules / Stack It Up rules / Release stack pieces / Reconstruction | Game rule or queue selection | `fragmentsConnected`, `rebuildQueueShapes`, `rebuildOriginalShape` |
| game | Game rules / Stack It Up rules / Release stack pieces / When to free pieces | Game rule or queue selection | `freedomEvent0`, `freedomEvent1`, `freedomEvent2` |
| game | Game rules / Stack It Up rules / Release stack pieces / Selection | Game rule or queue selection | `freedomMethod0`, `freedomMethod1`, `freedomMethod2`, `freedomMethod3` |
| game | Game rules / Stack It Up rules / Release stack pieces / Selection | Readout | `freedomMethodNote` |
| game | Family Explorer & Solver / Family Explorer demo | Readout | `familyDemoSpeedValue`, `familyDemoSpinValue` |
| game | Family Explorer & Solver / Family Explorer demo | Preference | `familyDemoSpeed`, `familyDemoSpin` |
| game | Family Explorer & Solver / Family Explorer demo | Action | `resetFamilyDemo` |
| game | Family Explorer & Solver / Packing color assignment | Preference | `canonicalColors`, `positionalColors` |
| game | Family Explorer & Solver / Visible cubes | Preference | `showSolved`, `showScrambled` |
| game | Family Explorer & Solver / Export 3D model | Preference | `familyExportSize`, `familyExportLayout`, `familyExportGap` |
| game | Family Explorer & Solver / Export 3D model | Action | `familyExportModel`, `printCurrentCube` |
| game | Family Explorer & Solver / Export 3D model | Readout | `familyExportStatus` |
| game | Family Explorer & Solver | Action | `openPackingPicker` |
| game | Camera & input / Input | Preference | `gameInputSource`, `bluetoothShowAll`, `bluetoothWideWindow`, `bluetoothWideSensitivity`, `bluetoothSliceWindow`, `bluetoothGestureTolerance`, `bluetoothPackingNeutral`, `bluetoothGyroSmoothing`, `bluetoothGyroTightness`, `bluetoothGestureTightness`, `bluetoothGyroResponse`, `bluetoothGyroSpeed`, `bluetoothGyroAcceleration`, `bluetoothNeutralTolerance`, `bluetoothNeutralCutoff`, `bluetoothNeutralDelay`, `bluetoothNeutralSpeed`, `wideTurns`, `classicControls`, `showArrows`, `arrowGuides` |
| game | Camera & input / Input | Action | `bluetoothConnect`, `bluetoothDisconnect`, `bluetoothCalibrate`, `bluetoothMonitorOpen`, `bluetoothWideReset`, `bluetoothSliceReset` |
| game | Camera & input / Input | Readout | `bluetoothStatus`, `bluetoothWideWindowValue`, `bluetoothWideSensitivityValue`, `bluetoothSliceWindowValue`, `bluetoothGestureToleranceValue`, `bluetoothGyroTightnessValue`, `bluetoothGestureTightnessValue`, `bluetoothGyroResponseValue`, `bluetoothGyroSpeedValue`, `bluetoothGyroAccelerationValue`, `bluetoothNeutralToleranceValue`, `bluetoothNeutralCutoffValue`, `bluetoothNeutralDelayValue`, `bluetoothNeutralSpeedValue` |
| game | Camera & input / Input | Session or command input | `bluetoothMac` |
| game | Camera & input / Turn animations | Preference | `animations`, `turnAnimationSpeed` |
| game | Camera & input / Turn animations | Readout | `turnAnimationSpeedValue` |
| game | Camera & input / Turn animations | Action | `turnAnimationReset` |
| game | Camera & input / Camera | Preference | `perspectiveCamera`, `freeOrbit` |
| game | Camera & input / Camera / Orbit controls | Preference | `orbitMode` |
| game | Camera & input / Camera / Orbit controls | Readout | `orbitModeHelp` |
| game | Camera & input / Camera / Orbit controls / Mouse buttons | Preference | `mouseLeft`, `mouseRight`, `mouseBothEnabled`, `mouseBoth` |
| game | Camera & input / Camera / Orbit controls / Drag response | Readout | `orbitSensitivityValue`, `orbitSmoothingValue`, `orbitDeadZoneValue` |
| game | Camera & input / Camera / Orbit controls / Drag response | Preference | `orbitSensitivity`, `orbitSmoothing`, `orbitDeadZone`, `orbitAxisLock`, `orbitDragGuide` |
| game | Camera & input / Camera / Orbit controls / Axis zones | Preference | `orbitDiagonalRoll`, `orbitCubeUD`, `orbitCubeLR`, `orbitCubeFB` |
| game | Camera & input / Camera / Orbit controls / Release alignment | Preference | `orbitSnap`, `orbitHorizontal`, `orbitVertical`, `orbitRoll`, `orbitSettleTime`, `orbitSettleDelay` |
| game | Camera & input / Camera / Orbit controls / Release alignment | Readout | `orbitSnapHelp`, `orbitHorizontalValue`, `orbitVerticalValue`, `orbitRollValue`, `orbitSettleTimeValue`, `orbitSettleDelayValue` |
| game | Camera & input / Camera / Orbit controls / Diagnostics | Preference | `orbitDebug`, `orbitDebugOverlay` |
| game | Camera & input / Camera / Orbit controls / Diagnostics | Readout | `orbitDiagnostics` |
| game | Camera & input / Camera / Orbit controls | Action | `resetOrbitSettings` |
| game | Viewport & interface / Hints and analysis / Hover feedback | Preference | `hoverRings`, `ringLabels`, `hoverIdentities`, `hoverOutline`, `placementGlow` |
| game | Viewport & interface / Hints and analysis / Queue search | Preference | `queueForecast` |
| game | Viewport & interface / Hints and analysis / Queue search | Readout | `forecastStatus` |
| game | Viewport & interface / Hints and analysis / Queue search | Action | `forecastReplay` |
| game | Viewport & interface / Hints and analysis / Queue search / Found move sequence | Readout | `forecastSequence` |
| game | Viewport & interface / Interface theme | Preference | `uiTheme` |
| game | Viewport & interface / Visibility and layers / Grids and outlines | Preference | `combined`, `controlGrid`, `stackGrid`, `xray`, `combinedGrid`, `rearGridOnly`, `activeOutlines`, `overlapThickness` |
| game | Viewport & interface / Visibility and layers / Grids and outlines | Readout | `overlapThicknessValue` |
| game | Viewport & interface / Visibility and layers / Depth ordering | Preference | `customLayers` |
| game | Viewport & interface / Visibility and layers / Depth ordering | Generated command list | `renderLayers` |
| game | Viewport & interface / Visibility and layers / Depth ordering | Action | `resetLayers` |
| game | Viewport & interface / Visibility and layers / Depth ordering | Readout | `layerOrderStatus` |
| game | Viewport & interface / Visibility and layers / Top out | Preference | `topOutNewGame` |
| game | Viewport & interface / Face map Faces & middle slices | Preference | `stageFaceMap`, `faceMapSize` |
| game | Viewport & interface / Face map Faces & middle slices | Readout | `faceMapSizeValue` |
| game | Session & tools | Readout | `pieces`, `clears`, `capacityLabel`, `capacity`, `inventory` |
| explorer | Explorer / viewport | Readout | `packingSaveWarning`, `familyExploreTitle`, `practiceLeftTitle`, `practiceRightTitle`, `practiceProgress`, `emptyView` |
| explorer | Explorer / viewport | Action | `packingSaveRetry`, `previous`, `random`, `next`, `familyLockShapes`, `familyLockColors`, `familyFacemaps`, `familyExplode`, `familyDemo`, `practiceViewStart`, `practiceViewTarget`, `practiceDemonstrate`, `practiceScramble`, `viewSolved`, `viewScrambled`, `playSolution` |
| explorer | Choose packing | Action | `resetPackingFilters`, `closePackingPicker`, `exploreFamily`, `back100`, `back10`, `forward10`, `forward100`, `Go`, `clearFilterFamily`, `Load pair`, `practiceRandom`, `practiceSwap`, `resetPieceFilters` |
| explorer | Choose packing | Readout | `status`, `colorStatus`, `familySummary`, `jumpStatus`, `filterFamilyStatus`, `practiceStatus`, `rangeFilterSummary`, `rangeStateO`, `rangeStateT`, `rangeStateJ`, `rangeStateL`, `rangeStateS`, `rangeStateZ`, `rangeStateJL`, `rangeStateSZ`, `rangeStateB`, `rangeStateF`, `rangeStateD`, `rangeStateExtraSingle`, `rangeStateExtraDomino`, `rangeStateExtraV`, `rangeStateExtraBar`, `rangeStateExtraCore`, `rangeStateExtraCenters`, `rangeStateExtraEdges`, `rangeStateExtraCorners`, `rangeStateFacebound`, `rangeStateSurfaceNonface`, `rangeStateCorePieces`, `rangeStateInventory2edges2corners`, `rangeStateInventory3edges1corner`, `rangeStateInventory1center1edge2corners`, `rangeStateInventory1center2edges1corner`, `rangeStateInventory1center3edges`, `rangeStateInventory2centers1edge1corner`, `rangeStateInventory2centers2edges`, `rangeStateInventory1core1center1edge1corner`, `rangeStateInventory1core1center2edges`, `rangeStateInventory1core2centers1edge`, `rangeStateInventory1core3centers`, `rangeStateInventory2edges2cornersBranchJL`, `rangeStateInventory3edges1cornerBranchB`, `rangeStateInventory1center1edge2cornersBranchT`, `rangeStateInventory1center2edges1cornerBranchDFJLOSZ`, `rangeStateInventory1center3edgesBranchT`, `rangeStateInventory2centers1edge1cornerBranchB`, `rangeStateInventory2centers2edgesBranchDFJL`, `rangeStateInventory1core1center1edge1cornerBranchDF`, `rangeStateInventory1core1center2edgesBranchBT`, `rangeStateInventory1core2centers1edgeBranchDFOSZ`, `rangeStateInventory1core2centers1edgeBranchJL`, `rangeStateInventory1core3centersBranchT`, `rangeStateInventory1core3centersBranchB` |
| explorer | Choose packing | Packing filter or selection | `familySelect`, `symmetry`, `navigationTarget`, `datasetSelect`, `familyBag`, `spatialComposition`, `planarSpanning`, `corePieceType`, `oneOfEach`, `allSurfaceIdentities`, `officialOnly`, `surfaceOnly`, `nonSurfaceOnly`, `nonFaceboundSurface`, `iTunnelOnly`, `somaVOnly`, `somaSetOnly`, `dominoGapOnly`, `extraEdges`, `extraCorners`, `extraCenters` |
| explorer | Choose packing | Session or command input | `sourceLine`, `practiceA`, `practiceB`, `filterPreset` |
| explorer | Choose packing | Packing filter | `countMinO`, `countMaxO`, `countMinT`, `countMaxT`, `countMinJ`, `countMaxJ`, `countMinL`, `countMaxL`, `countMinS`, `countMaxS`, `countMinZ`, `countMaxZ`, `countMinJL`, `countMaxJL`, `countMinSZ`, `countMaxSZ`, `countMinB`, `countMaxB`, `countMinF`, `countMaxF`, `countMinD`, `countMaxD`, `countMinExtraSingle`, `countMaxExtraSingle`, `countMinExtraDomino`, `countMaxExtraDomino`, `countMinExtraV`, `countMaxExtraV`, `countMinExtraBar`, `countMaxExtraBar`, `countMinExtraCore`, `countMaxExtraCore`, `countMinExtraCenters`, `countMaxExtraCenters`, `countMinExtraEdges`, `countMaxExtraEdges`, `countMinExtraCorners`, `countMaxExtraCorners`, `countMinFacebound`, `countMaxFacebound`, `countMinSurfaceNonface`, `countMaxSurfaceNonface`, `countMinCorePieces`, `countMaxCorePieces`, `countMinInventory2edges2corners`, `countMaxInventory2edges2corners`, `countMinInventory3edges1corner`, `countMaxInventory3edges1corner`, `countMinInventory1center1edge2corners`, `countMaxInventory1center1edge2corners`, `countMinInventory1center2edges1corner`, `countMaxInventory1center2edges1corner`, `countMinInventory1center3edges`, `countMaxInventory1center3edges`, `countMinInventory2centers1edge1corner`, `countMaxInventory2centers1edge1corner`, `countMinInventory2centers2edges`, `countMaxInventory2centers2edges`, `countMinInventory1core1center1edge1corner`, `countMaxInventory1core1center1edge1corner`, `countMinInventory1core1center2edges`, `countMaxInventory1core1center2edges`, `countMinInventory1core2centers1edge`, `countMaxInventory1core2centers1edge`, `countMinInventory1core3centers`, `countMaxInventory1core3centers`, `countMinInventory2edges2cornersBranchJL`, `countMaxInventory2edges2cornersBranchJL`, `countMinInventory3edges1cornerBranchB`, `countMaxInventory3edges1cornerBranchB`, `countMinInventory1center1edge2cornersBranchT`, `countMaxInventory1center1edge2cornersBranchT`, `countMinInventory1center2edges1cornerBranchDFJLOSZ`, `countMaxInventory1center2edges1cornerBranchDFJLOSZ`, `countMinInventory1center3edgesBranchT`, `countMaxInventory1center3edgesBranchT`, `countMinInventory2centers1edge1cornerBranchB`, `countMaxInventory2centers1edge1cornerBranchB`, `countMinInventory2centers2edgesBranchDFJL`, `countMaxInventory2centers2edgesBranchDFJL`, `countMinInventory1core1center1edge1cornerBranchDF`, `countMaxInventory1core1center1edge1cornerBranchDF`, `countMinInventory1core1center2edgesBranchBT`, `countMaxInventory1core1center2edgesBranchBT`, `countMinInventory1core2centers1edgeBranchDFOSZ`, `countMaxInventory1core2centers1edgeBranchDFOSZ`, `countMinInventory1core2centers1edgeBranchJL`, `countMaxInventory1core2centers1edgeBranchJL`, `countMinInventory1core3centersBranchT`, `countMaxInventory1core3centersBranchT`, `countMinInventory1core3centersBranchB`, `countMaxInventory1core3centersBranchB` |
| explorer | Choose packing | Explorer preference | `familyInspectFilters` |
| explorer | Choose a family | Readout | `familyExploreProgress`, `familyExploreLetters`, `familyExploreMatches`, `familyLedgerStatus`, `familyPackingLedger` |
| explorer | Explorer settings | Action | `closeSettings` |
| explorer | Explorer settings / Export 3D model | Preference | `familyExportSize`, `familyExportLayout`, `familyExportGap` |
| explorer | Explorer settings / Export 3D model | Action | `familyExportModel`, `printCurrentCube` |
| explorer | Explorer settings / Export 3D model | Readout | `familyExportStatus` |
| explorer | Explorer settings / Explorer mode | View selection | `familyExploreMode`, `practiceMode` |
| explorer | Explorer settings / Appearance & views / Packing color assignment | Preference | `canonicalColors`, `positionalColors` |
| explorer | Explorer settings / Appearance & views / Input | Preference | `classicControls`, `showArrows`, `arrowGuides`, `wideTurns` |
| explorer | Explorer settings / Appearance & views / Hover feedback | Preference | `hoverRings`, `ringLabels`, `hoverIdentities`, `hoverOutline` |
| explorer | Explorer settings / Appearance & views | Preference | `freeOrbit` |
| explorer | Explorer settings / Appearance & views / Orbit controls | Preference | `orbitMode` |
| explorer | Explorer settings / Appearance & views / Orbit controls | Readout | `orbitModeHelp` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Mouse buttons | Preference | `mouseLeft`, `mouseRight`, `mouseBothEnabled`, `mouseBoth` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Drag response | Readout | `orbitSensitivityValue`, `orbitSmoothingValue`, `orbitDeadZoneValue` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Drag response | Preference | `orbitSensitivity`, `orbitSmoothing`, `orbitDeadZone`, `orbitAxisLock`, `orbitDragGuide` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Axis zones | Preference | `orbitDiagonalRoll`, `orbitCubeUD`, `orbitCubeLR`, `orbitCubeFB` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Release alignment | Preference | `orbitSnap`, `orbitHorizontal`, `orbitVertical`, `orbitRoll`, `orbitSettleTime`, `orbitSettleDelay` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Release alignment | Readout | `orbitSnapHelp`, `orbitHorizontalValue`, `orbitVerticalValue`, `orbitRollValue`, `orbitSettleTimeValue`, `orbitSettleDelayValue` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Diagnostics | Preference | `orbitDebug`, `orbitDebugOverlay` |
| explorer | Explorer settings / Appearance & views / Orbit controls / Diagnostics | Readout | `orbitDiagnostics` |
| explorer | Explorer settings / Appearance & views / Orbit controls | Action | `resetOrbitSettings` |
| explorer | Explorer settings / Appearance & views / Visible cubes | Preference | `showSolved`, `showScrambled` |
| explorer | Explorer settings / Appearance & views / Family Explorer demo | Readout | `familyDemoSpeedValue`, `familyDemoSpinValue` |
| explorer | Explorer settings / Appearance & views / Family Explorer demo | Preference | `familyDemoSpeed`, `familyDemoSpin` |
| explorer | Explorer settings / Appearance & views / Family Explorer demo | Action | `resetFamilyDemo` |
| explorer | Explorer settings / Appearance & views / Camera & style | Preference | `explorerCamera` |
| explorer | Explorer settings / Appearance & views / Interface theme | Preference | `uiTheme` |
| explorer | Scramble & solution | Readout | `scrambleText`, `solutionText` |
| explorer | Packing - · details | Readout | `packingIndex`, `packingFamily`, `pieceIdentities` |
| explorer | Packing - · details / Packing code | Readout | `packingCode` |
| explorer | Packing - · details / Packing code | Action | `copyCode` |
| explorer | Packing - · details / Facelet data | Readout | `solvedFacelets` |
