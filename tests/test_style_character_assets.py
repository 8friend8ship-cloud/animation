"""Validate the existing style-picker SVG data URLs before they reach the UI."""
from pathlib import Path
import base64
import re
import unittest
import xml.etree.ElementTree as ET

HOME=Path(__file__).resolve().parents[1]/"Home.tsx"

def asset(name):
    text=HOME.read_text(encoding="utf-8")
    pattern=r"const "+name+r"_BASE_IMAGE_DATA_URL = 'data:image/svg\+xml;base64,([^']+)'"
    match=re.search(pattern,text)
    if not match:raise ValueError("missing data URL")
    data=base64.b64decode(match.group(1),validate=True)
    return ET.fromstring(data)

class CharacterAssetTest(unittest.TestCase):
    def test_assets_are_valid_svg(self):
        for name in ("BLUE_TIE","RED_TIE_TEDDY"):
            root=asset(name)
            self.assertEqual(root.tag,"{http://www.w3.org/2000/svg}svg")
            self.assertEqual((root.get("width"),root.get("height")),("960","540"))
            for el in root.iter():
                self.assertNotIn("script",el.tag.lower())
                if el.tag.endswith("}rect"):
                    self.assertIn("height",el.attrib)

    def test_blue_tie_colors_remain_from_original_art(self):
        fills={x.get("fill") for x in asset("BLUE_TIE").iter()}
        self.assertIn("#4285f4",fills)
        self.assertIn("#db4437",fills)

if __name__=="__main__":unittest.main()
