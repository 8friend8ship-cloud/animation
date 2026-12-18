from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]
REG=json.loads((ROOT/"config/animation-style-unified-registry-v2.json").read_text())
AUD=json.loads((ROOT/"qa/style-sequence-qa-20261218.json").read_text())

class SequenceAuditTest(unittest.TestCase):
    def test_exact_registry_coverage(self):
        ids=[s["id"] for f in REG["styleFamilies"] for s in f["styles"]]
        audited=[s["styleId"] for s in AUD["styles"]]
        self.assertEqual(len(ids),49)
        self.assertEqual(len(set(audited)),49)
        self.assertEqual(set(ids),set(audited))
    def test_priority_matches_existing_policy(self):
        groups=REG["sharedSeedAnalysisContract"]["styleTemplateFactoryResearchFirst"]["priorityGroups"]
        expected=[(g["order"],s) for g in groups for s in g["styles"]]
        self.assertEqual(expected,[(s["priorityGroup"],s["styleId"]) for s in AUD["styles"]])
    def test_provenance_not_promoted(self):
        cover={x["styleId"]:x for x in REG["styleLearningCoverage"]["coverage"]}
        for row in AUD["styles"]:
            ref=cover[row["styleId"]]
            for field in ("directReferences","relatedTemplateIds","relatedQueensIds","historicalProductionIds"):
                self.assertEqual(row[field],ref.get(field,[]))
            self.assertEqual(row["productionPromotion"],"UNCHANGED")
            self.assertTrue(row["sceneMethodSuggestion"] and row["focusCheck"] and row["nextAction"])
    def test_render_evidence_limited_to_checked_styles(self):
        actual=AUD["outputEvidence"]
        self.assertEqual(set(actual),{"WHITEBOARD_LIVE_DRAW","SKETCH","BLUE_TIE","RED_TIE_TEDDY","WATERCOLOR","MIXED_MEDIA"})
        for row in AUD["styles"]:
            if row["styleId"] not in actual:
                self.assertEqual(row["currentRuntimeState"],"NOT_RECHECKED")
        self.assertEqual(AUD["counts"]["productionPromotions"],0)

if __name__=="__main__":
    unittest.main()
