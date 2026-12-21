"""Shared build identity, checksums and local publication for standalone previews."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
NATIVE = ROOT / "src-tauri"
OUTPUT = NATIVE / "target/preview"
DIST = ROOT / "dist"
CONFIG = json.loads((NATIVE / "tauri.conf.json").read_text("utf8"))
VERSION = CONFIG["version"]
IDENTIFIER = CONFIG["identifier"]
NPM = "npm.cmd" if os.name == "nt" else "npm"

if not re.fullmatch(r"\d+\.\d+\.\d+", VERSION):
    raise ValueError("Expected a three-part app version")


def run(*args, capture=False):
    print(">", *args, flush=True)
    result = subprocess.run(args, cwd=ROOT, check=True, text=True, encoding="utf8",
                            errors="replace", stdout=subprocess.PIPE if capture else None)
    if capture:
        return result.stdout.strip()


def sha(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def frontend():
    data = json.loads((DIST / "build-info.json").read_text("utf8"))
    if not re.fullmatch("[0-9a-f]{16}", data["version"]) or data["assets"] != "assets/" + data["version"]:
        raise ValueError("Invalid build-info")
    return data["version"]


def prepare(reuse):
    if reuse:
        run("node", "tests/app/verify-assets.mjs")
    else:
        run(NPM, "run", "build:app")
    if (DIST / "app-check").exists():
        raise ValueError("Diagnostic pages still present. Rebuild the frontend.")
    return frontend()


def build_config(folder, probe=False, **config):
    """Use one verified frontend for all variants in this invocation."""
    path = folder / ("probe.json" if probe else "game.json")
    command = "node tests/app/verify-assets.mjs" + (" --probe" if probe else "")
    config["build"] = {"beforeBuildCommand": command}
    path.write_text(json.dumps(config), "utf8")
    return path


def check_embedded(binary, build, probe=False):
    if frontend() != build:
        raise ValueError("Frontend changed during packaging")
    if (b"/app-check/index.html" in binary) != probe:
        raise ValueError("Unexpected diagnostic page in package")
    prefix = f"/assets/{build}/"
    base = DIST / prefix.strip("/")
    for path in ("boot.js", "app.js", "cube_stack.wasm", "platform/profile.js", "platform/native-smartcube.js",
                 "platform/documents.js", "vendor/NOTICES.txt", "vendor/smartcube.js",
                 "workers/geometry-worker.js", "performance/index.html", "explorer/data-worker.js",
                 "explorer/practice-worker.js", "explorer/print-kit/worker.js", "engine/forecast-worker.js"):
        if (prefix + path).encode() not in binary:
            raise ValueError("Missing embedded asset " + path)
    catalog = json.loads((base / "explorer/data/manifest.json").read_text("utf8"))
    names = {(prefix + "explorer/data/" + f).encode() for f in catalog["assets"]}
    packed = set(re.findall(rb"/assets/[a-f0-9]{16}/explorer/data/(?:index|family-\d+)\.bin\.gz", binary))
    if not names or packed != names:
        raise ValueError("Packaged catalog does not match the frontend")


def native_notices(path, target):
    """Collect license declarations and available notice texts for this Cargo target."""
    metadata = json.loads(run("cargo", "metadata", "--format-version=1", "--locked",
                              "--manifest-path", "src-tauri/Cargo.toml", "--filter-platform",
                              target, capture=True))
    graph = metadata["resolve"]
    deps = {node["id"]: node["deps"] for node in graph["nodes"]}
    pending, used = [graph["root"]], set()
    while pending:
        package = pending.pop()
        if package in used:
            continue
        used.add(package)
        pending.extend(d["pkg"] for d in deps[package] if any(k["kind"] is None for k in d["dep_kinds"]))
    texts, rows, missing = {}, [], []
    for pkg in sorted(metadata["packages"], key=lambda p: (p["name"], p["version"])):
        if pkg["id"] not in used or not pkg["source"]:
            continue
        label = pkg["name"] + " " + pkg["version"]
        base = Path(pkg["manifest_path"]).parent
        refs = []
        for file in sorted(base.iterdir()):
            if not (file.name.lower().startswith(("license", "licence", "copying", "notice", "unlicense"))
                    or file.name == pkg.get("license_file")):
                continue
            if not file.is_file() or file.is_symlink():
                continue
            text = file.read_text(encoding="utf8", errors="replace").strip()
            if text:
                idx = texts.setdefault(text, len(texts) + 1)
                refs.append(f"[{idx}]")
        if not refs:
            missing.append(label)
        rows.append(f"{label} | {pkg['license'] or 'see license file'} | "
                    f"https://crates.io/crates/{pkg['name']}/{pkg['version']} " + " ".join(refs))
    if not rows:
        raise ValueError("Missing native dependency list")
    lines = [f"Stack It Up {VERSION} · Native Rust dependency inventory · {target}",
             "Includes normal dependency edges from Cargo.lock. Numbers refer to bundled texts.",
             "Packages without a top-level notice file need review before distribution.", "", *rows]
    for text, idx in texts.items():
        lines.extend(["", f"[{idx}]", text])
    path.write_bytes(("\n".join(lines) + "\n").encode("utf8"))
    return missing


def manifest(folder, name, target, build, files, **details):
    if frontend() != build:
        raise ValueError("Cannot combine different frontend builds")
    notice_name = "native-notices.txt" if target == "aarch64-linux-android" else f"StackItUp-{VERSION}-{target}-notices.txt"
    notices = folder / notice_name
    review = native_notices(notices, target)
    files.append(notices)
    info = {
        "format": 1, "version": VERSION, "identifier": IDENTIFIER, "frontend": build,
        "target": target, "channel": "preview", "nativeNoticesToReview": review,
        "inputs": {p: sha(ROOT / p) for p in ("Cargo.lock", "package-lock.json", "src-tauri/Cargo.lock")},
        "files": {f.name: {"sha256": sha(f), "bytes": f.stat().st_size} for f in files},
        **details,
    }
    result = folder / name
    result.write_bytes((json.dumps(info, indent=2, sort_keys=True) + "\n").encode("utf8"))
    files.append(result)
    return result


def expected_files(info):
    """A truncated manifest must not certify a partial package."""
    target, version = info.get("target"), info.get("version", "")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Invalid preview version")
    if target == "aarch64-linux-android":
        if (info.get("signing") != "debug" or not isinstance(info.get("versionCode"), int)
                or not re.fullmatch(r"[0-9a-f]{64}", info.get("certificateSha256", ""))):
            raise ValueError("Invalid Android preview identity")
        return {"StackItUp-arm64-debug.apk", "DeviceChecks-arm64-debug.apk", "SHA256SUMS", "native-notices.txt"}
    notices = f"StackItUp-{version}-{target}-notices.txt"
    if target == "x86_64-pc-windows-msvc":
        if info.get("webview2") == "included":
            return {f"StackItUp-Setup-{version}-offline.exe", notices}
        if info.get("webview2") == "download if missing":
            return {f"StackItUp-{version}.exe", f"StackItUp-Setup-{version}.exe", notices}
    if target in ("aarch64-apple-darwin", "x86_64-apple-darwin"):
        arch = "arm64" if target == "aarch64-apple-darwin" else "x86_64"
        return {f"StackItUp-{version}-macos-{arch}.zip", notices}
    raise ValueError("Unrecognized preview target or variant")


def verify_manifest(path):
    info = json.loads(path.read_text("utf8"))
    if (info.get("format") != 1 or info.get("identifier") != IDENTIFIER
            or not re.fullmatch(r"[0-9a-f]{16}", info.get("frontend", ""))
            or not isinstance(info.get("files"), dict) or set(info["files"]) != expected_files(info)):
        raise ValueError("Invalid preview manifest")
    for name, record in info["files"].items():
        file = path.parent / name
        if (file.name != name or file.is_symlink() or not file.is_file()
                or file.stat().st_size != record["bytes"] or sha(file) != record["sha256"]):
            raise ValueError("File does not match the manifest: " + name)
    return info


def publish(files, directory):
    """Stage and verify every known file before replacing any previous output."""
    root = OUTPUT.resolve()
    if root != OUTPUT or directory.resolve() != directory or not directory.is_relative_to(root):
        raise ValueError("Unexpected preview directory")
    if len(files) != len({file.name for file in files}):
        raise ValueError("Duplicate preview name")
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root) as temp:
        stage = Path(temp)
        prior = stage / "prior"
        prior.mkdir()
        for file in files:
            dest = directory / file.name
            if dest.is_symlink() or dest.resolve().parent != directory:
                raise ValueError("Unexpected output link")
            if dest.exists():
                shutil.copyfile(dest, prior / dest.name)
            shutil.copyfile(file, stage / file.name)
            if sha(file) != sha(stage / file.name):
                raise ValueError("Staging failed")
        written = []
        try:
            for file in files:
                dest = directory / file.name
                (stage / file.name).replace(dest)
                written.append(dest)
                if sha(dest) != sha(file):
                    raise ValueError("Preview copy failed")
        except Exception:
            for dest in reversed(written):
                old = prior / dest.name
                if old.exists():
                    old.replace(dest)
                else:
                    dest.unlink()
            raise


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Verify local files against a preview manifest.")
    parser.add_argument("manifest", type=Path)
    release = verify_manifest(parser.parse_args().manifest)
    print("Verified", release["version"], release["frontend"], *release["files"])
