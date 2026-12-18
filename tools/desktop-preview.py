"""Build and inspect a local Windows x64 preview or a macOS app for the host Mac."""
import argparse
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from preview import (IDENTIFIER, NATIVE, NPM, OUTPUT, ROOT, VERSION, build_config,
                     check_embedded, manifest, prepare, publish, run, verify_manifest)

RELEASE = NATIVE / "target/release"
EXE = RELEASE / "stack-it-up-app.exe"


def check_windows(image, build, portable):
    if image[:2] != b"MZ":
        raise ValueError("Missing Windows executable")
    start, = struct.unpack_from("<I", image, 60)
    if image[start:start+6] != b"PE\0\0\x64\x86":
        raise ValueError("Expected Windows x64")
    if (VERSION + "\0").encode("utf-16-le") not in image:
        raise ValueError("Wrong product version")
    if (b"StackItUpData" in image) != portable:
        raise ValueError("Portable profile setting mismatch")
    ico = (NATIVE / "icons/icon.ico").read_bytes()
    count, = struct.unpack_from("<H", ico, 4)
    if not count:
        raise ValueError("Missing app icon")
    for i in range(count):
        size, offset = struct.unpack_from("<II", ico, 14 + 16*i)
        if not size or ico[offset:offset+size] not in image:
            raise ValueError("Missing Windows icon size")
    check_embedded(image, build)


def check_installer(setup, build, offline):
    archiver = os.getenv("SEVEN_ZIP") or shutil.which("7z") or r"C:\Program Files\7-Zip\7z.exe"
    rules = (RELEASE / "nsis/x64/installer.nsi").read_text("utf8")
    options = dict(re.findall(r'^!define (\w+) "([^"]*)"', rules, re.MULTILINE))
    for key, required in {"VERSION": VERSION, "ARCH": "x64", "INSTALLMODE": "currentUser",
                          "BUNDLEID": IDENTIFIER, "ALLOWDOWNGRADES": "false",
                          "INSTALLWEBVIEW2MODE": "offlineInstaller" if offline else "downloadBootstrapper"}.items():
        if options.get(key) != required:
            raise ValueError(f"Unexpected {key} in installer")
    run(archiver, "t", setup, capture=True)
    payload = subprocess.check_output([archiver, "x", "-so", setup, EXE.name], cwd=ROOT)
    check_windows(payload, build, False)
    # Tauri records the NSIS bundle type while packaging the installed exe.
    original = EXE.read_bytes()
    if payload != original:
        pos = next((i for i, (a, b) in enumerate(zip(original, payload)) if a != b), -1)
        if (pos < 0 or not original[:pos].endswith(b"__TAURI_BUNDLE_TYPE_VAR_")
                or original[pos:pos+3] != b"UNK" or payload[pos:pos+3] != b"NSS"
                or original[pos+3:] != payload[pos+3:]):
            raise ValueError("Installer payload differs from the verified executable")
    if offline and not re.search(r"WebView2.*\.exe", run(archiver, "l", setup, capture=True), re.I):
        raise ValueError("Missing offline WebView2 runtime")


def windows(folder, build, offline):
    config = build_config(folder)
    files = []
    if not offline:
        run(NPM, "run", "app:portable", "--", "--ci", "--config", config)
        check_windows(EXE.read_bytes(), build, True)
        portable = folder / f"StackItUp-{VERSION}.exe"
        shutil.copyfile(EXE, portable)
        files.append(portable)
    options = ["--config", "src-tauri/windows-offline.json"] if offline else []
    run(NPM, "run", "app:installer", "--", "--ci", *options, "--config", config)
    installer = RELEASE / "bundle/nsis" / f"Stack It Up_{VERSION}_x64-setup.exe"
    check_installer(installer, build, offline)
    suffix = "-offline" if offline else ""
    setup = folder / f"StackItUp-Setup-{VERSION}{suffix}.exe"
    shutil.copyfile(installer, setup)
    files.append(setup)
    release = manifest(folder, f"StackItUp-{VERSION}-windows-x64{suffix}.json",
                       "x86_64-pc-windows-msvc", build, files, signing="unsigned",
                       webview2="included" if offline else "download if missing")
    return release, files


def macos(folder, build):
    config = build_config(folder, bundle={"active": True, "targets": ["app"],
                                          "icon": ["icons/icon.icns", "icons/icon.png"]})
    run(NPM, "run", "tauri", "--", "build", "--ci", "--no-sign", "--config", config)
    bundle = RELEASE / "bundle/macos/Stack It Up.app"
    app = bundle / "Contents"
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if info["CFBundleIdentifier"] != IDENTIFIER or info["CFBundleShortVersionString"] != VERSION:
        raise ValueError("Incorrect bundle identity")
    icon = app / "Resources" / info["CFBundleIconFile"]
    if icon.with_suffix(".icns").read_bytes() != (NATIVE / "icons/icon.icns").read_bytes():
        raise ValueError("Incorrect macOS icon")
    binary = app / "MacOS" / info["CFBundleExecutable"]
    check_embedded(binary.read_bytes(), build)
    arch = run("lipo", "-archs", binary, capture=True)
    target = {"arm64": "aarch64", "x86_64": "x86_64"}[arch] + "-apple-darwin"
    archive = folder / f"StackItUp-{VERSION}-macos-{arch}.zip"
    run("ditto", "-c", "-k", "--keepParent", bundle, archive)
    run("unzip", "-tq", archive)
    files = [archive]
    release = manifest(folder, f"StackItUp-{VERSION}-macos-{arch}.json", target, build,
                       files, signing="local only, no distribution signature or notarization")
    return release, files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-frontend", action="store_true", help="Use a just-tested build of this version")
    parser.add_argument("--offline", action="store_true", help="Windows only. Bundle the WebView2 runtime")
    args = parser.parse_args()
    if sys.platform not in ("win32", "darwin") or (args.offline and sys.platform != "win32"):
        parser.error("Use Windows x64 or macOS on the target architecture")
    if sys.platform == "win32" and platform.machine().upper() not in ("AMD64", "X86_64"):
        parser.error("Run on x64 Windows")
    build = prepare(args.reuse_frontend)
    OUTPUT.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
        folder = Path(temp)
        release, files = (windows(folder, build, args.offline) if sys.platform == "win32"
                          else macos(folder, build))
        verify_manifest(release)
        publish(files, OUTPUT)
        info = verify_manifest(OUTPUT / release.name)
        print("Verified", VERSION, build, *info["files"], sep="\n")


if __name__ == "__main__":
    main()
