import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image

spec = importlib.util.spec_from_file_location("pilot", Path(__file__).with_name("interior_video_first_pilot_20261217.py"))
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)
FONT = Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc")

class PilotTests(unittest.TestCase):
    def test_sha(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a"
            p.write_bytes(b"abc")
            self.assertEqual(pilot.sha(p), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")

    def test_tracking_interpolates_and_clamps(self):
        points = [{"t": 1, "x": .2}, {"t": 3, "x": .5}, {"t": 5, "x": .8}]
        expression = pilot.track_expression(points, "x", 1280, 14, 1110)
        self.assertIn("max(0,min(1110", expression)
        self.assertIn("lt(t,3.000)", expression)
        self.assertIn("lt(t,5.000)", expression)

    def test_duplicate_tracking_times_rejected(self):
        with self.assertRaises(ValueError):
            pilot.track_expression([{"t": 1, "x": .2}, {"t": 1, "x": .3}], "x", 720, 14, 550)

    def test_source_hash_mismatch_stops_render(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "source.mp4").write_bytes(b"test")
            manifest = {"profiles": {"wide": [{"file": "source.mp4", "sha256": "0"*64}]}}
            with self.assertRaisesRegex(ValueError, "source hash mismatch"):
                pilot.render(manifest, root, root/"output.mp4", str(FONT), "wide")

    @unittest.skipUnless(FONT.exists(), "CJK test font unavailable")
    def test_marker_image_is_transparent(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "marker.png"
            pilot.marker_image(p, "창가", str(FONT))
            im = Image.open(p)
            self.assertEqual(im.size, (170, 82))
            self.assertEqual(im.mode, "RGBA")
            self.assertEqual(im.getpixel((169, 81))[3], 0)

if __name__ == "__main__":
    unittest.main()
