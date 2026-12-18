import importlib.util
import math
from pathlib import Path
import unittest

p=Path(__file__).resolve().parents[1]/"config"/"style02-sketch-candidate.py"
spec=importlib.util.spec_from_file_location("sketch",p)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class SketchTests(unittest.TestCase):
    def test_independent_fixtures_and_determinism(self):
        a,b=m.leaf_fixture(),m.cup_fixture()
        self.assertNotEqual(a,b)
        for raw in (a,b):
            self.assertEqual(m.schedule(raw),m.schedule(raw))
            self.assertEqual(m.schedule(raw)["style_id"],"SKETCH")
    def test_strokes_are_valid_and_separated(self):
        for raw in (m.leaf_fixture(),m.cup_fixture()):
            plan=m.schedule(raw)
            self.assertEqual(len(plan["strokes"]),len(raw))
            self.assertEqual(len({s["id"] for s in raw}),len(raw))
            for a,b in zip(plan["strokes"],plan["strokes"][1:]):
                self.assertGreaterEqual(b["start_frame"]-a["end_frame"],2)
            for s in plan["strokes"]:
                for point in s["points"]:
                    self.assertTrue(all(math.isfinite(v) and 0<=v<=1 for v in point))
    def test_reveal_is_monotonic_and_tip_on_path(self):
        for raw in (m.leaf_fixture(),m.cup_fixture()):
            plan=m.schedule(raw)
            prev=set()
            for f in range(plan["end_frame"]+1):
                state=m.planner.at_frame(plan,f)
                self.assertTrue(prev.issubset(state["completed"]))
                prev=set(state["completed"])
                if state["active"]:
                    self.assertEqual(state["active"]["pen"],state["active"]["visible_path"][-1])
            self.assertEqual(len(prev),len(raw))
    def test_invalid_geometry_is_rejected(self):
        with self.assertRaises(ValueError):
            m.schedule([m.stroke("bad","beat",[(.2,.2),(1.1,.5)])])
    def test_existing_planner_rejects_duplicates(self):
        s=m.stroke("same","beat",[(.2,.2),(.3,.3)])
        with self.assertRaises(ValueError):
            m.schedule([s,s])


if __name__=="__main__":
    unittest.main()
