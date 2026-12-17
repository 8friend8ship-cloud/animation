"""Offline contract tests. Run: python3 -m unittest discover -s tests -p test_youtube_reference_learning_v1.py"""
import copy
import importlib.util
import tempfile
import unittest
from pathlib import Path

path=Path(__file__).resolve().parents[1]/"learning"/"video_shared_seed_resolver_v1.py"
spec=importlib.util.spec_from_file_location("resolver",path)
resolver=importlib.util.module_from_spec(spec)
spec.loader.exec_module(resolver)

def fixture():
    return {"schema":"youtube_reference_learning_v1","source_key":"YouTube:abcdefghijk",
            "analysis_id":"REF_TEST_001","rights":"ABSTRACT_ONLY",
            "limitations":"Synthetic caption fixture; no media QA.",
            "evidence":[{"dimension":"HOOK","state":"CAPTION_REVIEWED","start_seconds":0,"note":"Original question"}],
            "adaptation":{"original_evidence_id":"TEST_ORIGINAL_01","platform_plans":{
                "YOUTUBE_SHORTS":{"hook":"Question","story":"Compare checks","visuals":"Original diagram","ending":"Summary"}}}}

class ReferenceTests(unittest.TestCase):
    def test_validation(self):
        r=fixture()
        self.assertEqual(resolver.validate_youtube_reference(r),r)
        for field,value in [("source_key","YouTube:short"),("rights","COPY"),("evidence",[]),("extra","raw")]:
            bad=copy.deepcopy(r);bad[field]=value
            with self.assertRaises(ValueError):resolver.validate_youtube_reference(bad)
        bad=copy.deepcopy(r);bad["evidence"][0]["start_seconds"]=-1
        with self.assertRaises(ValueError):resolver.validate_youtube_reference(bad)
    def test_readback_and_hold(self):
        r=fixture()
        j=dict(schema="video_shared_seed_analysis_v1",analysis_id="REF_TEST_001",analysis_version=1,
               may_publish=False,pack_ack_default="NOT_RUN",source_key=r["source_key"],source_sha256=None,
               rights="ABSTRACT_ONLY",state="CANDIDATE",summary="fixture",memo="fixture",
               usage_description="fixture",source_url="https://youtu.be/abcdefghijk",first_unfinished="REVIEW",
               template_id_version="TEST_V1",keywords=[],recommendations=[],
               observations=[dict(dimension=d,state="NOT_RUN",evidence_ref="none",timecode_or_evidence_type="not run",
               usage_condition="review",avoid_condition="copy",rights="abstract",observation="none") for d in sorted(resolver.DIMS)],
               views={v:sorted(resolver.DIMS) for v in resolver.VIEWS},youtube_reference_learning=r)
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(resolver.register(root,resolver.encode(j)),"REGISTERED")
            self.assertEqual(resolver.register(root,resolver.encode(j)),"NO_CHANGE")
            for consumer in ("VTUBE","ANIMATION"):
                result=resolver.lookup(dict(analysis_id="REF_TEST_001",version=1,consumer=consumer),root)
                self.assertEqual(result["youtube_reference_learning"],r)
                self.assertFalse(result["may_publish"])
                self.assertEqual(result["consumer_ack"],"NOT_RUN")
            self.assertEqual(resolver.lookup(dict(analysis_id="REF_TEST_001",version=2,consumer="ANIMATION"),root)["status"],"HOLD_VERSION_MISMATCH")

if __name__=="__main__":unittest.main()
