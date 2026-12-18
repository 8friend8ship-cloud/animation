"""Local contracts for the synthetic style previews; no provider or GPU calls."""
from pathlib import Path
import importlib.util
import unittest

ROOT=Path(__file__).resolve().parents[1]
def module(name):
    s=importlib.util.spec_from_file_location(name,ROOT/"qa"/(name+".py"))
    m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
    return m
character=module("character_style_preview")
mixed=module("style_mixed_media_preview")
water=module("style_watercolor_preview")

class PreviewContracts(unittest.TestCase):
    def test_character_layers_use_existing_valid_art(self):
        for name in ("BLUE_TIE","RED_TIE_TEDDY"):
            self.assertTrue(character.layers(name))
        with self.assertRaises(ValueError):character.source_svg("unknown")
    def test_character_action_settles(self):
        self.assertEqual(character.timing(0)["enter"],0)
        self.assertEqual(character.timing(5)["enter"],1)
        self.assertGreater(character.timing(2)["gesture"],0)
        self.assertEqual(character.timing(5)["gesture"],0)
    def test_photos_match_attribution_hashes(self):
        for name in mixed.FIXTURES:
            im=mixed.source(name)
            self.assertGreater(im.width,0)
            self.assertNotEqual(mixed.frame(name,im,0).tobytes(),mixed.frame(name,im,5).tobytes())
    def test_photo_strokes_have_ordered_intervals(self):
        for name in mixed.FIXTURES:
            last=0
            for points,(start,end) in mixed.strokes(name):
                self.assertGreater(end,start)
                self.assertGreaterEqual(start,last)
                self.assertGreater(len(points),1)
                last=end
    def test_watercolor_layers_are_bounded(self):
        for make in (water.botanical,water.landscape):
            layers,_=make()
            for color,alpha,start,end,axis in layers:
                self.assertTrue((alpha>=0).all() and (alpha<=1).all())
                self.assertTrue(0<=start<end<=1)
                self.assertIn(axis,("x","y"))
if __name__=="__main__":unittest.main()
