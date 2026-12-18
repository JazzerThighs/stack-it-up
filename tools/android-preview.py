"""Build and verify both arm64 previews before replacing the previous pair."""
import argparse
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
from preview import (DIST, IDENTIFIER, NPM, OUTPUT, ROOT, VERSION, build_config, frontend,
                     manifest, prepare, publish, run, sha, verify_manifest)

CURRENT = OUTPUT / "android"
APK_DIR = Path("src-tauri/gen/android/app/build/outputs/apk")
GAME = "StackItUp-arm64-debug.apk"
PROBE = "DeviceChecks-arm64-debug.apk"


def inspect(apk, tools):
    signer = tools / ("apksigner.bat" if os.name == "nt" else "apksigner")
    align = tools / ("zipalign.exe" if os.name == "nt" else "zipalign")
    aapt = tools / ("aapt.exe" if os.name == "nt" else "aapt")
    run(align, "-c", "-P", "16", "4", apk)
    report = run(signer, "verify", "--verbose", "--print-certs", apk, capture=True)
    digest = re.findall(r"Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})", report)
    badge = run(aapt, "dump", "badging", apk, capture=True)
    identity = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='(\d+\.\d+\.\d+)'", badge, re.M)
    if len(digest) != 1 or not identity or identity[1] != IDENTIFIER:
        raise ValueError("Unexpected package name, version or signing certificate")
    return identity[3], int(identity[2]), digest[0].lower()


def check_upgrade(old, new):
    old_name, old_code, old_signer = old
    name, code, signer = new
    if signer != old_signer:
        raise ValueError("Signing certificate changed. Existing previews have been preserved.")
    if name == old_name and code == old_code:
        return False
    if code <= old_code or tuple(map(int, name.split("."))) <= tuple(map(int, old_name.split("."))):
        raise ValueError("An update must advance the app version and Android version code")
    return True


def archive_previous(identity, tools):
    if not CURRENT.exists() or not any(CURRENT.iterdir()):
        return
    if CURRENT.resolve() != CURRENT:
        raise ValueError("Unexpected preview link")
    paths = [CURRENT / name for name in (PROBE, GAME, "SHA256SUMS")]
    if any(p.is_symlink() or not p.is_file() for p in paths):
        raise ValueError("Incomplete preview. Preserve the existing files before rebuilding.")
    old = inspect(CURRENT / GAME, tools)
    if inspect(CURRENT / PROBE, tools) != old:
        raise ValueError("Mismatched current APKs")
    upgrading = check_upgrade(old, identity)
    sums = (CURRENT / "SHA256SUMS").read_text("ascii").splitlines()
    for file in paths[:2]:
        if f"{sha(file)}  {file.name}" not in sums:
            raise ValueError("Existing APK does not match its recorded checksum")
    prior = CURRENT / "release.json"
    if prior.exists():
        info = verify_manifest(prior)
        if (prior.is_symlink() or info["target"] != "aarch64-linux-android"
                or (info["version"], info["versionCode"], info["certificateSha256"]) != old):
            raise ValueError("Existing manifest does not describe the current APKs")
        paths = [CURRENT / name for name in info["files"]] + [prior]
    if not upgrading:
        return
    dest = OUTPUT / ("android-" + old[0])
    if dest.exists():
        if dest.resolve() != dest or any((dest / f.name).is_symlink() or not (dest / f.name).is_file()
                                        or sha(dest / f.name) != sha(f) for f in paths):
            raise ValueError("An archive with different contents already exists")
    else:
        publish(paths, dest)


def build(folder, tools, name, variant, *options):
    run(NPM, "run", "app:android", "--", "--ci", *options,
        "--config", build_config(folder, probe=variant == "probe"))
    apk = ROOT / run(sys.executable, "tests/app/check-apk.py", APK_DIR,
                     "--variant", variant, capture=True)
    identity = inspect(apk, tools)
    properties = (ROOT / "src-tauri/gen/android/app/tauri.properties").read_text("utf8")
    code = re.search(r"^tauri\.android\.versionCode=(\d+)$", properties, re.M)
    if identity[0] != VERSION or not code or identity[1] != int(code[1]):
        raise ValueError("Android and host versions differ")
    output = folder / name
    shutil.copyfile(apk, output)
    return identity, output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-frontend", action="store_true", help="Use a just-tested frontend")
    args = parser.parse_args()
    os.environ.setdefault("CARGO_PROFILE_DEV_DEBUG", "0")
    tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
    version = prepare(args.reuse_frontend)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
        folder = Path(temp)
        staged = DIST / "app-check"
        try:
            probe_id, probe = build(folder, tools, PROBE, "probe", "--config", "src-tauri/probe.json")
        finally:
            # prepare() checked that the generated diagnostic page did not already exist.
            if staged.exists():
                if (staged.resolve() != ROOT / "dist/app-check" or folder.resolve().parent != OUTPUT
                        or (folder / "app-check").exists()):
                    raise ValueError("Unexpected diagnostic staging directory")
                staged.rename(folder / "app-check")
        if frontend() != version:
            raise ValueError("Diagnostic and game frontend mismatch")
        game_id, game = build(folder, tools, GAME, "game")
        if probe_id != game_id or sha(probe) == sha(game):
            raise ValueError("Expected distinct, identically signed APKs of the same version")
        files = [probe, game]
        sums = folder / "SHA256SUMS"
        sums.write_bytes("".join(f"{sha(f)}  {f.name}\n" for f in files).encode("ascii"))
        files.append(sums)
        record = manifest(folder, "release.json", "aarch64-linux-android", version, files,
                          signing="debug", certificateSha256=game_id[2], versionCode=game_id[1])
        verify_manifest(record)
        archive_previous(game_id, tools)
        publish(files, CURRENT)
        verify_manifest(CURRENT / record.name)
        print(CURRENT, sums.read_text("ascii"), sep="\n")


if __name__ == "__main__":
    main()
