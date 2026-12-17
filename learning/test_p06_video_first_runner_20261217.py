import hashlib
import tempfile
import unittest
from pathlib import Path

from p06_video_first_runner import build_plan


class PrivateRunnerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "source.mp4").write_bytes(b"test source")
        self.manifest = {
            "status": "PRIVATE_REVIEW_ONLY",
            "research": {
                "dayKst": "2026-12-17",
                "searchQueries": ["interior camera movement"],
                "references": [{"sourceKey": "reference", "analysisId": "analysis",
                                "state": "PLUGIN_REPORTED", "technique": "tracking",
                                "application": "follow the handle"}],
            },
            "profiles": {"vertical": [{"file": "source.mp4",
                "sha256": hashlib.sha256(b"test source").hexdigest(),
                "camera": "tracking", "styleId": "117_Q09_CAMERA_SCENE",
                "learningIds": ["analysis"]}]},
        }

    def test_builds_private_plan(self):
        result = build_plan(self.manifest, self.root, "vertical", "2026-12-17")
        self.assertEqual(result["payload"]["releaseIntent"], "PRIVATE")
        self.assertEqual(result["plan"]["durationMs"], 6000)
        self.assertEqual(len(result["plan"]["assets"]), 1)

    def test_stale_research_stops(self):
        with self.assertRaisesRegex(ValueError, "HOLD_STALE_RESEARCH"):
            build_plan(self.manifest, self.root, "vertical", "2026-12-18")

    def test_modified_source_stops(self):
        (self.root / "source.mp4").write_bytes(b"modified")
        with self.assertRaisesRegex(ValueError, "SOURCE_HASH_MISMATCH"):
            build_plan(self.manifest, self.root, "vertical", "2026-12-17")

    def test_source_outside_root_stops(self):
        self.manifest["profiles"]["vertical"][0]["file"] = "../outside.mp4"
        with self.assertRaisesRegex(ValueError, "SOURCE_OUTSIDE_MANIFEST"):
            build_plan(self.manifest, self.root, "vertical", "2026-12-17")

    def test_public_manifest_stops(self):
        self.manifest["status"] = "PUBLIC"
        with self.assertRaisesRegex(ValueError, "PRIVATE_REVIEW_ONLY_REQUIRED"):
            build_plan(self.manifest, self.root, "vertical", "2026-12-17")


if __name__ == "__main__":
    unittest.main()
