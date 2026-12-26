"""Print the single verified arm64 debug APK path for the preview workflow."""

import argparse
import json
import re
from pathlib import Path
from zipfile import ZipFile


def check_variant(package, host, variant):
    """Check the launch configuration and the asset keys in the Tauri host."""
    config = json.loads(package.read("assets/tauri.conf.json"))
    expected_version = json.loads((Path(__file__).resolve().parents[2] /
                                   "src-tauri/tauri.conf.json").read_text("utf8"))["version"]
    if config.get("version") != expected_version:
        raise ValueError("Android host build version differs from the checkout")
    entry = "app-check/index.html" if variant == "probe" else "index.html"
    window, = config["app"]["windows"]
    if (config["identifier"] != "io.github.jazzerthighs.stackitup"
            or config["build"].get("devUrl") or window["url"] != entry
            or not window.get("useHttpsScheme")):
        raise ValueError(f"Expected an offline {variant} build opening {entry} over HTTPS")

    # Tauri embeds the files inside the .so. Match the keys to the release
    # verified by npm, without relying on the order of entries in the binary.
    binary = package.read(host)
    # Rust 1.91's Android File::try_lock stub linked successfully in 0.1.11
    # but rejected every profile read and write, even on a clean install.
    if b"\0flock\0" not in binary:
        raise ValueError("Missing Android profile lock (flock)")
    if b"performanceSample" not in binary or b"hostResidentBytes" not in binary:
        raise ValueError("Native process sampler missing")
    profiles = Path(__file__).resolve().parents[2] / "src-tauri/cube-profiles/smartcubes.json"
    if package.read("assets/smartcubes.json") != profiles.read_bytes():
        raise ValueError("Incorrect smartcube profiles")
    required = {b"performanceSample", b"DevicesPlugin", b"SmartcubeRadio", b"exportFile", b"openBackup",
                b"android.intent.action.CREATE_DOCUMENT", b"android.intent.action.OPEN_DOCUMENT"}
    for name in package.namelist():
        if re.fullmatch(r"classes\d*\.dex", name):
            dex = package.read(name)
            required = {marker for marker in required if marker not in dex}
    if required:
        raise ValueError(f"Missing Android device functions: {sorted(required)}")
    if (b"/app-check/index.html" in binary) != (variant == "probe"):
        raise ValueError("Incorrect device checks payload")
    dist = Path(__file__).resolve().parents[2] / "dist"
    release, = (dist / "assets").glob("????????????????")
    prefix = f"/assets/{release.name}/"
    for path in ("cube_stack.wasm", "boot.js", "images/app-icon.svg", "workers/geometry-worker.js",
                 "platform/session-store.js", "free-placement/session.js", "free-placement/checkpoint.js",
                 "platform/storage.js", "platform/profile.js", "platform/backup.js", "ui/backup.js", "game/checkpoint.js",
                 "performance/index.html", "performance/probe.js", "performance/runtime.js", "performance/benchmark.js",
                 "ui/performance.js", "platform/quality.js",
                 "platform/documents.js", "platform/smartcube.js", "platform/native-smartcube.js", "input/cube-reports.js", "vendor/NOTICES.txt",
                 "explorer/sessions.js", "explorer/checkpoint.js", "ui/solver-turn-target.js",
                 "explorer/data-worker.js", "explorer/data/manifest.json",
                 "explorer/print-kit/worker.js", "engine/forecast-worker.js"):
        if (prefix + path).encode() not in binary:
            raise ValueError(f"Missing embedded asset {prefix}{path}")
    manifest = json.loads((release / "explorer/data/manifest.json").read_bytes())
    expected = {f"{prefix}explorer/data/{name}".encode() for name in manifest["assets"]}
    actual = set(re.findall(rb"/assets/[a-f0-9]{16}/explorer/data/(?:index|family-\d+)\.bin\.gz", binary))
    if not expected or actual != expected:
        raise ValueError(f"Wrong catalog in APK ({len(expected - actual)} missing, {len(actual - expected)} extra)")


def check_apk(root, variant=None):
    candidates = [p for p in root.rglob("*.apk") if p.parent.name == "debug"]
    if len(candidates) != 1:
        raise ValueError(f"Expected one debug APK, found {candidates}")
    apk = candidates[0]
    with ZipFile(apk) as package:
        corrupt = package.testzip()
        if corrupt:
            raise ValueError(f"Corrupt APK member {corrupt}")
        for entry in ("AndroidManifest.xml", "classes.dex"):
            if not package.getinfo(entry).file_size:
                raise ValueError(f"Empty APK member {entry}")
        libs = [name for name in package.namelist() if name.startswith("lib/") and name.endswith(".so")]
        host = "lib/arm64-v8a/libstack_it_up_app_lib.so"
        if libs.count(host) != 1 or any(not name.startswith("lib/arm64-v8a/") for name in libs):
            raise ValueError(f"Unexpected native libraries {libs}")
        with package.open(host) as binary:
            header = binary.read(20)
        # 64-bit little-endian ELF, ET_DYN, EM_AARCH64.
        if header[:6] != b"\x7fELF\x02\x01" or header[16:20] != b"\x03\x00\xb7\x00":
            raise ValueError("Unexpected Android host architecture")
        if variant:
            check_variant(package, host, variant)
    return apk


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--variant", choices=("game", "probe"))
    args = parser.parse_args()
    print(check_apk(args.root, args.variant))
