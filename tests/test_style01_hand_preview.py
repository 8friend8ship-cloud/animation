import importlib.util
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("handpreview",ROOT/"qa/style01_hand_preview.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class HandPreviewTest(unittest.TestCase):
    def test_two_independent_fixtures(self):
        f=m.fixtures()
        self.assertEqual(len(f),2)
        self.assertNotEqual(f[0][1],f[1][1])
    def test_contact_and_persistence(self):
        for _,raw in m.fixtures():
            p=m.make_plan(raw);old=set()
            for frame in range(p["end_frame"]+1):
                st=m.planner.at_frame(p,frame)
                self.assertTrue(old.issubset(st["completed"]))
                old=set(st["completed"])
                mode,tip,path,_=m.pose(p,frame)
                if mode=="DRAW":self.assertEqual(tip,m.pixel(path[-1]))
                if mode=="LIFT":self.assertIsNone(path)
            self.assertEqual(len(old),len(raw))
    def test_no_hand_on_final_hold(self):
        for _,raw in m.fixtures():
            p=m.make_plan(raw)
            self.assertEqual(m.pose(p,p["end_frame"]+10)[0],"HOLD")
    def test_changed_asset_is_rejected(self):
        with self.assertRaises(ValueError):
            m.load_hand(Path("/nonexistent/hand.png"))

if __name__=="__main__":unittest.main()
