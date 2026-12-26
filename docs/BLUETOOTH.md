# Smartcube controls

The [installed previews](../STANDALONE.md#files-and-sharing) start in **Manual** mode. Windows and Android have used native Bluetooth Low Energy since 0.1.7. A player [connected a physical cube on Android](../tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility). Version 0.1.11 can select all six bundled adapters automatically. [Recorded replay](SMARTCUBE_PROTOCOLS.md) covers five adapters. The sixth uses synthetic tests. Model and firmware support still need physical checks. Browser development builds use Web Bluetooth over HTTPS or [localhost](http://127.0.0.1:4173/). A saved game never reconnects a device automatically.

### Native preview

- Select **Connect** to start scanning. Allow Nearby devices on Android 12 or later. Android 7–11 requests location permission for BLE scanning. A denial leaves Manual available. Wake the cube, then select its advertised name. Try **Show all Bluetooth devices** for an unnamed cube. This setting expands the list of visible devices. A listed device still needs a compatible protocol.
- Android gets the address from the selected Bluetooth device when its protocol needs one. The MAC field stays hidden for successful connections and protocols that work without an address. Only manually supplied addresses from successful connections enter the local history. Keep addresses out of bug reports.
- Most cubes report their state automatically. If the status asks for a connection check, turn any face a quarter turn and undo it within 20 seconds. Wait for the connected message before closing Settings. These two turns verify the signal and leave the puzzle untouched. Calibration starts separately.
- Choose **Cancel** in the scanner or **Disconnect** during setup to stop. After backgrounding, reconnect and recalibrate. If a device is unsupported, use Manual.
- A physical test still needs to establish model and firmware compatibility on each OS. The Apple transport remains pending. Apple peer UUIDs cannot fill the MAC field.

## Connect and calibrate

1. Open **Stack It Up Game**, **Explorer** or **Solver**. Select the Bluetooth icon in the top bar. It switches the input selector to Bluetooth and opens **Camera & input → Input** in the shared settings dialog.
2. Wake the cube, disconnect it from other applications and select **Connect**. Choose the device in the picker. Check the status below the connection controls. Close Settings to begin calibration on the board.
3. Keep the same grip. Turn the upper face clockwise and undo it (**U U′**). Repeat for the front (**F F′**) and right (**R R′**). These reports establish the face mapping. They leave the on-screen puzzle untouched.
4. **Turn-only cubes are ready after the last undo.** Drag with a mouse or touch to move the camera. You can still make slices using opposite-face pairs in Stack It Up.
5. **With motion tracking**, hold U up, F forward and R right. The display starts front-facing. Drag the displayed cube to match your natural viewing angle. Shift-drag or use Roll for tilt. Wait for a fresh gyro sample and select **Confirm alignment**. The confirmation requires a drag. Cancel returns to manual input.

The connection transfers turns and any available motion. It does not import the physical stickers. Keep using the app for choices, Hold, Undo and other game actions.

| Action | What it changes |
| --- | --- |
| **Calibrate Cube** | Restarts the face sequence and any available neutral-angle step. Close the panel to continue. |
| **UFR Reset** | Repeats the three face/undo pairs, clears the accumulated face correction and retains the saved neutral angle when available. |
| **Gyro Reset** (motion only) | Repeats only the grip adjustment with the calibrated U/F/R orientation. Keeps the face mapping and committed correction. |
| **Disconnect** or **Manual** | Stops device input and discards pending turns. A committed animation can finish. |

## Which board receives input?

| Screen | Face reports | Gyroscope |
| --- | --- | --- |
| Stack It Up Game | Regular face commands plus eligible slice pairs and wide gestures | Active and stack views share the calibrated pose, including roll |
| Family Explorer | Regular face turns through the family cube's normal turn and history path | Calibrated grip with optional packing autocompensation |
| A to B Solver | **Turns** selects Start by default or Target. Only the selected endpoint receives face turns. | Both Solver cubes follow the same grip |
| Free Placement Game | Manipulate the piece with drag or axis controls. There is no physical turn destination here. | The smartcube controller does not drive this screen. |

Explorer and Solver keep opposite reports separate and expand doubles into quarter turns. They use the accumulated face correction from accepted game gestures. The packing camera converts the game frame with a half turn about Y. The Solver's turn destination is independent of **Change cube** in the packing picker.

Settings, calibration, hidden or unavailable boards and screen changes can suspend play input. Changing the target discards stale turns. Commands serialize through the current board. Rejected moves and queue overflow clear pending input. The queue limit is 64 waiting commands.

## Tune recognition in Stack It Up

These are the current [authored defaults](../web/ui/startup-defaults.js) for fresh controls. Saved preferences override them. The slice window works with either input type. Wide turns, motion smoothing and the gyro monitor are available only with motion tracking. The timing sliders have separate resets. A zero pairing window disables its recognizer.

| Setting | Fresh value | Effect |
| --- | --- | --- |
| Slice pairing window | 125 ms (0–150) | Allows consecutive opposite-face quarter turns in opposite notation directions to form M, E or S or an inverse |
| Wide turn pairing window | 250 ms (0–500) | Looks for a sudden rise in core rotation speed before or after a live face report |
| Wide turn motion sensitivity | 3 (1–5) | Higher values accept smaller increases in velocity |
| Slice return angle tolerance | 25° | Guides the camera return after a slice. A timed pair can register at any gyro angle. |
| Regular gyro tightness / slice and wide turn return tightness | 4× / 4× | Separately tune normal tracking and the return after a gesture when smoothing is enabled |
| Gyro easing time | 180 ms | Shapes the visual approach to the measured pose |
| Gyro autocompensation in Explorer and Solver | On | Allows a resting grip on a packing screen to refine the shared drift correction |

**Slice pairing.** Two eligible reports take priority over a wide turn. The controller compares cube timestamps when both are finite and falls back to positive local or receipt intervals when available. A local timer bounds the actual wait. Doubles, unrelated axes and same-face reports do not form slices. Gyro samples can help estimate the starting grip, but a missing angle does not veto an eligible pair.

**Wide turns.** The face supplies the opposite wide layer and direction. A burst can come from device velocity or changes in angular speed estimated from raw gyro samples. Orientation alone cannot trigger a turn. Each sensitivity step changes the threshold by one velocity level or 100 degrees per second. A recovered face report with a null local timestamp cannot pair with a current burst. A burst is consumed once.

**Latency and correction.** A single face can wait up to the larger enabled window. Another unrelated turn can flush it sooner. Shorten the windows if normal turns lag or merge unexpectedly. A coincident regrip and face report can look like a wide gesture. Accepted slice and wide commands move centers relative to the fixed stack and update the correction used by later turns and gyro poses. A rejected command leaves that correction unchanged.

**Animation speed** changes playback separately from recognition. Stack It Up accelerates animation under backlog while preserving command order. The turn speed slider spans 0.25×–4×. See [effective defaults](SETTINGS_DEFAULTS.md) for the current range normalization.

## Inspect gyro movement

Select **Open gyro & gesture monitor**. The settings panel closes so the board can receive turns. Drag the sphere or focus it and use the arrow keys to change the inspection angle. Isolate a layer with its checkbox to enlarge it. The diagram uses +X toward L, +Y toward U and +Z toward B. Opposite axes point to R, D and F.

| Layer | What it shows |
| --- | --- |
| Raw gyro | Device quaternion converted to game axes before face calibration and grip alignment |
| Calibrated | Physical pose in the calibrated frame, including face correction |
| Neutral zone | Angular radius around the nearest of 24 neutral orientations. The controller checks the full pose including roll, speed and steady-hold time. |
| Gamefield | Current displayed orientation including applied correction and smoothing |
| Wide / slice zone | Expected endpoint for a pending or recent gesture. At rest, choose a preview turn to inspect reference geometry. |

**Live readings and thresholds** exposes sensor values, motion changes, angular error, hold time, pairing windows and presentation lag. **Neutral hold** tracks the delay before drift correction. **Wide burst** compares the speed rise to the sensitivity threshold. Disconnecting closes the monitor. The 24 resting orientations used for drift correction are separate from the explicit U/F/R grip requested by Gyro Reset.

## Connection problems

- **No browser device picker.** Check site permissions, the operating system's Bluetooth switch and browser support. Open the app directly on localhost or HTTPS. Compare Chrome or Edge with your usual browser. Keep the reported connection stage when describing a failure.
- **Picker opens but the cube is missing.** Wake it, disconnect other apps, enable **Show all Bluetooth devices** and try Connect again. Choose your cube from the broader list.
- **Unsupported or ambiguous device.** A device can appear in the list without supplying usable cube reports. Choose a different device or switch to Manual. Your position stays in place.
- **The phone connects but the cube does not verify.** For an address-dependent cube the app shows **Cube MAC address** below **Show all Bluetooth devices** if the address is unavailable or the cube sends no valid state within eight seconds of verification starting. Enter all 12 hexadecimal digits, select **Connect** again and choose the same cube. The app inserts the colons. Clear the field to retry detection. The input offers a local history with individual delete buttons. A timeout alone does not prove the address was wrong.

## Implementation and evidence

[Bluetooth controller](../web/input/bluetooth-cube.js), [calibration](../web/input/cube-calibration.js), [pairing](../web/input/slice-pairing.js), [wide-turn math](../web/input/wide-turns.js), [neutral correction](../web/input/gyro-neutral.js) and [smoothing](../web/input/gyro-smoothing.js) own the signal path. [Controls](../web/ui/bluetooth-controls.js), [monitor](../web/ui/bluetooth-monitor.js) and [spheres](../web/ui/bluetooth-spheres.js) own the interface. [package.json](../package.json) pins smartcube-web-bluetooth. The build bundles its TypeScript entry and copies dependency licenses into the release.

After a build, run `node tests/app/devices.mjs`, `npm run test:input`, `node tests/topbar.mjs` and `npm run test:browser`. The automated devices use simulated reports. Physical validation remains open for additional cubes, reconnect, firmware-specific timing, all six face pairs, M/E/S and wide turns in both directions, grip drift, both resets and exclusive Solver routing. Record the cube model, firmware, browser and effective settings with results.
