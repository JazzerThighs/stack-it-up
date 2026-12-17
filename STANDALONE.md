# Stack It Up standalone

Use `stack-it-up-app` for all new work. Each installed app bundles the four screens, Wasm engine, workers and catalog from this checkout. Local browser tests and the [validation workflow](.github/workflows/validate-app.yml) can run independently of the legacy site. The [implementation plan](docs/STANDALONE_APP_PLAN.md) tracks platform support and the [website transition](docs/STANDALONE_APP_PLAN.md#retiring-the-website).

| Target | Current status | Next check |
| --- | --- | --- |
| Windows x64 | Portable preview available | [Test packing recovery](tests/app/DEVICE_CHECKS.md#packing-recovery-in-014) and verify the installed profile separately |
| macOS | Primary desktop target, first bundle pending | [Run a packaged build on a Mac](#macos) |
| Android arm64 | Debug APK available | [Update the phone preview](#update-the-phone-preview) |
| iOS | Later phase | Test on an iPhone when that phase begins |

## Try the Windows preview

These unsigned x64 builds require Microsoft Edge WebView2. The portable build is the quickest way to try the game without installing it. Keep it in a writable folder. The copies below are local build outputs under `src-tauri/target/preview/` and are excluded from Git.

| File | Use |
| --- | --- |
| `StackItUp-0.1.4.exe` | Current portable game with Family Explorer and Solver recovery. Close earlier copies before launching. The builds share `StackItUpData` when kept side by side. |
| `StackItUp-0.1.3.exe` | Earlier portable game with Free Placement recovery. |
| `StackItUp-0.1.2.exe` | Earlier portable game with the family 2570 cube logo. |
| `StackItUp-0.1.1.exe` | Earlier portable build with pause, resume and Escape handling. |
| `StackItUp.exe` | Original 0.1.0 portable game. The portable profile lives in `StackItUpData` next to the executable. Keep that folder to keep its data. |
| `diagnostics/DeviceChecks.exe` | Run the 0.1.0 device checks in a separate folder, then choose **Open the game**. This debug build uses its own portable profile. |
| `StackItUp-Setup.exe` | Original 0.1.0 current-user NSIS installer with normal application storage. The installer may need a connection to obtain WebView2 on a machine that lacks it. |

The portable, installed and browser profiles are separate. Use **Share / load state** to move a Stack It Up game. Native smartcube transport, native save and share dialogs and full OS-level recovery remain open. The cube logo opens the QR dialog with links to the legacy site and repository.

## Opening and recovering a session

- **Starting screen.** A fresh install opens Family Explorer. The installed app remembers the last screen that opened successfully when local storage is available. Browser launches keep their existing default. Direct screen links take priority over a stored selection.
- **Stack It Up.** Accepted commands save before their animations. Undo saves immediately. A restart restores the game with a fresh Undo history.
- **Free Placement.** Starting with 0.1.3, reopening restores the board, snapped piece, Hold, previews, counters, rules and randomizer. Earlier builds saved only preferences for this mode. A placement saves the complete outcome before any clear animation. If a save fails, the status under the controls warns you. The next action or pause retries a failed write.
- **Family Explorer and Solver.** Starting with 0.1.4, the app saves separate working positions, cameras, filters and bounded Undo histories. Family retains the locked starter, Reset position and Explode constraints. Solver retains both endpoints, the visible tab and smartcube turn destination. A completed Explode command saves as one action. See [packing recovery](docs/EXPLORER.md#resume-a-packing) for limits and save warnings.
- **Interruptions.** Leaving the app cancels an unfinished drag and stops Demo and Solver playback. On return the current view redraws. Restart automated playback manually. A process restart still follows the save rules above.
- **Back and Escape.** Cancel a gesture or step out of the current menu. In Settings, clear a search first, then return one page at a time. With nothing to dismiss, Back falls through to the Android host.
- **Packing data.** If Explorer or Solver cannot open its local data, choose **Retry loading packings** or open either game. Retry returns to the requested mode. Repeated integrity failures may require replacing the app files. Preserve the player profile.
- **Graphics.** Stack It Up waits until first use to create its two game views. Switching away stops its queue analysis. These changes reduce work during Explorer startup. Device memory and frame times still need measurement.

## Build from source

The commands below cover the Windows development machine. The [Mac build](#macos) has its own validation steps.

Use Node.js 22 or newer, npm, 7-Zip, Rust with the MSVC toolchain, Visual Studio C++ build tools, a Windows SDK and WebView2. See [Windows prerequisites](https://v2.tauri.app/start/prerequisites/) and [the development guide](docs/DEVELOPMENT.md). Start in this checkout. Dependency installation and the first native build may need network access. Use the project-local Tauri CLI.

Run the commands in order, stopping on failure. All builders share `dist/`. The engine workspace uses the root `Cargo.lock`. Native dependencies are pinned separately in [src-tauri/Cargo.lock](src-tauri/Cargo.lock).

```powershell
rustup target add wasm32-unknown-unknown
npm.cmd ci --ignore-scripts
npm.cmd run app:icons
node tools/check-conflicts.mjs
npm.cmd test
node tests/explorer-explode.mjs
npm.cmd run test:app
cargo test --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol
```

The last command checks local navigation and the files exposed by Tauri's embedded asset provider. Run `npm.cmd run test:browser` separately on a Windows host with a working Chromium graphics process. [Device acceptance](tests/app/DEVICE_CHECKS.md) also requires the packaged app.

### Choose one Windows build

| PowerShell command | Output or behavior |
| --- | --- |
| `npm.cmd run app:dev` | Build the frontend and launch the development window. Restart after frontend changes. |
| `npm.cmd run app:build -- --debug` | Game at `src-tauri/target/debug/stack-it-up-app.exe` using normal storage |
| `npm.cmd run app:build` | Release at `src-tauri/target/release/stack-it-up-app.exe` using normal storage |
| `npm.cmd run app:portable` | Same release path with the [portable data override](src-tauri/portable.json) |
| `npm.cmd run app:portable -- --debug --config src-tauri/probe.json` | Same debug path with the diagnostic page and portable storage |
| `npm.cmd run app:installer` | Release plus an unsigned current-user setup executable in `src-tauri/target/release/bundle/nsis/` |

Copy each executable to its own folder before switching variants. A later build with the same profile replaces the binary. The [host](src-tauri/tauri.conf.json) embeds the verified `dist/` tree. A player needs no Node installation or development server. The diagnostic page runs only when [the probe configuration](src-tauri/probe.json) is supplied. A regular build restores the game entry page and removes the staged diagnostics.

## macOS

The first Mac bundle is planned. The current `app:build` script in [package.json](package.json) passes `--no-bundle`, and [the base configuration](src-tauri/tauri.conf.json) disables bundling. A successful compile alone does not produce the planned `.app` preview.

1. On a Mac, start from a clean checkout and run [the shared checks](docs/DEVELOPMENT.md#build-from-a-checkout). Confirm the archive extractor, Rust/Wasm target and local CLI work with that host's toolchain.
2. Prepare a macOS bundle configuration and icon from the [source artwork](src-tauri/app-icon.svg). Reuse the shared `dist/` build. Package the [diagnostic entry](src-tauri/probe.json) first and the regular game second, keeping each output separate.
3. Run the [Mac checklist](tests/app/DEVICE_CHECKS.md#macos) on the packaged apps. Record which architectures have passed before choosing a release package.

## Android arm64

### Update the phone preview

For the [0.1.4 packing recovery update](tests/app/DEVICE_CHECKS.md#packing-recovery-in-014), copy just `src-tauri/target/preview/android/StackItUp-arm64-debug.apk`. Install it over the earlier local preview to keep existing saves. Leave the installation and its data intact if Android reports a signing conflict. Keep `SHA256SUMS` on the computer for optional verification. The preview folder also contains archives for 0.1.0 through 0.1.3.

### Build the two previews

From Command Prompt in this checkout, run the following commands in order. The [Windows helper](tools/android-preview.cmd) selects the tools in the ignored `.android-local` folder for this process. It leaves system settings alone. A fresh clone needs the prerequisites below.

```bat
tools\android-preview.cmd
explorer.exe src-tauri\target\preview\android
```

The [preview builder](tools/android-preview.py) builds Device Checks first and the game last. It checks the launch page, embedded asset names, native architecture, APK alignment and signing certificate before copying both files and `SHA256SUMS` to the preview folder. The last build leaves the normal game in `dist/`. The two APKs have the same application ID and replace each other. Use the [phone checklist](tests/app/DEVICE_CHECKS.md#android-phone) to test them in order.

### Set up a fresh checkout

Complete the shared setup above. Install Python 3, a JDK and the [Android prerequisites](https://v2.tauri.app/start/prerequisites/#android). Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` to the JDK, SDK and versioned NDK directories. The Windows build used JDK 25, Android platforms 36 and 37.0, Build Tools 36.0.0, Platform Tools 37.0.3 and NDK r29 (29.0.14206865). The [Gradle project](src-tauri/gen/android/) includes the application activity, resources and wrapper. Preserve its changes when updating Tauri.

```powershell
rustup target add aarch64-linux-android wasm32-unknown-unknown
python tools/android-preview.py
```

For a single build with the environment already configured, use `npm.cmd run app:android` for the game or append `-- --config src-tauri/probe.json` for diagnostics. Gradle reuses its output under `src-tauri/gen/android/app/build/outputs/apk/`. Keep local SDK paths, signing keys and build products out of Git. Keep the local debug key to allow updates on the same test device.

### Manual Android preview job

Once this checkout is on a GitHub repository with Actions enabled, select **Android arm64 preview** and **Run workflow**. The [workflow](.github/workflows/android-preview.yml) runs only on request. It selects Java 17 and the hosted Android tools, prepares both Rust targets and runs the same Python builder on one runner.

The [APK check](tests/app/check-apk.py) verifies the ZIP contents, Android manifest, bytecode and arm64 native host. The job also verifies each debug signature, rejects identical output files and records SHA-256 hashes. A successful run retains the `stack-it-up-android-arm64-debug` artifact for seven days with `StackItUp-arm64-debug.apk`, `DeviceChecks-arm64-debug.apk` and `SHA256SUMS`. Both variants use the same job's debug key. A later job may use a different key. Keep preview installs separate from any data you need to preserve.

This local checkout has no remote. No Actions dispatch, Android installation or store publication has occurred.

## Build record for 16 December 2026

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
