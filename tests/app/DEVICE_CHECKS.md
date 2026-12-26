# Standalone smoke test

Run this against packaged assets. A development server can hide broken URL handling and missing files. Record Windows, macOS and Android results independently using the [device record](#device-record). Add iOS results when device testing starts. Leave a row pending until it has been observed on that device.

## Android save recovery in 0.1.12

**21 December 2026.** The player reported a warning and lost positions and settings after closing the Android app, including on a fresh install. The 0.1.11 arm64 host returned an error on every profile lock attempt. The replacement uses Android's nonblocking `flock`. The APK check rejects builds without this function.

The Windows native test opens another process, saves all four mode records and the launch screen, and lets the process exit while holding the lock. The parent reopens the same files and writes again. The frontend test uses a simulated host to restore both games, camera preferences and screen selection. The Bluetooth test simulates a connected radio with no usable state, advances the verification timeout and completes a manual retry using recorded data.

**Phone verification pending.** Use the [update instructions](../../STANDALONE.md#update-the-phone-preview). Keep an external JSON backup before testing.

1. Open the game and confirm the cube logo shows 0.1.12. Check for a save warning. Change an orbit setting and use Hold in both games. Note each held piece and queue.
2. Turn a Family Explorer cube. Choose two Solver endpoints, turn each and leave Target selected. Record the lines and poses.
3. Close the app completely and reopen it offline. Check the last screen, Solver endpoints, Explorer position, both Holds and the orbit setting. Make another move and repeat. Record a normal close and a forced stop separately.
4. If testing Device Checks, **Save storage** must pass. On the next launch it should report reading the previous test save. This uses a separate directory. Recheck player progress after returning to the game.
5. For a cube requiring an address, check that successful automatic verification keeps the MAC field hidden. If prompted, enter the address, reconnect and confirm calibration starts. Keep the address private.

## Mobile feedback and smartcube compatibility

**18 December 2026 · user report.** The user connected their own smartcube to the mobile app and reported that the layout works well. The exact build, phone, cube model and firmware were unspecified. This confirms one connection. Keep the detailed layout checks and individual input checks open until exercised.

Use this matrix for [M8](../../docs/STANDALONE_APP_PLAN.md#m8-broader-bluetooth-smartcube-support). Add one row per platform, build and protocol tested. Distinguish recorded replay from physical input. Record unsupported features separately from untested ones.

| Environment | Discovery and connection | Face turns and board routing | Motion and gestures | Disconnect and reconnect |
| --- | --- | --- | --- | --- |
| Android phone, original smartcube | Connected, user report | Pending | Pending | Pending |
| Windows x64, original protocol | Pending | Pending | Pending | Pending |
| Additional turn-only protocol | Pending | Pending | Gyro unavailable by design | Pending |
| Additional motion-capable protocol | Pending | Pending | Pending | Pending |

**20 December 2026, automated M8 checks.** The local packaged frontend replayed the [protocol inventory](../../docs/SMARTCUBE_PROTOCOLS.md) through simulated native calls. The 14 recordings with turns matched 385 moves and 2,515 motion reports, including the original 8 and 271. The controls test passed with a recorded turn-only stream through the picker, address retry, U/F/R, a packing turn, disconnect and reconnect. An old channel could no longer operate the board. These results leave the hardware rows above open.

**21 December 2026, 0.1.11.** The table includes all 17 recordings. Of the 489 turns, 391 have a reference sequence. The remaining 98 have a reference count and a check for valid face notation. The table counts only motion with recorded reference values. One additional startup recording produced 208 motion reports without reference values. The sixth adapter passed synthetic tests of both directions on all six faces, with and without a motion stream, and disconnect during verification. It still needs a real recording.

| Adapter | Recorded sessions | Moves | Matched motion reports |
| --- | ---: | ---: | ---: |
| GAN Gen2 and Gen4 | 5 | 128 | 802 |
| Giiker | 1 | 30 | 0 |
| GoCube UART | 2 | 70 | 210 |
| MoYu32 | 7 | 201 | 2,649 |
| QiYi | 2 | 60 | 214 |
| MoYu MHC | 0 | Pending | Pending |

**Packaged controls, 0.1.11.** The test harness switched from a turn-only recording to the synthetic stream with motion and back to a stream without motion. It verified the prompts, U/F/R steps, optional grip adjustment, visibility of the motion controls and exactly one packing turn after setup. The separate browser checks could not reach the app. Chrome, Brave and Edge stopped at GPU startup with exit code `-1073741790`.

**Hardware procedure.** For each OS, record the build, protocol, firmware and permission result. Repeat with the original phone cube and a second protocol. Exercise every supported face clockwise and counterclockwise, doubles, slices and supported wide turns. Compare the game, Explorer and each Solver destination. Switch screens and targets during a pending turn. Check Hold and retained positions, manual Free Placement, backgrounding, loss and reconnect. Verify one command per intended turn and no setup turns on any board.

If prompted to check the connection, turn a face and undo it before closing Settings. Confirm that the pair leaves the board untouched. Repeat while disconnecting after the first turn. Check that a turn-only cube can finish calibration and play without a motion sample. For an unknown device, verify a clear message, no puzzle changes and immediate access to Manual. Record the app build and protocol when known. Leave Bluetooth addresses and personal device names out of reports.

## Explorer and setting IDs in 0.1.10

**18 December 2026 · local browser.** At 390 × 844, setting the center's whole-piece opacity to zero left all six colored outer pieces visible. The reverse left the center visible. Turning on center outlines left the outer outline switch off. The two outer visibility switches hid the grids and numbered tabs and retained their values on reload. At 320 pixels wide, the piece groups use two columns. Hover, click and keyboard activation showed IDs. Opening an ID left its checkbox unchanged. On the packaged frontend, the long branch name for SID 10125 wrapped inside the picker tooltip at 320 pixels. New Game search found the Hold pocket selector (8064) with Debug mode enabled and the same O queue setting (8002) as the main settings menu.

**Phone checks pending**

1. On the previous preview set one outer visibility switch off and leave the other on. Back up the profile and install the [game APK](../../STANDALONE.md#update-the-phone-preview) over the existing app. Confirm both choices under **Cube Appearances → Family Explorer outer cubes**.
2. Enable **Explode**. Before editing an outer style, adjust center transparency and outlines. Check that the outer cubes stay unchanged. Change the outer style, reset the center and reopen the app. Check both profiles.
3. Tap **(?)** beside a checkbox. Confirm the switch stays put and Back closes the tooltip first. Search for `1007 explode` for the two outer switches and `1003 explode` for spacing. Check a long composition filter name and a New Game option in both orientations.

## Layout and input in 0.1.9

**18 December 2026 · local browser.** The in-app browser rendered the [0.1.9 frontend](../../STANDALONE.md#layout-and-input-in-019) with WebGL. These measurements use CSS pixels in the combined view with full controls and no face maps. Each game had a separate board, HUD and toolbar at all eight sizes. Neither control area needed horizontal scrolling. Sizes can vary with status messages and preferences.

| Window | Stack It Up board | Free Placement board |
| --- | --- | --- |
| 320 × 640 | 310 × 273 | 310 × 271 |
| 360 × 740 | 350 × 373 | 350 × 371 |
| 390 × 844 | 380 × 484 | 380 × 475 |
| 430 × 900 | 419 × 560 | 419 × 518 |
| 640 × 320 | 341 × 236 | 341 × 264 |
| 844 × 390 | 495 × 304 | 495 × 332 |
| 768 × 1024 | 751 × 679 | 751 × 630 |
| 1280 × 720 | 912 × 560 | 912 × 642 |

The test profile retained a right screw in Hold across resizing, switching screens and reloading Free Placement. The Stack It Up face map scrolled vertically at 320 × 640. In Explorer, the six selectors and actions fit beside one another at 640 × 320. Set 6 stayed selected on returning to portrait, and Escape closed the dialog. Solver showed two equal 625 × 349 canvases at 1280 × 720 and retained Target on return to portrait.

**Automated coverage.** [Layout tests](layout.mjs) use synthetic events and bounds to check the keyboard, pinch zoom, capture loss, competing pointers, resize before pointer release and interrupted rotations and translations. [Packing tests](../packing-sessions.mjs) open all six sets, verify physical ownership and check restoration of the selected lock. Neither check measures physical input latency.

**Still to check on the installed apps**

1. On Android, rotate midway through a sticker turn, then during Free Placement rotation and translation. Repeat with a second finger, system Back and backgrounding. The preview must clear and the next drag must work once. Confirm that Hold, queue, score and the last committed board survive.
2. Open the packing picker and focus the source line with the keyboard visible. Try large text, a display cutout and both landscape orientations. Reach all nine face maps, the highest numbered tab, the last action and Close. Check Back through the keyboard, dialog and board.
3. Resize the Windows app across the docking threshold and move it between displays with different scaling. Check split view, an ambiguous placement, all mouse chords, both Solver endpoints and Stop during playback. Check that an active physical cube still routes to its selected destination.
4. Repeat the [upgrade and recovery checks](#upgrade-and-recovery-in-018) from 0.1.8 on disposable profiles.

## Upgrade and recovery in 0.1.8

Use the [local build record](../../STANDALONE.md#packaging-and-recovery-in-018) and [recovery guide](../../docs/RELEASE.md) with disposable profiles. Automated checks cover hashes, signer continuity, snapshot creation, an interrupted upgrade and recovery through the backup preview with Hold populated in both games. The following checks require a running package.

1. In the earlier app, populate Hold and change the queue in both games. Save an Explorer position with a non-default filter and a Solver pair with Target selected. Record the four positions, settings, last screen and build. Export and preview a JSON file outside the app folder.
2. Close all instances. Update in place and launch offline. Check the version and build in the cube dialog. Open local credits, load a family, turn a face and confirm the workers, settings, last screen and all four positions. On Windows check resizing and DPI. On Android rotate, background, return and exercise system Back.
3. Change both games, close and reopen twice. Export the current profile. Select **Before update**, save a copy, preview it and cancel. Confirm that the current profile is still active. Repeat, confirm restore and check the earlier four positions, including the two held pieces.
4. On a disposable copy, interrupt saving and reopen twice. Check the last verified position and any recovery warning. Restore the earlier binary and matching external backup in a separate test profile. Record the version pair, device, webview, and any lost actions.
5. Separately test a clean offline start, browser game import, a saved model, and the [four-mode circuit](#four-mode-circuit). On a clean Windows test account try current-user install, upgrade and uninstall. Check the standard installer with WebView2 already available and the offline variant without it. Preserve all real profiles.

| Result | Windows portable | Windows installed | Android ARM64 | macOS |
| --- | --- | --- | --- | --- |
| New profile, offline start and browser import | Pending | Pending | Pending | Pending |
| In-place update and four positions retained | Pending | Pending | Pending | Pending |
| Cancel and confirm pre-update recovery | Pending | Pending | Pending | Pending |
| Interrupted save, relaunch and isolated rollback | Pending | Pending | Pending | Pending |

## Files and cube input in 0.1.7

**Local builds on 17 December 2026.** Use the [verified 0.1.7 previews](../../STANDALONE.md#files-and-cube-input-in-017) with frontend `2fda75f0aa833fe3`. Keep the Windows EXE beside the original portable data folder. Update Android with the game APK, preserving the existing data. The diagnostic APK is a separate build of the same app ID.

**Automated checks.** [Device tests](devices.mjs) replayed a recorded smartcube session through the packaged decoder in delayed batches. All eight moves and 271 gyroscope reports matched, including their order, axes, velocity and device timestamps. Mocked calls covered denial, cancellation, stale packets and disconnect. Timing tests also covered a recovered turn and a velocity burst. File tests covered block boundaries, explicit cancellation, retry and simulated full storage. [Native tests](../../src-tauri/src/documents.rs) checked the transfer size and sequence, temporary file cleanup, URL restrictions and preservation of a previous file on a short copy. [GLB](../model-export.mjs) and [3MF](../printable-cube.mjs) fixtures ran through the transfer code with a simulated host. Reassembled bytes matched the originals before the geometry and archive checks.

| On-device check | Windows x64 | Android arm64 |
| --- | --- | --- |
| Reopen an assembled and a spread GLB, verify scale, physical IDs, family and source line | Pending | Pending |
| Reopen a 3MF from both games, Family and each Solver endpoint. Count all 27 parts and both guides | Pending | Pending |
| Cancel mid-transfer and in the picker. Retry. Deny write access or fill a disposable destination | Pending | Pending |
| Save JSON and reopen a backup. Check performance JSON, clipboard fallback and the three system links | Pending | Pending |
| Share a model, game state and packing reference into another app. Confirm the selected content | Copy text only | Pending |
| Reject access or disable Bluetooth, cancel selection, switch to Manual, reconnect | Pending | Pending |
| Calibrate the original smartcube, reset both ways, test every face, gyro, slices, wide turns and drift | Pending | Pending |
| Change screen or Solver endpoint while a turn is waiting. Background, lose connection and reconnect | Pending | Pending |

Record OS, WebView version, app build, cube model and firmware. Avoid device names, addresses and identifiers in results. Compare with the [routing table](../../docs/BLUETOOTH.md#which-board-receives-input). Look for duplicate or missing turns and turns applied to an inactive board. Test a local Android destination and a second document provider. Check the actual saved file after any provider error. A provider may leave a partial destination. Test macOS Save As and JSON open separately after its first build. Apple BLE and iOS sharing remain pending.

## Device performance in 0.1.6

**Automated on 16 December 2026.** [Performance tests](performance.mjs) ran both families for 15 cycles with real catalog and geometry workers, Wasm and simulated WebGL and animation frames. Each family completed 90 turns. Tracked buffer counts and bytes were stable from cycles 10 to 15. Destruction left zero tracked buffers. The background interruption check released the workers. [Switching tests](../packing-sessions.mjs) covered 20 Explorer and Solver transitions. [Worker tests](../explorer-worker-smoke.mjs) covered cancellation, retained buffers and fresh preparation after wake. [Lifecycle tests](lifecycle.mjs) exercised local display overrides, recording and state preservation. Chrome and Brave lost their GPU process at startup with code `-1073741790`. Edge closed its debugging pipe. The built-in browser connection was unavailable.

**Pending on physical Windows and Android devices.** Keep [reports](../../docs/performance/BROWSER_BENCHMARK.md) separately for each device, build, quality, window size, refresh rate, OS and WebView. Note other running applications and any OS thermal warnings.

1. Check the in-place upgrade and saved positions before starting. Use **Settings → Device performance**. Try Full, Balanced and Battery saver. Verify slider settings, outlines, picking, labels and exported dimensions stay intact. Confirm decorative motion stops in Battery saver while turns and clears still animate. Reopen to check the local choice.
2. Run the 15-cycle benchmark. Keep the page visible and save the report. Confirm families 1282 and 310, ten filter changes, no leaks, and stable count and bytes at cycles 10 and 15. Background a short test and confirm its result is incomplete.
3. Record five cold launches of each game and Family. Collect ready and first draw times separately. Make three 60-second continuous orbit recordings per quality. Save each report and compare the median launch times and per-run p95. Avoid menu dwell time during orbit measurements.
4. Record a 30-minute mixed session with 20 screen switches. Include a face clear, retained turns, all six Explode satellites, each Solver endpoint, Crystal plus Hologram, Demo, backgrounding, Bluetooth suspension if connected, and Reset graphics. Confirm a hidden view releases geometry workers and the catalog stays shared. Check recovery against the last complete position.
5. Record WebView and GPU memory with OS tools. Note separate peak readings for GLB and 3MF export. Compare the results with the [provisional thresholds](../../docs/STANDALONE_APP_PLAN.md#m5-control-memory-frame-pacing-and-battery-use) before changing the defaults.

## Native profiles in 0.1.5

**Automated checks on 16 December 2026.** The [native tests](../../src-tauri/src/profile.rs) used temporary directories to exercise file locking, competing writers, interrupted writes, damage, size limits and future formats. The Tauri harness compared 3,066 assets. The [app tests](profile.mjs) used the built frontend, real Wasm, a simulated WebView bridge and a test profile. They covered migration, retained surfaces, zero and false preferences, held pieces, Undo boundaries, rejected backups, confirmation and restart requests. The [packing tests](../packing-sessions.mjs) used the shipped catalog to round-trip both positions and reject a different dataset. The full regression suite and targeted controller, Explode and Bluetooth replay checks passed. The real browser run could not start. Chrome and Brave lost their GPU process with code `-1073741790` and Edge closed its debugging pipe.

**Windows and Android device checks pending.** Use [the upgrade instructions](../../STANDALONE.md#backup-and-restore). Keep the original installation and use spare profiles for interruption, replacement and rollback tests.

1. In the earlier preview, save a held piece and queue in each game. Save Family and Solver positions, a disabled setting, a zero slider and a view that inherits its appearance. Record the last screen and close. Upgrade in place, then verify those values twice, with an offline restart between checks.
2. In Stack It Up, clear a face, move a released piece and rotate the board. Reopen and compare the cuts and orientations. Verify that Undo starts empty. Load an ordinary shared puzzle and check Undo returns to the previous game.
3. Create a backup. Try copying text and opening a JSON file separately. Reopen the selected file before relying on it. Transfer between Windows and Android. Preview the date, modes and settings. Change one character and confirm Restore disappears. Confirm a valid backup, then check each position and setting after restart. Check a partial backup leaves an omitted mode untouched and Bluetooth history stays local.
4. On disposable profiles, close during an animation and force-stop before and after a save completes. Check the current or preceding complete position, pending choices and next queue. Verify the older generation can recover after damage to the newest one. Record any warnings. Keep original files when the app reports a protected format.
5. On Windows, try two portable copies sharing one test folder. After saving in the first, verify a stale edit in the second cannot replace it. Check Back or Escape closes only the backup dialog and cannot interrupt a confirmed replacement.

## Packing recovery in 0.1.4

**Automated checks passed on 16 December 2026.** The [packing session tests](../packing-sessions.mjs) remounted the built interface with simulated DOM, WebGL and storage, using the shipped catalog and Wasm engine. They covered both locks, Reset, Undo, an excluded source, both cameras, interrupted Explode and scramble commands, independent Solver controls, stale replies, catalog mismatch, damaged saves and a failed write followed by Retry. A separate test loaded the packaged data worker. Chrome, Brave and Edge exited during GPU startup in this runner with code `-1073741790`.

**Physical checks pending on Windows and Android.** Use a test profile for forced termination. Record the build and platform with each result.

1. In Family Explorer, go to family 562, line 50152. Lock Shapes and Colors, navigate to another line, then make a manual turn and orbit. Reopen. Compare the locks, camera, physical colors, current position and Reset line. Undo the manual turn and check Detected.
2. Enable Explode and lock a set. Fold a menu. Start Next placement and interrupt it partway through. Reopen and check for the previous complete position. Finish a placement, reopen and undo it as one action.
3. In Solver, load a compatible pair, turn Start, choose the Target tab and leave the turn destination on Start. Reopen and check both lines, positions and independent selections. Interrupt Demonstrate and confirm playback stays stopped. Return to Family Explorer and confirm its locks and position.
4. Switch through both games and verify each held piece, queue and board. Record normal close, backgrounding and force-stop separately.

## Free Placement in 0.1.3

**Automated checks passed on 16 December 2026.** The [session tests](../free-session.mjs) loaded a second Wasm instance while a clear animation was pending in the first. The restored game had all three placements, one clear and the expected next piece. The interface used simulated WebGL. Separate seeded checks matched 20 draws for each randomizer and 20 random gravity faces. Physical relaunch and force-stop results are pending.

Use a test profile for the interruption check. Record the platform, app version and outcome separately.

1. Place a piece in Free Placement. Use Hold, rotate or move the active piece and release it. Note the stack, active pose, held piece, five previews, placement count and clears. Close and reopen. Check that Hold is still unavailable until placement.
2. Change the randomizer or piece pool. Check the five new previews after reopening. Place a piece and verify a single queue advance unless the automatic Hold rule applies.
3. With animations on, interrupt a plane clear. On returning, check for one settled board and one advance of the placement counter. Repeat after terminating the app in the test profile. Record whether the latest or previous complete position returned.
4. Return to Stack It Up and verify its save is independent. A new Free Placement game should reset only Free Placement.

## Session saving in 0.1.2

**Passed on 16 December 2026.** The user confirmed that the latest preview preserved all pieces in Hold and all saved game states. The report did not specify a platform or how the session ended.

## Windows portable game

**Passed on 14 December 2026.** The user tested the regular unsigned Windows 10 x64 portable preview, version 0.1.0. The local `StackItUp.exe` matches the [recorded checksum](../../STANDALONE.md#preview-checksums) for frontend `33f523835738eabe`.

| Check | User observation | Result |
| --- | --- | --- |
| Offline launch | Disconnected from the internet before opening the game. The app started. | Pass |
| Four modes | Stack It Up, Free Placement, Family Explorer and A to B Solver all worked. | Pass |
| Hold after restart | Used Hold in Stack It Up, closed the game normally and reopened it. The same piece was still in Hold. | Pass |

The installed Windows profile still needs a separate run. See [Android phone](#android-phone) for the phone results. Abrupt process termination, the first screen on relaunch and the other modes' saved positions were outside this Windows test.

## Windows packaged diagnostics

**Passed on 14 December 2026.** The user launched the x64 portable diagnostic build in Windows. The [device page](probe/check.js) ran at `https://tauri.localhost` with frontend `33f523835738eabe` and reported Edge 158. The local executable matches the [recorded checksum](../../STANDALONE.md#preview-checksums).

| Check | Observed result | Time |
| --- | --- | ---: |
| WebGL 2 | Created a context. The generic renderer string `WebKit WebGL` does not identify the physical GPU. | 54 ms |
| WebAssembly | Loaded and compiled `cube_stack.wasm` using streaming compilation. | 24 ms |
| Catalog worker | Reported 1,871,891 packings and retrieved line 50152 in family 562. | 437 ms |

These timings cover individual checks. Measure time to the first playable frame in the regular game. Use a separate writable folder for a fresh portable profile and preserve the player's existing `StackItUpData` folder.

## Browser checks for 0.1.1

**15 December 2026.** The in-app browser ran frontend `d421b1c0428ecf80` on a fresh loopback origin. All four screens opened. These checks cover live screen changes and keyboard input. The Android activity and Windows window lifecycle still need device tests.

| Action | Observed result |
| --- | --- |
| Open Family Explorer & Solver settings and search for “turn duration” | Escape cleared the search, returned to the Settings home page on the second press and closed the dialog on the third. Focus returned to Open settings. |
| Use Escape in the packing picker and the screen menu | Each closed independently. Focus returned to the respective button. |
| Start Explorer Demo, switch to Free Placement and return | Demo was off at 52 turns. A single U turn advanced to 53. Free Placement kept the right screw in Hold. |
| Hold a D in Stack It Up, visit Solver, return and reload | The game kept D across the screen switch. Startup reported a restored game on reload. Reopening Stack It Up showed D in Hold. |
| Scramble Solver, demonstrate a path, visit Explorer and return | Playback stopped with 32 turns on Start and zero on Target. The count remained stable. Restarting the demonstration reached **Target matched!** |

The separate `npm.cmd run test:browser` run could not reach the game in the restricted runner. Brave and Chrome lost their GPU subprocesses with exit code `-1073741790`. Edge closed its debugging pipe. The [earlier full pass](#windows-browser-comparison) applies to 0.1.0.

## Browser evidence from 14 December 2026

Release `3096ea803b191b39` ran on a loopback origin in Chromium 159 using the app's configured content security policy. The diagnostic page passed WebGL 2, streaming Wasm compilation and the production catalog worker. It reported 1,871,891 records and resolved family 562, line 50152.

- Turn and Undo changed the count from 6/6 to 5/6 and back. The corrected Reset and Detected labels identified line 50152. Explode showed all six set controls with Facemaps enabled.
- At 320 by 640, 360 by 740 and 390 by 844 CSS pixels, neither the packing picker nor the maps overflowed horizontally. With maps open, the gap between the cube canvas and maps was 4 pixels. The controls began 8 pixels below the maps. Repeat with larger text and in landscape on devices.
- Holding T in Stack It Up left O active. Free Placement held L and placed one piece. Solver started from line 50152, took a turn and matched the target after a demonstration. The counter read 67 turns. Both games retained their state through those screen switches. This run did not test process death or relaunch.

Release `33f523835738eabe` ran under the same policy at 320 by 640 CSS pixels. A temporary loopback server changed one byte of the first two responses for `family-562.bin.gz` in memory. The original files were unchanged.

- Explorer reported a damaged file. Free Placement opened from the error screen and placed a piece. Solver failed on the second damaged response. **Retry loading packings** then opened Solver on line 50152 with **Target matched!**. Explorer identified family 562, line 50152 with 6/6 tetracubes. Free Placement still had one placement.
- Stack It Up accepted Hold. Reloading immediately restored the held T. The browser opened Explorer by default. Returning to the game confirmed the held piece and the new session's Undo boundary.
- In a separate run on `fd3f8336769cb9a7` the server stopped after the initial load. Both games remained accessible from recovery, including starting Stack It Up, using Hold and returning to a placed piece in Free Placement. These are browser checks. Neither run proves packaged startup or Android lifecycle handling.

### Windows browser comparison

| Run | Evidence from 14 December 2026 |
| --- | --- |
| Windows Command Prompt | The user ran `npm.cmd run test:browser` in the standalone checkout. It reached the final pass with HeadlessChrome 159. The run covered both games, Explorer, Solver exports, Bluetooth replay, settings, narrow layouts, tab reuse and WebGL recovery. The log does not identify the executable path. |
| Restricted command runner | Chrome and Brave lost their GPU subprocesses with exit code `-1073741790` (`0xC0000022`). WebView2 reported the same exit code in the diagnostic host. The specific denied operation remains unknown. |
| Hardware rendering | The in-app browser reported an NVIDIA GeForce RTX 2070 SUPER via Direct3D 11. A separate WebGL 2 check passed twice, matching 6,144 pixels across 24 draws per run. |

The [browser suite](../real-browser.mjs) requests SwiftShader software WebGL and deliberately loses and restores the context. Both events must occur for the test to pass. The same diagnostic executable that failed in the restricted runner [passed in a normal Windows session](#windows-packaged-diagnostics). If the runner fails before rendering, compare the same binary outside the runner before changing graphics settings.

## macOS

**Pending first bundle.** Record macOS version, Mac model, processor, app version and frontend release. Keep the diagnostic results and gameplay results separate.

1. Quit the development server and disconnect the network. Launch the diagnostic app from Finder. Check WebGL 2, `cube_stack.wasm` and the catalog worker. Expect 1,871,891 packings and family 562, line 50152.
2. Launch the regular `.app` from a fresh profile offline. Run the [four-mode circuit](#four-mode-circuit). Check trackpad orbit and sticker turns, Cmd+Z in Stack It Up, Escape in Settings and keyboard focus after closing a dialog.
3. Resize the window, enter and leave full screen, then hide and restore the app. Check that the board still draws and a single input causes one action.
4. Hold a piece in Stack It Up. Quit completely with Cmd+Q and reopen offline. Verify the screen and held piece. Record closing the last window separately from quitting.

## Android phone

**15 December 2026 · Android ARM64 preview 0.1.0.** The phone screenshot showed three passes. The user then reported that the game worked as expected on the mobile checklist, which included offline use, the four modes, rotation, controls and reopening after Hold. Shader testing was deferred. The screenshot shows a cellular connection and the Build and WebView section is collapsed. The individual game steps, phone model and OS and WebView versions were not reported separately.

| Diagnostic | Phone result | Time |
| --- | --- | ---: |
| WebGL 2 | WebKit WebGL | 23 ms |
| WebAssembly | `cube_stack.wasm` | 25 ms |
| Catalog worker | 1,871,891 packings, family 562, line 50152 | 337 ms |

These are single diagnostic timings. They do not measure sustained rendering performance.

### Check the 0.1.1 update

**16 December 2026.** The user reported that the updated Android APK worked well. The individual lifecycle checks below were not reported separately. Keep these checks for future updates.

1. Launch offline. Check the screen and held piece. Open Settings, go two pages deep, enter a search, and dismiss the keyboard. Press Back repeatedly. Each press should clear the search, go up one page or dismiss the dialog. Back on the unobstructed board should return control to Android.
2. Start Explorer Demo, switch to another app, then return. Demo should be stopped and the board should accept a single turn. Repeat during Solver playback. Check both endpoints and the packing picker.
3. Switch away while dragging a Free Placement piece. Return and check that it has not been placed. Try a regular placement and return to Stack It Up. The existing game and Hold should still be present.

### Check the 0.1.2 logo

Install the **game** APK over 0.1.1, keeping app data. Check the new cube in the launcher, on the startup card and beside **Stack It Up**. Look for three square recesses, a white corner and an unclipped purple top and orange base. Tap the title-bar cube to open the QR dialog and press Back to return. Check that the current game still opens. The diagnostic APK is optional.

### Run both APKs from scratch

Use a 64-bit ARM phone with an up-to-date Android System WebView. The APKs target API 37 with a minimum of API 24. Record the Android version, WebView version and observed results.

1. Open `src-tauri\target\preview\android` on the PC and copy both APKs to the phone by USB. Install `DeviceChecks-arm64-debug.apk` from Files in a disposable test profile. With USB debugging already enabled and authorized, you can instead run the first install command below.
2. Turn on airplane mode and verify Wi-Fi is off before launching **Stack It Up**. Expect passes for WebGL 2, Wasm and the worker, plus **Save storage** from 0.1.12 onward. Record the build ID, timings, WebView and catalog result for family 562, line 50152. Choose **Open the game**.
3. Install `StackItUp-arm64-debug.apk` as an update. Both packages use `io.github.jazzerthighs.stackitup`. If Android reports a signing conflict, preserve existing data and use a separate device or profile for testing. Avoid uninstalling an existing copy that holds a save.
4. Stay offline and run the [four-mode circuit](#four-mode-circuit). Try portrait and landscape. Check that the top bar clears the camera cutout, the bottom controls clear the navigation bar and Settings search stays usable while the keyboard is open.
5. In Stack It Up, hold a piece and note its shape. Background and resume, then fully close and reopen. Record the screen, held shape and whether one touch triggers one action. Test system Back separately.

Optional Command Prompt commands from the checkout with the local SDK. Run one install at a time and check the device between them.

```bat
.android-local\sdk\platform-tools\adb.exe devices
.android-local\sdk\platform-tools\adb.exe install -r src-tauri\target\preview\android\DeviceChecks-arm64-debug.apk
.android-local\sdk\platform-tools\adb.exe install -r src-tauri\target\preview\android\StackItUp-arm64-debug.apk
```

## Device record

| Record | Value |
| --- | --- |
| App revision, build type, frontend release, catalog SHA-256 | |
| Device, OS, GPU, WebView version, screen size | |
| First usable frame, first responsive game input, peak private memory or PSS | |
| Explorer ready time, peak memory during filter and Explode, idle memory after closing | |
| Evidence and unresolved issues | |

## Offline launch and assets

1. On a fresh test profile with the system WebView installed, close the development server. Disconnect the network before the first launch. Leave existing player profiles intact.
2. Start the executable or installed APK. Check that loading completes, the cube renders, Settings opens and a turn works. Check the app console for blocked scripts, CSP failures and module MIME errors.
3. In a diagnostic build, verify that scripts, styles, Wasm, workers and catalog fetches stay on the application origin. Check WebGL 2, a module worker, WebAssembly, SHA-256 and gzip decompression. Record actual response bytes for a compressed chunk. An already expanded response breaks the compressed digest check.
4. Hold a piece in Stack It Up and close the process. Reopen without a server or network. Expect the same screen and held piece with a fresh Undo history. Repeat the [Free Placement restart check](#free-placement-in-013). For Explorer and Solver, verify the screen selection. Full session recovery in those modes is pending.
5. Use a disposable diagnostic build to fail the initial family read. Try both game exits and a second failure on Solver. Restore the valid response and retry. Confirm Solver opens on the requested line, the previous game is intact and only one turn occurs for one input.

## Four-mode circuit

The [portable game test](#windows-portable-game) confirmed basic use of each mode. The results below apply to that Windows portable build only. Record fresh results for installed Windows, macOS and Android builds.

| Exercise | Expected observation | Result |
| --- | --- | --- |
| Stack It Up | Turn, hold, undo and place. Queue, stack and preview agree. | Pending |
| Free Placement | Orbit, rotate and translate. The ghost matches the manual lock. Switch away and back. | Pending |
| Explorer | Open family 562, line 50152. Confirm 1,170 rows in the full family and 302 Classic. | Pending |
| Catalog extremes | Open family 1282 (2 rows) and family 310 (47,212 rows). Clear filters between checks. | Pending |
| Explode | Select an outer piece, use its controls and return to the combined view. Verify a geometry rebuild. | Pending |
| Solver | Load two same-family endpoints, solve, replay and compare the final state to the target. | Pending |
| Rendering | Try a whole-piece model, a shader and outlines, then reset graphics. Check for blank frames and worker failures. | Pending |
| Resize and resume | Resize a window or rotate the phone, background and resume it. Verify one input produces one action. | Pending |
| Hold after restart | Close Stack It Up normally and reopen with the same piece in Hold. | Pass |
| Screen after restart | Reopen from each mode. Verify that the last successful screen opens and Undo starts a fresh history in Stack It Up. | Pending |
| Failure UI | Verify the two game exits, retry and absence of duplicated input after recovery. | Pending |

## Early Bluetooth feasibility

For 0.1.7 use the [native checks](#files-and-cube-input-in-017). For browser regression runs, record whether the browser exposes Web Bluetooth. A replay trace tests the input pipeline only.

On a supported test device, pair the cube with the user's consent, calibrate with `U U' F F' R R'` and confirm a neutral pose if supported. Compare a physical turn, any available gyro update and disconnect with replay. Check reconnect after suspend, then disconnect. Record the model and observed event timing without device addresses. Native transport and background recovery require separate acceptance tests.
