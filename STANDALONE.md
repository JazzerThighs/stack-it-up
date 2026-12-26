# Stack It Up standalone

Use `stack-it-up-app` for all new work. Each installed app bundles the four screens, Wasm engine, workers and catalog from this checkout. Local browser tests and the [validation workflow](.github/workflows/validate-app.yml) can run independently of the legacy site. The [implementation plan](docs/STANDALONE_APP_PLAN.md) tracks platform support and the [website transition](docs/STANDALONE_APP_PLAN.md#retiring-the-website).

| Target | Current status | Next check |
| --- | --- | --- |
| Windows x64 | Portable and current-user installer | [Test both upgrades](tests/app/DEVICE_CHECKS.md#upgrade-and-recovery-in-018) with separate profiles |
| macOS | Primary desktop target, first bundle pending | [Run a packaged build on a Mac](#macos) |
| Android arm64 | Debug APK available | [Update the phone preview](#update-the-phone-preview) |
| iOS | Later phase | Test on an iPhone when that phase begins |

## Try the Windows preview

These unsigned x64 builds require Microsoft Edge WebView2. The portable build is the quickest way to try the game without installing it. Keep it in a writable folder. The copies below are local build outputs under `src-tauri/target/preview/` and are excluded from Git.

| File | Use |
| --- | --- |
| `StackItUp-0.1.11.exe` | Current portable game with automatic smartcube selection, turn-only controls and mirror filtering. Use the folder containing your existing `StackItUpData`. |
| `StackItUp-Setup-0.1.11.exe` | Current-user installer. Use a [backup](#backup-and-restore) to transfer portable saves. Setup may download WebView2 if it is missing. |
| `StackItUp-0.1.10.exe` and `StackItUp-Setup-0.1.10.exe` | Previous previews with independent Explorer appearances and setting IDs. |
| `StackItUp-0.1.9.exe` and `StackItUp-Setup-0.1.9.exe` | Previous portable game and installer with responsive layouts. |
| `StackItUp-0.1.8.exe` and `StackItUp-Setup-0.1.8.exe` | Earlier portable game and installer with pre-update recovery. |
| `StackItUp-0.1.7.exe` | Earlier portable game with Save As, a backup picker and experimental smartcube input. Keep it beside your existing `StackItUpData` folder. |
| `StackItUp-0.1.6.exe` | Earlier portable build with quality controls, session recording and an offline benchmark. Keep the existing `StackItUpData` folder beside it. |
| `StackItUp-0.1.5.exe` | Earlier portable game with native profiles, preserved piece cuts and backup preview. Keep it next to the existing `StackItUpData` folder. |
| `StackItUp-0.1.4.exe` | Earlier portable game with Family Explorer and Solver recovery. |
| `StackItUp-0.1.3.exe` | Earlier portable game with Free Placement recovery. |
| `StackItUp-0.1.2.exe` | Earlier portable game with the family 2570 cube logo. |
| `StackItUp-0.1.1.exe` | Earlier portable build with pause, resume and Escape handling. |
| `StackItUp.exe` | Original 0.1.0 portable game. The portable profile lives in `StackItUpData` next to the executable. Keep that folder to keep its data. |
| `diagnostics/DeviceChecks.exe` | Run the 0.1.0 device checks in a separate folder, then choose **Open the game**. This debug build uses its own portable profile. |
| `StackItUp-Setup.exe` | Original 0.1.0 current-user NSIS installer with normal application storage. The installer may need a connection to obtain WebView2 on a machine that lacks it. |

Close earlier copies before launching 0.1.11. The portable, installed and browser profiles are separate. Keep the portable data folder if you move the executable. The cube logo opens the QR dialog with the app version, build ID, local credits and links. See [updating safely](docs/RELEASE.md#updating-a-device).

## Device performance

Open **Settings → Device performance** in any mode. The quality choice is local to that device and stays out of backups. The cap affects canvas pixels per CSS pixel. It leaves puzzle geometry, saved appearances, hit testing and model exports unchanged.

| Quality | Maximum scale | Motion |
| --- | --- | --- |
| Automatic | 1.5× with a coarse primary pointer, 2× otherwise | Follows the existing settings |
| Full | 2× | Follows the existing settings |
| Balanced | 1.5× | Follows the existing settings |
| Battery saver | 1× | Suspends breathing and animated shader time. Turns and clears keep their normal animation settings. |

**Start recording** closes Settings. Play normally, then reopen **Settings → Performance · Recording** and choose **Stop recording**. Copy or save the JSON before leaving the app. Each canvas has its own draw intervals. A long pause between gestures appears as an idle gap. Compare continuous orbits of equal duration for frame pacing. The recorder samples the host process and power status where available. It never uploads a report.

**Open benchmark** loads an isolated page with a separate catalog and a temporary settings store. It reloads the app, so finish the current move and save any report first. Stack It Up starts a new Undo history on return. Keep the test visible. Select one cycle for a quick check or 15 to compare buffer usage at cycles 10 and 15. Press **Return to app** after saving the report. See [the measurement guide](docs/performance/BROWSER_BENCHMARK.md) for interpretation and [device checks](tests/app/DEVICE_CHECKS.md#device-performance-in-016) for the full circuit.

## Files and sharing

Version 0.1.7 adds Windows Save As and Android's system document picker. Open **Settings → Family Explorer & Solver → Export 3D model** for [GLB and printable 3MF](docs/MODEL_EXPORT.md). Windows opens a save dialog. Android offers **Save as** or **Share** after model preparation. Sharing hands the file to the system chooser. Only the receiving app can confirm delivery. **Copy packing reference** identifies the source line and family, including after turns. Use a backup for the exact turned position.

Save a performance report or backup as JSON through the same picker. On Android, use **Share…** for a game state or a packing reference. Copyable text stays available. The two QR links and optional mechanism schematic open the system browser. These links need connectivity. All model generation, assembly instructions and game logic work offline.

**Smartcube input** starts in Manual. On the [Bluetooth panel](docs/BLUETOOTH.md), select **Connect** to start discovery. The [0.1.11 smartcube update](docs/SMARTCUBE_PROTOCOLS.md) adds turn-only play and automatic adapter selection to Windows and Android. Earlier preview packages use one service. A player [connected a physical cube on Android](tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility). Physical calibration, permission handling and reconnect still need [device checks](tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017). A Mac build and Core Bluetooth support are pending. iPhone support is scheduled later.

## Backup and restore

**Before update** appears after upgrading an existing native profile to 0.1.8 or later. It prepares the previous positions for export or preview. Restoring requires a separate confirmation. Keep an external backup before updating and before restoring. See [recovery and rollback](docs/RELEASE.md#recovering-a-position).

On the first launch without a native profile, 0.1.5 and later copy the supported preferences and saves from that installation's WebView. The original records stay in place. Older builds keep reading those earlier records. Changes made in either version after migration do not sync to the other. An existing browser or website profile is separate.

1. Open **Settings → Backup & restore** and choose **Create backup**. The app checks the saved games and packing positions before showing the JSON.
2. Use **Copy** or **Save JSON**. Keep the backup outside the app's data folder. Reopen the selected file to check it. If the picker or clipboard is unavailable, select the text and copy it manually.
3. In the destination app, open the same dialog. Paste the complete text or choose **Open file**, then **Preview restore**. Check the date, modes and preference count. Editing the text requires a fresh preview.
4. Choose **Restore and restart** to replace all preferences and only the positions listed. Any mode absent from the backup keeps its current position. Create a backup of the destination first if you want to undo the replacement later.

A backup includes one verified save for each available mode and the supported preferences, including the last screen when available. Bluetooth address history stays on the original device. Backups are plain text with a checksum and a 2 MiB limit. Browser builds can create and preview backups. Restore requires an installed app with a writable profile. **Share / load state** remains available to move a single Stack It Up puzzle, including from the old website.

The installed app alternates between two verified files in its private profile. If the latest fails verification, the app can reopen the previous one. A warning with **Retry** means recent changes are still in memory. If another window has saved, reopen to load the latest profile. A damaged or newer profile may be protected from writing. Keep those files intact. A sudden stop may lose a change that was still being written.

## Opening and recovering a session

- **Starting screen.** A fresh install opens Family Explorer. The installed app remembers the last screen that opened successfully when local storage is available. Browser launches keep their existing default. Direct screen links take priority over a stored selection.
- **Stack It Up.** Accepted commands save before their animations. Undo saves immediately. A restart restores the game with a fresh Undo history. Version 0.1.5 also saves the original piece cuts and rotations. Older saves retain only the information they originally recorded.
- **Free Placement.** Starting with 0.1.3, reopening restores the board, snapped piece, Hold, previews, counters, rules and randomizer. Earlier builds saved only preferences for this mode. A placement saves the complete outcome before any clear animation. If a save fails, the status under the controls warns you. The next action or pause retries a failed write.
- **Family Explorer and Solver.** Starting with 0.1.4, the app saves separate working positions, cameras, filters and bounded Undo histories. Family retains the locked starter, Reset position and Explode constraints. Solver retains both endpoints, the visible tab and smartcube turn destination. A completed Explode command saves as one action. See [packing recovery](docs/EXPLORER.md#resume-a-packing) for limits and save warnings.
- **Interruptions.** Leaving the app cancels an unfinished drag and stops Demo and Solver playback. On return the current view redraws. Restart automated playback manually. A process restart still follows the save rules above.
- **Back and Escape.** Cancel a gesture or step out of the current menu. In Settings, clear a search first, then return one page at a time. With nothing to dismiss, Back falls through to the Android host.
- **Packing data.** If Explorer or Solver cannot open its local data, choose **Retry loading packings** or open either game. Retry returns to the requested mode. Repeated integrity failures may require replacing the app files. Preserve the player profile.
- **Graphics.** Stack It Up waits until first use to create its two game views. Switching away stops its queue analysis. These changes reduce work during Explorer startup. Device memory and frame times still need measurement.

## Build from source

The commands below cover the Windows development machine. The [Mac build](#macos) has its own validation steps.

Use Node.js 22 or newer, npm, Python 3.11 or newer, 7-Zip, Rust with the MSVC toolchain, Visual Studio C++ build tools, a Windows SDK and WebView2. See [Windows prerequisites](https://v2.tauri.app/start/prerequisites/) and [the development guide](docs/DEVELOPMENT.md). Start in this checkout. Dependency installation and the first native build may need network access. Use the project-local Tauri CLI.

Run the commands in order, stopping on failure. All builders share `dist/`. The engine workspace uses the root `Cargo.lock`. Native dependencies are pinned separately in [src-tauri/Cargo.lock](src-tauri/Cargo.lock).

```powershell
rustup target add wasm32-unknown-unknown
npm.cmd ci --ignore-scripts
npm.cmd run app:icons
node tools/check-conflicts.mjs
python tests/app/test_packages.py
npm.cmd test
node tests/explorer-explode.mjs
npm.cmd run test:app
cargo test --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol
```

The last command checks local navigation and the files exposed by Tauri's embedded asset provider. Run `npm.cmd run test:browser` separately on a Windows host with a working Chromium graphics process. [Device acceptance](tests/app/DEVICE_CHECKS.md) also requires the packaged app.

### Choose one Windows build

| PowerShell command | Output or behavior |
| --- | --- |
| `npm.cmd run package:windows` | Versioned portable game and current-user installer with [checksums and notices](docs/RELEASE.md#building-a-preview) |
| `npm.cmd run package:windows:offline` | Separate installer with bundled WebView2. Requires access to the runtime while packaging. |
| `npm.cmd run app:dev` | Build the frontend and launch the development window. Restart after frontend changes. |
| `npm.cmd run app:build -- --debug` | Game at `src-tauri/target/debug/stack-it-up-app.exe` using normal storage |
| `npm.cmd run app:build` | Release at `src-tauri/target/release/stack-it-up-app.exe` using normal storage |
| `npm.cmd run app:portable` | Same release path with the [portable data override](src-tauri/portable.json) |
| `npm.cmd run app:portable -- --debug --config src-tauri/probe.json` | Same debug path with the diagnostic page and portable storage |
| `npm.cmd run app:installer` | Release plus an unsigned current-user setup executable in `src-tauri/target/release/bundle/nsis/` |

For the individual `app:` commands, copy each executable to its own folder before switching variants. A later build with the same profile replaces the binary. The [host](src-tauri/tauri.conf.json) embeds the verified `dist/` tree. A player needs no Node installation or development server. The diagnostic page runs only when [the probe configuration](src-tauri/probe.json) is supplied. A regular build restores the game entry page and removes the staged diagnostics.

## macOS

The [desktop builder](tools/desktop-preview.py) can request an app bundle on the host Mac. The [manual workflow](.github/workflows/desktop-preview.yml) also includes a Mac runner. The first successful bundle and device results are pending.

1. On the target Mac, start with [the shared checks](docs/DEVELOPMENT.md#build-from-a-checkout), Xcode command-line tools, Python 3.11 or later and 7-Zip. Run `npm run app:icons`.
2. Run `npm run package:macos`. The builder checks the identifier, version, icon, CPU and embedded assets, then packages the local game bundle in a ZIP under `src-tauri/target/preview/`.
3. Run the [Mac checklist](tests/app/DEVICE_CHECKS.md#macos). Record the macOS release, architecture, webview and signing status. Distribution signing and notarization remain pending.

## Android arm64

### Update the phone preview

**If the old app is still open with progress you want to keep, export it first.** Choose **Settings → Backup & restore → Create backup → Save JSON**. The old Android build could keep all four positions and preferences in memory after a profile warning. An update can recover a saved file or an exported backup. It cannot retrieve a position that only existed in a closed process.

For the [0.1.12 update](tests/app/DEVICE_CHECKS.md#android-save-recovery-in-0112), copy just `src-tauri/target/preview/android/StackItUp-arm64-debug.apk`. Install it over the earlier local preview. Leave the installation and its data intact if Android reports a signing conflict. Keep `SHA256SUMS` on the computer for optional verification. The sibling folders `android-0.1.0/` through `android-0.1.11/` preserve previous builds. They contain no player saves.

Tap the cube logo to check the version. If you exported a newer position, use **Backup & restore → Open file → Preview restore** and review it before you choose **Restore and restart**. Change a camera setting, hold a piece and close the app completely. Verify both after restarting.

### Build the two previews

From Command Prompt in this checkout, run the following commands in order. The [Windows helper](tools/android-preview.cmd) selects the tools in the ignored `.android-local` folder for this process. It leaves system settings alone. A fresh clone needs the prerequisites below.

```bat
tools\android-preview.cmd
explorer.exe src-tauri\target\preview\android
```

The [preview builder](tools/android-preview.py) builds Device Checks first and the game last. It checks the launch page, embedded asset names, native architecture, APK alignment and signing certificate before copying both files, `SHA256SUMS`, `native-notices.txt` and `release.json` to the preview folder. It checks the existing signer and version, then archives a verified earlier pair before updating the current files. The last build leaves the normal game in `dist/`. The two APKs have the same application ID and replace each other. Use the [phone checklist](tests/app/DEVICE_CHECKS.md#android-phone) to test them in order.

### Set up a fresh checkout

Complete the shared setup above. Install Python 3.11 or later, a JDK and the [Android prerequisites](https://v2.tauri.app/start/prerequisites/#android). Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` to the JDK, SDK and versioned NDK directories. The Windows build used JDK 25, Android platforms 36 and 37.0, Build Tools 36.0.0, Platform Tools 37.0.3 and NDK r29 (29.0.14206865). The [Gradle project](src-tauri/gen/android/) includes the application activity, resources and wrapper. Preserve its changes when updating Tauri.

```powershell
rustup target add aarch64-linux-android wasm32-unknown-unknown
python tools/android-preview.py
```

For a single build with the environment already configured, use `npm.cmd run app:android` for the game or append `-- --config src-tauri/probe.json` for diagnostics. Gradle reuses its output under `src-tauri/gen/android/app/build/outputs/apk/`. Keep local SDK paths, signing keys and build products out of Git. Keep the local debug key to allow updates on the same test device.

### Manual Android preview job

With Actions enabled, select **Android arm64 preview**, then **Run workflow** and the branch you want to build. The [workflow](.github/workflows/android-preview.yml) runs only on request. It selects Java 17 and the hosted Android tools, prepares both Rust targets and runs the same Python builder on one runner.

The [APK check](tests/app/check-apk.py) verifies the ZIP contents, Android manifest, bytecode and arm64 native host. The job also verifies each debug signature, rejects identical output files and records SHA-256 hashes. A successful run retains the `stack-it-up-android-arm64-debug` artifact for seven days with `StackItUp-arm64-debug.apk`, `DeviceChecks-arm64-debug.apk`, `SHA256SUMS`, `native-notices.txt` and `release.json`. Both variants use the same job's debug key. A later job may use a different key. Keep preview installs separate from any data you need to preserve.

The local `win-android-app` branch tracks `origin/win-android-app`. The previews below were produced locally. An Actions run would use the selected branch on the remote.

## Build record for 21 December 2026

### Android saves in 0.1.12

The Android app used a file lock that always failed with the pinned Rust toolchain. Both loading and saving went through that lock, so a fresh install showed the same warning. The host now uses Android's `flock` on the existing lock file. The save location, alternating files, revision checks and backup format are unchanged. **Device Checks** can write and reopen its own test save without touching the player's files.

The local Android update uses version code 1012 and frontend `27c63ac15c657165`. The builder checked both APKs, including the lock function, launch pages, catalog, alignment and signing certificate. The 0.1.11 pair and manifest are preserved in `src-tauri/target/preview/android-0.1.11/`. Both versions use the same certificate. The local build used the same temporary dependency resolver and in-process Gradle settings described below. The Windows preview remains at 0.1.11.

The app suite, 16 Windows native tests and nine packaging tests passed. They cover reopening files after process exit, settings and mode recovery, and a recorded Bluetooth retry after a connection timed out. [Phone checks](tests/app/DEVICE_CHECKS.md#android-save-recovery-in-0112) remain pending.

```text
27512b5692d8d1fb11c92896b0e09fc97b1c726848af717e132dbc93fd155f9b  DeviceChecks-arm64-debug.apk
e7f620215f868ddb55fe6cd88ab2f97cd40b35f81cf219acaeb930696e7af8c6  StackItUp-arm64-debug.apk
```

### Smartcube input in 0.1.11

Choose **Connect** in [Bluetooth settings](docs/BLUETOOTH.md). The picker uses device names and the connection checks available services. If prompted, turn a face and undo it before starting U/F/R calibration. Cameras on turn-only cubes stay under touch and mouse control. The [adapter inventory](docs/SMARTCUBE_PROTOCOLS.md) records coverage and remaining hardware checks. This preview also includes the [mirror filters](docs/EXPLORER.md).

The unsigned Windows x64 portable game and installer passed the embedded asset, icon and payload checks. All 100 post-build commands in the main suite and the separate Explode check passed, including 4,488 engine snapshots. The app and input suites, 14 native tests and nine packaging tests passed. Chrome, Brave and Edge exited during GPU initialization before the separate browser suite could load the app. The [replay results](tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility) cover all 17 recordings and a separate synthetic multi-channel stream. Physical Bluetooth checks, upgrades and hardware rendering remain open.

All four packages embed frontend `ca2dee9a85394151`. The Android arm64 debug APKs use version code 1011 and the same signing certificate as 0.1.10. The builder verified both launch pages, the seven-service endpoint list, catalog, alignment and signature. The previous pair and manifest are preserved in `src-tauri/target/preview/android-0.1.10/`.

The restricted build environment could not enumerate a parent directory or connect to local build workers. A temporary esbuild resolver read the pinned dependencies from this checkout. Temporary Gradle settings compiled the generated Java constants in-process and checked the Tauri CLI's freshly built Android library directly before packaging. The repository's normal package verification ran on both platforms. These local settings are absent from the checkout's build scripts.

```text
8834e02c2cdeb69b9f5dd7141181d37428c6e973da12c216d5d06ff0c1463257  StackItUp-0.1.11.exe
51f4895f13867974e9380364d4abc264031d6d19fa773c69a081dc7730980004  StackItUp-Setup-0.1.11.exe
4fb934746e8951823d6a66d8e155ecd7b055aedde05cc55af2935962fcc25485  DeviceChecks-arm64-debug.apk
e65b129de0b99a46be737202408966b71fa9308f695ca7d7b3a1e8a692de9adf  StackItUp-arm64-debug.apk
```

## Build record for 18 December 2026

### Explorer and setting IDs in 0.1.10

In **Cube Appearances**, **Family Explorer** controls the center and exploded spacing. **Family Explorer outer cubes** controls all six outer appearances, grids and control panels. The app transfers the active visibility choices from older saves. Center edits and resets leave the outer transparency and outlines intact from the first render.

Hover, focus or tap **(?)** to see a [setting ID and field](docs/SETTING_IDS.md). Search Settings for `1007 explode` to find both switches. To customize one profile, look up its SID in [startup-defaults.js](web/ui/startup-defaults.js) and edit the displayed field.

All four previews embed frontend `1c7021ee51cbcf45`. The two Android arm64 debug APKs use version code 1010 and the same signing certificate as 0.1.9. The previous APKs and their checksums are preserved under `src-tauri/target/preview/android-0.1.9/`. Both Windows packages are unsigned. The portable executable and installer payload passed the package and icon checks.

The full suite passed with 4,488 engine snapshots. The app and Explode suites, 12 native tests and nine packaging tests passed. The native fixture checked 3,108 embedded assets and reported the existing test executable icon warning. The in-app browser passed the [settings and rendering checks](tests/app/DEVICE_CHECKS.md#explorer-and-setting-ids-in-0110). The separate Chrome and Edge test runs stopped at GPU initialization. Physical device upgrades and touch input still need checking.

```text
2388663483430f5be1e471c24cbd698056d37debc3f33baa26ebe9019c3eccbb  StackItUp-0.1.10.exe
823ac2610b55341a87b2bc637934a160da231e18ecef56a3b5c5b5514575f433  StackItUp-Setup-0.1.10.exe
492400fc04a63ada7524805d6c8591ae5229368f674be6ab7fa445534621ef7f  DeviceChecks-arm64-debug.apk
3db4c0a160658d37031dad03e2a2f5d950904e376680eeea18a0f18edf9ada15  StackItUp-arm64-debug.apk
```

### Layout and input in 0.1.9

Controls now move beside the board in short landscape and wide desktop windows. Rotate or resize during a turn to cancel it. In Free Placement, a cancelled gesture clears the preview and keeps the last committed pose. A used Hold pocket reads **Used** until the next placement. In Explorer, turn on **Explode** and choose **Sets 1–6** to reach any outer piece. The list follows physical set numbers even when a piece is hidden. Solver retains the selected endpoint when switching between one and two visible cubes.

All four preview packages embed frontend `c6b1c0c762e8f1b6`. Both Windows x64 packages are unsigned. The portable executable and extracted installer payload passed icon, storage mode, launch and content checks. Both ARM64 debug APKs use version code 1009 and the local 0.1.8 certificate. Temporary Gradle settings for the existing debug key and generated Java constants were removed after the build. The verified 0.1.8 APKs are preserved under `src-tauri/target/preview/android-0.1.8/`.

`npm test` passed with 4,488 engine snapshots. The standalone and Explode suites, nine packaging tests and twelve native tests passed. The native tests matched 3,104 embedded files to the frontend. The test executable reported a missing icon resource. Both packaged Windows executables passed their separate icon checks.

The local in-app browser rendered all four screens. See the [measurements and device checklist](tests/app/DEVICE_CHECKS.md#layout-and-input-in-019). The separate `npm run test:browser` run stopped before app startup when Chrome's GPU process exited with code `-1073741790`. Native installation, phone rotation, system Back, real-device upgrades and rollback still need testing.

```text
e8da1a57fcd102c81dd7773487b8528dd267bb11f95fdb8ee736dc85fd532716  StackItUp-0.1.9.exe
38f41fef6be623aadbcb17276dc4e129ccd726fe4a329dabb32214c443edf76c  StackItUp-Setup-0.1.9.exe
968f7a1e54c5ec1e0dec4f73c0d5945ce70d12cba18f2b1e332a74343418640c  DeviceChecks-arm64-debug.apk
40a89546f623b4e74174815ddfb01568003d01009266eee60d07b27b52cf5d33  StackItUp-arm64-debug.apk
```

## Build record for 17 December 2026

### Packaging and recovery in 0.1.8

All four local packages embed frontend `2e3cc4814ca09ef4`. The portable and installed Windows x64 builds passed checks for version, icons, storage mode, launch files and the complete catalog. The installer passed integrity and extracted payload checks. It uses current-user installation and disallows downgrades. Both Windows packages are unsigned. The separate WebView2 offline variant and Mac preview still require builds on suitable hosts.

Both Android ARM64 debug APKs use version code 1008 and the same certificate as the local 0.1.7 pair. Launch targets, catalog, native libraries, document and Bluetooth classes, 16 KiB ZIP alignment and signatures passed inspection. Temporary local Gradle settings for the existing debug key and generated Java constants were removed after packaging. The previous pair was verified and preserved under `src-tauri/target/preview/android-0.1.7/`.

`npm test`, the separate Explode and app suites, nine packaging tests and all twelve native tests passed. Native checks compared 3,096 embedded assets against the release. The Rust test executable still reported a missing icon resource. The packaged Windows EXEs passed icon checks. Chrome and Brave reported GPU process failure `-1073741790` during real-browser startup. Edge closed its debugging pipe. [Device upgrades and rollback](tests/app/DEVICE_CHECKS.md#upgrade-and-recovery-in-018), CI execution, [notice review and signing](docs/RELEASE.md#distribution-checks) are pending.

```text
a645091d0f9eb02f6084598473f49a509b74d38628a609c6a95e3a83f8e1e7ca  StackItUp-0.1.8.exe
eee7423f8f4a2ea7f6f8f8509e2d8db10ebf67dad2f7f2aee5fe42ddd6eb952a  StackItUp-Setup-0.1.8.exe
54ea0c29a57859117fd41d55745c8757ccc6d36b12e7a53a946c7b52db670796  StackItUp-arm64-debug.apk
a6068d3d3d96822a537550eb44bbd9e3aebb246051d98842484881c0ab304f65  DeviceChecks-arm64-debug.apk
```

### Files and cube input in 0.1.7

The portable Windows x64 game and both Android arm64 debug APKs embed frontend `2fda75f0aa833fe3`. All ten host tests passed, including comparison of 3,092 packaged assets against the release tree. The Rust test harness reported the same missing test executable icon as 0.1.6. The release EXE verified all six icon images, the portable data setting, the model transfer and smartcube modules, the bundled decoder license and the absence of diagnostic pages.

Both Android APKs use version code 1007 and the 0.1.6 debug certificate. Checks covered the two launch targets, native library, activity, document and Bluetooth classes, full catalog, permissions, signature and 16 KiB alignment. The local build reused the verified frontend and temporary Gradle settings for the existing debug key and generated Java constants. Those settings have been removed. The previous APKs are preserved in `src-tauri/target/preview/android-0.1.6/`.

The [device checklist](tests/app/DEVICE_CHECKS.md#files-and-cube-input-in-017) separates replay and simulated file tests from the pending hardware checks. The real-browser test stopped during graphics initialization in Chrome, Edge and Brave. Each browser reported a GPU process failure with exit code `-1073741790`.

```text
d53a364a4c834a967f5b6956911e984807d138988649fe5a38441ffcb4861f30  StackItUp-0.1.7.exe
d42b6b5badcc28585546df432dc9238957f302358a9da804470c111f6dc6195a  StackItUp-arm64-debug.apk
dfe2f2b320be0a90d055697298943fd106aadec7c07694e88901d485a3a18a33  DeviceChecks-arm64-debug.apk
```

## Build record for 16 December 2026

### Device performance in 0.1.6

The Windows portable game and both Android arm64 debug builds use frontend `1fea8758ae687185`. All seven native tests passed. The harness compared 3,086 assets and checked host memory sampling on Windows. The harness reported a missing icon resource in its own test executable. The release executable contains all six icon images, the portable data setting, the benchmark and the Windows sampling code.

Android version code 1006 uses the same debug certificate as 0.1.5. The local build reused the verified frontend. Temporary Gradle settings selected the existing key and limited the generated Java constants to JDK core classes. Those settings were removed. Both APKs passed the entry point, catalog, performance sampler, signature and 16 KiB alignment checks. The previous packages are archived under `src-tauri/target/preview/android-0.1.5/`.

The [device sheet](tests/app/DEVICE_CHECKS.md#device-performance-in-016) distinguishes simulated checks from the outstanding installed-device measurements.

```text
9d91e6ac9e7a5c82b0ae92c05f054e48a32334c05fca35b7cae15dc2fbfcb920  StackItUp-0.1.6.exe
59b1e73c764f8e025f1bae6d682c3eeb0af9db035ff5b73ef0a43d266819eedf  StackItUp-arm64-debug.apk
c84c6caff142ec1bbff50a80226f27b2596a4b6982efa25db6ac31e92309a8d1  DeviceChecks-arm64-debug.apk
```

### Native profiles in 0.1.5

The Windows x64 portable game and both Android arm64 debug builds use frontend `0d02a0a01718396c`. The five native tests passed, including a comparison of 3,066 embedded assets. The test executable reported a missing icon resource. Inspection of the portable release confirmed all six icon images, the data folder override and the game entry point. The APKs passed payload, launch configuration, 16 KiB alignment and signature checks. Both use Android version code 1005 and the local 0.1.4 signing certificate. The prior Android pair is preserved under `src-tauri/target/preview/android-0.1.4/`.

Packaging reused the verified frontend and a short local toolchain path. A temporary Gradle setup selected the existing debug key and compiled the generated Java constants against JDK core classes. It was removed after each build. The [device sheet](tests/app/DEVICE_CHECKS.md#native-profiles-in-015) records the browser startup failures and pending on-device upgrade, file transfer and recovery checks.

```text
36935a25c2aff81b018f3db01ca61b2fe52e0d7be82e76d037365eef8a3d5a70  StackItUp-0.1.5.exe
95793402e29aaeb8797809381517891876ac95ec65c4111edd6b01a1cd1ef202  StackItUp-arm64-debug.apk
ff62becb4852b9e1334c2e81d4c2de58bf3f059d8758ad35104590a4f091e70e  DeviceChecks-arm64-debug.apk
```

### Packing recovery in 0.1.4

The Windows portable game and both Android ARM64 debug APKs use frontend `35f73a7607d1f951`. The native tests compared 3,050 assets with the built release. The test harness warned about a missing window icon resource. All six icon sizes and the portable data folder setting were verified separately in the Windows release executable. Both APKs passed the entry-page, payload, alignment and signature checks. Android reports version code 1004. The signing certificate matches the local 0.1.3 preview.

The local build used a short path and reused the verified frontend. A temporary Gradle configuration applied only during packaging selected the existing local debug key and compiled the generated Java build constants against the JDK core classes. The project's Gradle configuration is unchanged. The [device sheet](tests/app/DEVICE_CHECKS.md#packing-recovery-in-014) separates the automated recovery tests from the pending device and browser checks.

```text
4594485eb54c44c4fa3ae41458f87759aaf31cfbda60e8c51b81867fe3ff9dd4  StackItUp-0.1.4.exe
fc348a7754014cb599dcb0836b3ca74a5ba049868195975b3707a2c531ead13e  StackItUp-arm64-debug.apk
79d160896fe437d97f6ec3ee40b64d18d610b7db9fc16f03f3eea3b5d511643f  DeviceChecks-arm64-debug.apk
```

### Free Placement recovery in 0.1.3

The Windows portable game and both ARM64 debug APKs use frontend `14dc06a6f7bc9404`. The Windows game contains the portable data folder setting and six icon sizes. Both APKs report version code 1003 and match the 0.1.2 signing certificate. Their entry pages, release assets, native architecture, alignment and signatures passed verification.

All 97 commands in `npm test` passed, including 103 Rust tests. The Explode suite, app checks and both native tests passed. The native test host checked 3,044 embedded files and reported the test-only icon warning seen in earlier builds. A separate stress run restored 2,139 positions across 130 games. See the [recovery checks](tests/app/DEVICE_CHECKS.md#free-placement-in-013) for the automated coverage and remaining device tests.

The local runner required a short path for the web build. Both native builds reused that verified release. Temporary Gradle settings limited Java compilation to the two generated `BuildConfig.java` files with the JDK core classes and selected the existing local debug key. The project keeps its normal build configuration. Chrome, Brave and Edge stopped during GPU startup in this environment with exit code `-1073741790`. Full browser automation and physical restart checks remain open for 0.1.3.

```text
4f9a1e7aadb4bbb9b71ede85cd25671f28d7406af668dc7c99654f163fe6b66f  StackItUp-0.1.3.exe
c20bf20b431270b63388d475464453e8a86a647eb7e6d962a881ce013fbd3a6f  StackItUp-arm64-debug.apk
e190e7699f2225d4cf52a6bc07443a7e8daae65800bfba705eb6eab620700d26  DeviceChecks-arm64-debug.apk
```

### Cube logo in 0.1.2

Version 0.1.2 uses [one cube illustration](src-tauri/app-icon.svg) based on family 2570, line 1597286. The title-bar button, startup card, diagnostic page and launcher icons share this artwork. The [icon generator](tools/generate-app-icons.mjs) creates a smaller foreground for Android's adaptive masks.

The Windows portable preview and both ARM64 APKs embed frontend `1c62f4051b9deaba`. The six icon sizes embedded in the Windows executable matched the generated ICO. All 15 launcher PNGs in each APK matched the Android resources. The adaptive artwork fit within a centered 66-unit circle on a 108-unit canvas across all five densities. Both APKs use version code 1002, passed signature and alignment checks and retain the previous debug certificate. The local build used the temporary Gradle settings described in the 14 December record.

The top-bar, release path, frontend, Explorer, Explode, app and native tests passed. The local server returned the expected SVG bytes and content type. Browser automation stopped at GPU startup in Brave and Chrome. Visual checks of the installed launcher and header remain on the [phone checklist](tests/app/DEVICE_CHECKS.md#check-the-012-logo).

```text
44349b29ec653c966ec6c5be283c0ce0a220dce04c24655b05bf201959f9f6d4  StackItUp-0.1.2.exe
4e263af0dd7acdc75f941068641ba4cc7f94f09df43b4dd3ba94df94a53abb44  StackItUp-arm64-debug.apk
cb8633823a869eb655fffbd0379e72f1b573398f640fad58901066551ef2e0f3  DeviceChecks-arm64-debug.apk
```

## Build record for 15 December 2026

The [phone diagnostics](tests/app/DEVICE_CHECKS.md#android-phone) and general mobile test passed on the original 0.1.0 build. Optional shader comparisons are deferred. The [device sheet](tests/app/DEVICE_CHECKS.md) separates these results from the pending 0.1.1 interruption and upgrade checks.

Both ARM64 previews now report version 0.1.1 (1001) with frontend `d421b1c0428ecf80`. Both passed signature, alignment, entry page, embedded asset and checksum checks. The game and diagnostic APKs share the original local debug certificate. The build used the same temporary Gradle workarounds described in the 14 December record. No local signing settings are checked in.

The unsigned Windows x64 portable game uses the same frontend. The version resource reports 0.1.1. The copy in the preview folder matches the release binary and contains all six icon resources. The installer and Windows diagnostic build are unchanged.

All 96 commands in `npm test` passed, including 102 Rust tests. The separate app checks, Explode, controller and frontend smoke tests and both native tests passed. Only the Rust test executable reported a missing icon. The [interactive browser checks](tests/app/DEVICE_CHECKS.md#browser-checks-for-011) covered all four modes and recovery after a screen switch. The complete headless browser suite remains unverified on this build.

```text
43d5f8d2dbecbeefaee3a40e2ae0924555d2d6f9166cbabff9615dc380fbdee1  StackItUp-0.1.1.exe
```

## Build record for 14 December 2026

- Parent web revision `04a5fe307317ef6ac1fd1711daad73fcc3b2c11f`. The independent import has 106 commits and no remote. No changes were made to the sibling checkout during the import or build.
- Web reference `3ecc191dd1a87c01`. Standalone frontend `33f523835738eabe` uses external startup handlers compatible with the content security policy, UTF-8 punctuation in Explorer and the queue, and [responsive Explorer controls](docs/EXPLORER.md#read-a-packing).
- Dataset `tetracubes-v2` from [source.json](data/source.json). Archive SHA-256 `899b0f965c60c06279d2b92ecefc6cf2410f9211a4ba3e8b143d3f35ed0de6e4`. The index and 2,605 family files cover 1,871,891 packings.
- App `0.1.0`, identifier `io.github.jazzerthighs.stackitup`. Node 25.3.0, Rust 1.91.1, Tauri CLI 2.12.6, API 2.12.5, host 2.12.7 and tauri-build 2.7.6. CI targets Node 22.
- The restricted build environment needed temporary local dependency caches and a Node file reader for esbuild to open the installed Bluetooth dependencies. The generated Bluetooth bundle matched the web reference. The workaround is outside this checkout. A clean-host run of the documented commands remains open.

### Verification

| Check | Result |
| --- | --- |
| Browser baseline | The Wasm engine, smartcube bundle and all 2,606 gzip files matched the web release byte for byte. |
| Automated tests | All 96 commands in `npm test` passed, including 102 Rust tests. The standalone Explode suite and `npm run test:app` also passed. The asset check rejects malformed UTF-8, validates each compressed file and checks decoded sizes. |
| Failure handling | Retry and Dismiss worked after a simulated failed app import. With family 310 corrupted in memory, the worker rejected its checksum and still loaded line 50152. |
| Interactive browser | [Browser results by build](tests/app/DEVICE_CHECKS.md#browser-evidence-from-14-december-2026) include the earlier diagnostic page and the current four-screen recovery test. On the current frontend, two damaged responses triggered recovery, retry opened Solver, and a reload immediately after Hold recovered the T. |
| Native tests | Both tests passed. The host found 3,028 packaged files. It compared the bytes of non-HTML files and checked entry scripts in HTML because Tauri injects its policy. The Rust test executable warned about a missing icon resource. The portable game and diagnostic executables both contain the icon group and six icon resources. |
| Portable Windows game | **[Passed in a normal Windows session](tests/app/DEVICE_CHECKS.md#windows-portable-game).** The user launched the game offline, confirmed all four modes worked and recovered the held piece in Stack It Up after closing and reopening the game. Repeat with a fresh installed profile. |
| Windows diagnostics | **[All three packaged checks passed](tests/app/DEVICE_CHECKS.md#windows-packaged-diagnostics)** on WebView2 158. The restricted runner logged nine GPU process exits with code `-1073741790`. No graphics overrides are shipped. |
| Full browser automation | **Passed in Windows Command Prompt.** The user supplied the complete `npm.cmd run test:browser` output, including layout and WebGL recovery. Chrome and Brave launched by the restricted runner exited with `-1073741790`. See the [browser and hardware comparison](tests/app/DEVICE_CHECKS.md#windows-browser-comparison). |
| Android | Built both ARM64 APKs locally with Gradle 9.6.1. Each reports version 0.1.0 (1000), minimum API 24 and target API 37. Both passed APK v2 signature and ZIP alignment checks. The two native hosts differ, use 16 KiB ELF segment alignment and contain the expected Wasm, worker and 2,606 catalog keys. The manual workflow passed YAML and shell syntax checks. |
| Hardware | Phone startup, lifecycle, smartcube, GPU performance, release signing and installed upgrade checks remain open. The restricted Windows runner could not start the ADB server. |

For this run, the Windows runner denied Java access while closing dependency archives and locking the default debug key. Temporary Gradle settings compiled only the generated `BuildConfig.java` files against the JDK core classes and selected an explicit copy of the local debug key. The Android project uses the standard toolchain and signing configuration. Repeat the build on a clean host before distribution.

## Preview checksums

The 14 December 2026 Windows previews are unsigned. 7-Zip tested the NSIS archive. The extracted executable matched the normal Windows release except for Tauri's three-byte NSIS bundle marker. These checksums describe this Windows build only. The Android preview folder has its own `SHA256SUMS`.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `StackItUp.exe` | 34,251,776 | `a7aa4318e79b80d6fa7d69605cec84ae185f8b2084eafa5681e4927ebd649f49` |
| `StackItUp-Setup.exe` | 27,389,497 | `3200d3f73883f43a2e9a48441f32b329d00d382ed517a37ea4e3eca084d4c2a0` |
| `DeviceChecks.exe` | 37,647,360 | `fbb8c3947eea6ca3d7e5cc40572b5d338e01897850dcf95b67ebc41385b6d4eb` |
