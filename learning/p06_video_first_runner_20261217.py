"""Private P06 scene-plan validation and review rendering. Never publishes."""
import argparse, datetime, hashlib, importlib.util, json, subprocess
from pathlib import Path

GATE = """
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),ctx);
const input=JSON.parse(fs.readFileSync(0,'utf8'));
ctx.reviewInteriorVideoPlan_(input.plan,input.payload,input.day);
process.stdout.write(JSON.stringify({status:'PASS_PRIVATE_SCHEMA'}));
"""
PLATFORMS={"wide":"YOUTUBE_LONG","vertical":"YOUTUBE_SHORTS","instagram":"INSTAGRAM_REELS",
           "threads":"THREADS","naver_clip":"NAVER_CLIP","tiktok":"TIKTOK"}

def sha(p):
    h=hashlib.sha256()
    with Path(p).open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()

def kst_day():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()

def build_plan(manifest, root, profile, day):
    if manifest.get("status")!="PRIVATE_REVIEW_ONLY":raise ValueError("PRIVATE_REVIEW_ONLY_REQUIRED")
    research=manifest["research"]
    if research["dayKst"]!=day:raise ValueError("HOLD_STALE_RESEARCH")
    queries=research.get("searchQueries") or research.get("researchTopics")
    if not isinstance(queries,list) or not queries:raise ValueError("SEARCH_EVIDENCE_REQUIRED")
    refs=[{"sourceKey":r["sourceKey"],"analysisId":r["analysisId"],"evidenceState":r["state"],
           "observedAt":research["dayKst"],"technique":r["technique"],"application":r["application"]}
          for r in research["references"]]
    content_id="P06_"+day.replace("-","")+"_SPACE_"+profile.upper()
    platform=PLATFORMS[profile]
    assets,scenes,seen=[],[],{}
    t=0
    for scene in manifest["profiles"][profile]:
        source=(root/scene["file"]).resolve()
        if not source.is_relative_to(root.resolve()):raise ValueError("SOURCE_OUTSIDE_MANIFEST")
        if sha(source)!=scene["sha256"]:raise ValueError("SOURCE_HASH_MISMATCH")
        key=(str(source),scene["sha256"])
        if key not in seen:
            asset_id="asset_"+str(len(assets))
            seen[key]=asset_id
            assets.append({"id":asset_id,"uri":source.as_uri(),"sha256":scene["sha256"],
                           "kind":scene.get("sourceKind","SITE_VIDEO"),"usage":"PRIVATE_REVIEW"})
        duration=round(float(scene.get("durationSec",6))*1000)
        style=scene.get("styleId") or {"Q09-BP-LEARN-001":"117_Q09_CAMERA_SCENE"}.get(scene.get("styleReference"))
        purpose=scene.get("purpose") or ("PROCESS" if scene.get("sourceStartSeconds")==124 else "DETAIL")
        scenes.append({"startMs":t,"endMs":t+duration,"assetId":seen[key],"purpose":purpose,
            "motion":scene.get("motion","SOURCE_CAMERA"),"sourceInMs":0,"sourceOutMs":5960,
            "camera":scene["camera"],"direction":scene["camera"],"styleId":style,
            "learningIds":scene.get("learningIds",[])})
        t+=duration
    payload={"projectId":"P06_INTERIOR","contentId":content_id,"platform":platform,"releaseIntent":"PRIVATE"}
    plan={"schema":"interior_video_first_v1","contentId":content_id,"platform":platform,"durationMs":t,
          "research":{"dayKst":day,"searchQuery":" / ".join(queries),"references":refs},"assets":assets,"scenes":scenes}
    return {"payload":payload,"plan":plan,"day":day}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--manifest",required=True,type=Path)
    p.add_argument("--profile",required=True,choices=PLATFORMS)
    p.add_argument("--bridge",required=True,type=Path)
    p.add_argument("--renderer",required=True,type=Path)
    p.add_argument("--font",required=True)
    p.add_argument("--output",required=True,type=Path)
    p.add_argument("--smoke",action="store_true")
    a=p.parse_args()
    manifest_path=a.manifest.resolve(); root=manifest_path.parent
    manifest=json.loads(manifest_path.read_text(encoding="utf-8"))
    request=build_plan(manifest,root,a.profile,kst_day())
    gate=subprocess.run(["node","-e",GATE,str(a.bridge.resolve())],input=json.dumps(request),
                        text=True,capture_output=True,check=False)
    if gate.returncode:raise RuntimeError("HOLD_SCENE_GATE "+gate.stderr[-1200:])
    output=a.output.resolve(); receipt=output.with_suffix(".receipt.json")
    identity={"manifestSha256":sha(manifest_path),"bridgeSha256":sha(a.bridge),
              "rendererSha256":sha(a.renderer),"profile":a.profile,"smoke":a.smoke}
    if output.exists() or receipt.exists():
        if output.exists() and receipt.exists():
            old=json.loads(receipt.read_text(encoding="utf-8"))
            if old.get("identity")==identity and old.get("outputSha256")==sha(output):
                print(json.dumps({"status":"NO_CHANGE","receipt":str(receipt)}));return
        raise RuntimeError("HOLD_OUTPUT_CONFLICT")
    spec=importlib.util.spec_from_file_location("p06_renderer",a.renderer.resolve())
    renderer=importlib.util.module_from_spec(spec);spec.loader.exec_module(renderer)
    if a.smoke:manifest["profiles"][a.profile]=manifest["profiles"][a.profile][:2]
    result=renderer.render(manifest,root,output,a.font,a.profile)
    record={"status":"PRIVATE_REVIEW_ONLY","consumerAck":"PRIVATE_RENDER_PASS",
            "gate":"PASS_PRIVATE_SCHEMA","identity":identity,"outputSha256":sha(output),
            "render":result,"publication":"NOT_RUN"}
    receipt.write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(record,ensure_ascii=False))

if __name__=="__main__":main()
