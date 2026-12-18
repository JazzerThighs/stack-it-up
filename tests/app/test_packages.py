"""Exercise publication and upgrades on disposable files, without a signing key."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parents[2] / "tools"
sys.path.insert(0, str(TOOLS))
import preview

spec = importlib.util.spec_from_file_location("android_preview", TOOLS / "android-preview.py")
android = importlib.util.module_from_spec(spec)
spec.loader.exec_module(android)
OLD = ("0.1.7", 1007, "a" * 64)
NEW = ("0.1.8", 1008, OLD[2])


class Packages(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.output = self.root / "preview"
        self.current = self.output / "android"
        self.archive = self.output / "android-0.1.7"
        self.current.mkdir(parents=True)
        for module, name, value in [(preview, "OUTPUT", self.output), (android, "OUTPUT", self.output),
                                    (android, "CURRENT", self.current)]:
            self.enterContext(patch.object(module, name, value))
        self.inspect = self.enterContext(patch.object(android, "inspect", return_value=OLD))
        self.apks = [self.current / name for name in (android.GAME, android.PROBE)]
        for apk in self.apks:
            apk.write_bytes(apk.name.encode())
        self.sums = self.current / "SHA256SUMS"
        self.sums.write_text("".join(f"{preview.sha(f)}  {f.name}\n" for f in self.apks), "ascii")

    def record(self):
        path = self.current / "release.json"
        notices = self.current / "native-notices.txt"
        notices.write_text("inventory", "utf8")
        info = {"format": 1, "identifier": preview.IDENTIFIER, "version": OLD[0],
                "target": "aarch64-linux-android", "signing": "debug", "frontend": "f" * 16,
                "versionCode": OLD[1], "certificateSha256": OLD[2],
                "files": {f.name: {"bytes": f.stat().st_size, "sha256": preview.sha(f)}
                          for f in [*self.apks, self.sums, notices]}}
        path.write_text(json.dumps(info), "utf8")
        return path, info

    def test_both_versions_and_signer_must_match(self):
        self.assertFalse(android.check_upgrade(OLD, OLD))
        self.assertTrue(android.check_upgrade(OLD, NEW))
        self.assertTrue(android.check_upgrade(NEW, ("0.1.10", 1010, OLD[2])))
        for invalid in [("0.1.8", 1007, OLD[2]), ("0.1.6", 1008, OLD[2]),
                        ("0.1.8", 1008, "b" * 64), ("0.1.7", 1008, OLD[2])]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                android.check_upgrade(OLD, invalid)

    def test_prior_pair_and_its_manifest_are_kept_together(self):
        self.record()
        android.archive_previous(OLD, None)
        self.assertFalse(self.archive.exists())
        android.archive_previous(NEW, None)
        android.archive_previous(NEW, None)
        preview.verify_manifest(self.archive / "release.json")
        for file in self.current.iterdir():
            self.assertEqual(file.read_bytes(), (self.archive / file.name).read_bytes())

    def test_legacy_pair_and_conflicting_archive(self):
        android.archive_previous(NEW, None)
        protected = self.archive / android.GAME
        protected.write_bytes(b"other build")
        with self.assertRaises(ValueError):
            android.archive_previous(NEW, None)
        self.assertEqual(protected.read_bytes(), b"other build")

    def test_unmatched_apks_and_changed_bytes_block_publication(self):
        self.inspect.side_effect = (OLD, NEW)
        with self.assertRaises(ValueError):
            android.archive_previous(NEW, None)
        self.inspect.side_effect = None
        self.apks[0].write_bytes(b"corrupt")
        for identity in (OLD, NEW):
            with self.assertRaises(ValueError):
                android.archive_previous(identity, None)
        self.assertFalse(self.archive.exists())

    def test_bad_or_incomplete_manifest(self):
        path, info = self.record()
        preview.verify_manifest(path)
        del info["files"][android.GAME]
        path.write_text(json.dumps(info), "utf8")
        with self.assertRaises(ValueError):
            android.archive_previous(NEW, None)
        info["files"]["../outside"] = info["files"][android.PROBE]
        path.write_text(json.dumps(info), "utf8")
        with self.assertRaises(ValueError):
            preview.verify_manifest(path)
        path, _ = self.record()
        self.apks[0].write_bytes(b"X" * self.apks[0].stat().st_size)
        with self.assertRaises(ValueError):
            preview.verify_manifest(path)
        self.apks[1].unlink()
        with self.assertRaises(ValueError):
            android.archive_previous(NEW, None)

    def test_mid_update_failure_recovers_old_outputs(self):
        files = [self.root / f for f in (android.GAME, "new.txt", android.PROBE)]
        for file in files:
            file.write_bytes(b"update")
        replace = Path.replace

        def interrupt(source, dest):
            if dest == self.apks[1]:
                raise OSError("file in use")
            return replace(source, dest)

        with patch.object(Path, "replace", interrupt), self.assertRaises(OSError):
            preview.publish(files, self.current)
        self.assertFalse((self.current / "new.txt").exists())
        for apk in self.apks:
            self.assertEqual(apk.read_bytes(), apk.name.encode())
        preview.publish(files, self.current)
        for file in files:
            self.assertEqual((self.current / file.name).read_bytes(), b"update")

    def test_invalid_destination_is_rejected_before_writing(self):
        outside = self.root / "outside"
        with self.assertRaises(ValueError):
            preview.publish(self.apks, outside)
        self.assertFalse(outside.exists())
        with self.assertRaises(ValueError):
            preview.publish(self.apks * 2, self.current)

    def test_desktop_manifests_have_the_correct_variant(self):
        for target, runtime, names in [
                ("x86_64-pc-windows-msvc", "download if missing", {"StackItUp-0.1.8.exe", "StackItUp-Setup-0.1.8.exe"}),
                ("x86_64-pc-windows-msvc", "included", {"StackItUp-Setup-0.1.8-offline.exe"}),
                ("aarch64-apple-darwin", None, {"StackItUp-0.1.8-macos-arm64.zip"}),
                ("x86_64-apple-darwin", None, {"StackItUp-0.1.8-macos-x86_64.zip"})]:
            with self.subTest(target=target, runtime=runtime):
                files = preview.expected_files({"version": NEW[0], "target": target, "webview2": runtime})
                self.assertEqual(files, names | {f"StackItUp-0.1.8-{target}-notices.txt"})

    def test_installer_is_per_user_and_prevents_downgrades(self):
        config = json.loads((preview.NATIVE / "installer.json").read_text("utf8"))
        options = config["bundle"]["windows"]
        self.assertEqual(options["nsis"]["installMode"], "currentUser")
        self.assertIs(options["allowDowngrades"], False)
        offline = json.loads((preview.NATIVE / "windows-offline.json").read_text("utf8"))
        self.assertEqual(offline["bundle"]["windows"]["webviewInstallMode"]["type"], "offlineInstaller")


if __name__ == "__main__":
    unittest.main()
