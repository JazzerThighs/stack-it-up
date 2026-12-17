"""Build a matched pair of ARM64 test APKs with the locally installed SDK."""

import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src-tauri/target/preview/android"
APK_DIR = Path("src-tauri/gen/android/app/build/outputs/apk")


def run(*args, capture=False):
    result = subprocess.run(args, cwd=ROOT, check=True, text=True,
                            stdout=subprocess.PIPE if capture else None)
    if capture:
        return result.stdout.strip()


def build(folder, tools, name, variant, *options):
    npm = "npm.cmd" if os.name == "nt" else "npm"
    run(npm, "run", "app:android", "--", "--ci", *options)
    apk = run(sys.executable, "tests/app/check-apk.py", APK_DIR,
              "--variant", variant, capture=True)
    signer = tools / ("apksigner.bat" if os.name == "nt" else "apksigner")
    align = tools / ("zipalign.exe" if os.name == "nt" else "zipalign")
    run(align, "-c", "-P", "16", "4", apk)
    report = run(signer, "verify", "--verbose", "--print-certs", apk, capture=True)
    print(report, flush=True)
    digest = re.search(r"Signer #1 certificate SHA-256 digest: ([0-9a-fA-F]{64})", report)
    if not digest:
        raise ValueError("Missing debug signing certificate")
    output = folder / f"{name}-arm64-debug.apk"
    shutil.copyfile(ROOT / apk, output)
    return digest[1], hashlib.sha256(output.read_bytes()).hexdigest()


def main():
    os.environ.setdefault("CARGO_PROFILE_DEV_DEBUG", "0")
    tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
    OUTPUT.mkdir(parents=True, exist_ok=True)
    # Gradle overwrites its previous APK. Keep both aside until they pass and
    # finish with a normal game build so dist/ contains no diagnostics.
    with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
        folder = Path(temp)
        probe = build(folder, tools, "DeviceChecks", "probe", "--config", "src-tauri/probe.json")
        game = build(folder, tools, "StackItUp", "game")
        if probe[0] != game[0] or probe[1] == game[1]:
            raise ValueError("Expected different APKs signed with the same debug certificate")
        sums = (f"{probe[1]}  DeviceChecks-arm64-debug.apk\n"
                f"{game[1]}  StackItUp-arm64-debug.apk\n")
        (folder / "SHA256SUMS").write_bytes(sums.encode("ascii"))
        for file in folder.iterdir():
            file.replace(OUTPUT / file.name)
        print(OUTPUT, sums, sep="\n")


if __name__ == "__main__":
    main()
