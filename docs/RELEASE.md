# Stack It Up preview builds and recovery

Use this guide with [standalone setup](../STANDALONE.md) and the [device checklist](../tests/app/DEVICE_CHECKS.md#upgrade-and-recovery-in-018). The local packages are test builds. No app store or public release is configured.

## Updating a device

**First save an external copy.** In 0.1.5 or later choose **Settings → Backup & restore → Create backup → Save JSON**. Save outside the application folder. Open that file in the dialog and choose **Preview restore** to check the modes and preferences. Close the app completely. Keep the previous build and this matching backup together.

| Target | Update | Current limits |
| --- | --- | --- |
| Windows x64 portable | Keep `StackItUp-0.1.11.exe` beside the same writable `StackItUpData` folder. Copy that whole folder elsewhere while the app is closed. | Unsigned. Requires an installed WebView2 runtime. |
| Windows x64 installed | Run `StackItUp-Setup-0.1.11.exe` under the same Windows account as the previous installation. | Unsigned, current user only. The normal setup can download WebView2 when it is missing. An installed profile is separate from portable storage. Transfer it using the JSON file. |
| Android arm64 | Install `android/StackItUp-arm64-debug.apk` over the local preview. With an authorized test device, the equivalent is `adb install -r src-tauri/target/preview/android/StackItUp-arm64-debug.apk`. | Debug signed. The local 0.1.7 through 0.1.12 certificates match. If Android refuses the update, keep the app and data intact. Check the installed version and signer. A CI build can have a different key. |
| macOS | A build on a Mac produces a ZIP for the host CPU. Use the same account and bundle identifier for an update. | First build and device check pending. No distribution signature, notarization or declared OS support yet. |
| iOS | Planned later. | No test build. |

Use **Stack It Up** for ordinary play. The Device Checks APK shares its Android app identity, so installing one replaces the other. On the first offline launch, tap the cube beside the title to see the app version and frontend build. Check the last screen, preferences, Hold and queue in both games, Family Explorer and both Solver endpoints. See the [Android save fix](../STANDALONE.md#android-saves-in-0112) and [Windows build record](../STANDALONE.md#smartcube-input-in-0111).

## Recovering a position

Starting with 0.1.8 the native host checks the previous save before opening it with a newer version. It keeps an independent copy of the last valid profile for this upgrade. Fresh profiles and first-time imports from browser storage have no previous native save.

1. Save the current positions to a separate JSON file first if you may need them later.
2. Choose **Settings → Backup & restore → Before update** when available. This reads the protected copy and prepares a normal backup in the dialog. **Save JSON** keeps a portable copy. You can also use **Open file** with your earlier export.
3. Select **Preview restore**. Review the listed modes and preferences. The date on a newly exported file is the export time.
4. Select **Restore and restart** only when ready. This replaces preferences and the listed positions. Modes absent from the backup stay in place. Check the result after restarting.

An unrecognized newer writer, unsupported format or failed upgrade copy blocks writes. Preserve the original files. Close other instances, check available disk space and reopen the same or a newer compatible build. A valid previous save generation can recover an interrupted write. The protected copy lives in the app profile and can be lost on uninstall or data clearing. Keep an external JSON backup.

**Testing a rollback.** Use a disposable profile. For Windows portable, use a separate folder containing the old EXE and its own pre-update copy of `StackItUpData`. A second option for 0.1.5 and later is a fresh profile in the old build and the matching external JSON. Older binaries including 0.1.7 predate the writer check and can overwrite newer data if pointed at it. The new Windows installer disallows downgrades. Use a separate user or VM for installed rollback testing. On Android use a separate test device or emulator with the earlier APK and its matching backup. Do not clear a live installation to force an older APK onto it.

## Building a preview

Use Python 3.11 or later, [development prerequisites](DEVELOPMENT.md#build-from-a-checkout) and the target SDK. Install the locked dependencies, then run `npm run app:icons`. Keep the three-part version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and the native lockfile in sync. Advance both the version and Android version code for an update. Retain the same application identifier and local test key.

Run one builder at a time. Each one builds and verifies the frontend first. Use `--reuse-frontend` only immediately after a successful build of this checkout. It checks the generated files again but cannot infer whether an input changed afterward.

| Host | Command from repository root | Output under `src-tauri/target/preview/` |
| --- | --- | --- |
| Windows x64 | `npm.cmd run package:windows` | Portable EXE, NSIS setup, notices and a versioned JSON manifest |
| Windows x64 | `npm.cmd run package:windows:offline` | Separate `-offline` installer and manifest. Preparing the installer requires the WebView2 offline runtime, which may need downloading at build time. |
| Android SDK | `python tools/android-preview.py` or `tools\android-preview.cmd` on this Windows machine | Game and diagnostic APKs in `android/`, `SHA256SUMS`, native notices and `release.json` |
| Mac | `npm run package:macos` | Architecture-specific ZIP of the local game bundle, notices and JSON manifest |

The Windows checks inspect the executable, icons, portable setting and installer script, extract the installed payload and compare it with the installed build. The Android builder checks identity, version, certificate, ABI, alignment, game and diagnostic entry points. It verifies the current pair and archives the previous version in a sibling folder such as `android-0.1.7/` before replacing it. A rebuild of the same version updates the current files. Conflicting archives, damaged pairs, certificate changes and downgrades stop the update. Those archives contain builds only. Player saves live on the device.

For each build the manifest records the target, application ID, version, frontend digest, lockfile hashes, output sizes, SHA-256 hashes and signing status. Verify the files after copying them with the corresponding manifest. Use the matching filename for another version or architecture.

```powershell
python tests/app/test_packages.py
python tools/preview.py src-tauri/target/preview/StackItUp-0.1.11-windows-x64.json
python tools/preview.py src-tauri/target/preview/android/release.json
```

These checks detect changed files relative to a trusted manifest. The versioned frontend is content-addressed. Native toolchains, timestamps and debug keys can change package hashes between builds.

## Distribution checks

- Run [validation](DEVELOPMENT.md) and keep the [device results](../tests/app/DEVICE_CHECKS.md) for each target. Require an offline first launch, functioning workers and graphics, exported files reopened, an upgrade and a recovery exercise. Check the offline installer on a clean Windows system without WebView2 before offering it.
- The [desktop](../.github/workflows/desktop-preview.yml) and [Android](../.github/workflows/android-preview.yml) workflows run on manual dispatch. The desktop job offers an optional Windows build with WebView2 included. Both jobs retain test artifacts for seven days. Keep release signing material outside Git and these jobs.
- Review the in-app **Software licenses & design credits**, the native inventory and every `nativeNoticesToReview` entry. Check Android Gradle dependencies, platform runtimes and redistribution terms separately. The inventory lists available license files and metadata, and some dependencies need further review.
- For distribution, select a durable signing identity and channel for each target. Sign the installed Windows executable and installer, verify both signatures and retest the signed package. Use a release-mode Android build with a retained release key for direct testing. Preserve debug saves by external backup before switching identities. A Play bundle is only needed for a selected Play track. Confirm Mac signing and notarization on the target architecture. Regenerate hashes after signing and keep the exact previous release with its recovery instructions.
