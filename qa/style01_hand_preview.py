"""Isolated whiteboard preview using the pinned vendor's illustrated hand.

The hand remains the original MIT-licensed vendor asset. No voice or production
asset is generated. The asset is expected at the existing submodule path.
"""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import math
import subprocess

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("stroke_planner",ROOT/"config/style01-stroke-plan-v2-candidate.py")
planner=importlib.util.module_from_spec(spec)
spec.loader.exec_module(planner)
HAND_SHA="978ee3ca979e0bf3f0b6187926828c30464adafbb0a6bbb61c9dbe327d3bfd61"
DEFAULT_HAND=ROOT/"vendor/srt-whiteboard-animation/assets/drawing-hand.png"
FPS=30
W,H=1920,1080

def rect(a,b,c,d):
    return [(a,b),(c,b),(c,d),(a,d),(a,b)]

def fixtures():
    return [
      ("window",[
        ("wall","structure",[(.12,.18),(.12,.82),(.88,.82),(.88,.18),(.12,.18)]),
        ("opening","opening",rect(.31,.28,.69,.70)),
        ("frame","frame",rect(.35,.32,.65,.66)),
        ("sash","sash",rect(.40,.37,.60,.61)),
        ("glass","glass",[(.47,.39),(.47,.59),(.51,.59),(.51,.39)]),
        ("sill","sill",[(.26,.72),(.74,.72),(.77,.76),(.23,.76)]),
        ("detail","joint",[(.68,.31),(.74,.25),(.82,.25)]),
      ]),
      ("room",[
        ("room","floor",rect(.13,.13,.87,.87)),
        ("door","entry",[(.13,.67),(.13,.84),(.30,.84),(.29,.79),(.25,.73),(.20,.69),(.13,.67)]),
        ("bed","bed",rect(.49,.19,.80,.47)),
        ("pillow","pillow",rect(.53,.21,.75,.27)),
        ("desk","desk",rect(.20,.23,.40,.40)),
        ("chair","chair",[(.28,.44),(.37,.44),(.40,.49),(.27,.49),(.28,.44)]),
        ("path","circulation",[(.30,.75),(.42,.65),(.51,.57),(.61,.54)]),
        ("arrow","direction",[(.54,.53),(.61,.54),(.58,.61)]),
      ])
    ]

def pixel(p):
    return (200+1120*p[0],110+800*p[1])

def make_plan(raw):
    frame=6
    timed=[]
    prev=None
    for sid,beat,pts in raw:
        if prev is not None:
            # Allow the illustrated hand to travel without adding ink.
            distance=math.dist(pixel(prev),pixel(pts[0]))
            frame+=max(3,math.ceil(1.5*distance/850))
        length=sum(math.dist(pixel(a),pixel(b)) for a,b in zip(pts,pts[1:]))
        duration=max(10,math.ceil(length/620*FPS))
        timed.append(dict(id=sid,beat_id=beat,points=pts,start_s=frame/FPS,
                          end_s=(frame+duration)/FPS))
        frame+=duration
        prev=pts[-1]
    return planner.compile_strokes(timed,FPS)

def pose(plan,frame):
    state=planner.at_frame(plan,frame)
    if state["active"]:
        a=state["active"]
        return "DRAW",pixel(a["pen"]),a["visible_path"],a["id"]
    for a,b in zip(plan["strokes"],plan["strokes"][1:]):
        if a["end_frame"]<=frame<b["start_frame"]:
            q=(frame-a["end_frame"])/(b["start_frame"]-a["end_frame"])
            t=q*q*(3-2*q)
            x0,y0=pixel(a["points"][-1]);x1,y1=pixel(b["points"][0])
            return "LIFT",(x0+(x1-x0)*t,y0+(y1-y0)*t-12*math.sin(math.pi*q)),None,None
    return "HOLD",None,None,None

def load_hand(path):
    from PIL import Image
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=HAND_SHA:
        raise ValueError("Pinned vendor hand asset missing or changed")
    hand=Image.open(path).convert("RGBA")
    hand=hand.crop(hand.getbbox())
    return hand.resize((round(hand.width*360/hand.height),360),Image.Resampling.LANCZOS)

def render(name,raw,hand_path,out):
    from PIL import Image,ImageDraw
    hand=load_hand(hand_path)
    plan=make_plan(raw)
    out.mkdir(parents=True,exist_ok=True)
    base=Image.new("RGB",(W,H),(249,246,237))
    ink=Image.new("RGBA",(W,H),(0,0,0,0))
    dst=out/("style01_hand_"+name+".mp4")
    ff=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
      "-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","veryfast",
      "-crf","19","-pix_fmt","yuv420p","-threads","3","-movflags","+faststart",str(dst)],
      stdin=subprocess.PIPE)
    finished=0
    sample=[]
    total=plan["end_frame"]+18
    counts={"DRAW":0,"LIFT":0,"HOLD":0}
    try:
      for frame in range(total):
        while finished<len(plan["strokes"]) and frame>=plan["strokes"][finished]["end_frame"]:
            s=plan["strokes"][finished]
            ImageDraw.Draw(ink).line([pixel(p) for p in s["points"]],fill=(35,47,52,255),width=5,joint="curve")
            finished+=1
        mode,tip,visible,sid=pose(plan,frame)
        counts[mode]+=1
        layer=ink.copy()
        if mode=="DRAW":
            ImageDraw.Draw(layer).line([pixel(p) for p in visible],fill=(35,47,52,255),width=5,joint="curve")
            assert tip==pixel(visible[-1])
        canvas=base.copy().convert("RGBA")
        canvas.alpha_composite(layer)
        if tip is not None:
            # Vendor defines the tip at the cropped image's upper-left corner.
            canvas.alpha_composite(hand,(round(tip[0]),round(tip[1])))
        if frame in {round((total-1)*q) for q in (.15,.4,.7,.98)}:
            sample.append(canvas.convert("RGB").resize((480,270),Image.Resampling.LANCZOS))
        ff.stdin.write(canvas.convert("RGB").tobytes())
      ff.stdin.close()
      if ff.wait()!=0:raise RuntimeError("encode failed")
    except BaseException:
      ff.kill();ff.wait();raise
    sheet=Image.new("RGB",(960,540))
    for i,img in enumerate(sample):sheet.paste(img,((i%2)*480,(i//2)*270))
    sheet.save(out/("style01_hand_"+name+"_contact.png"))
    subprocess.run(["ffmpeg","-v","error","-i",str(dst),"-f","null","-"],check=True)
    return {"fixture":name,"frames":total,"fps":FPS,"width":W,"height":H,
            "modeCounts":counts,"sha256":hashlib.sha256(dst.read_bytes()).hexdigest(),
            "decode":"PASS","audio":False,"hand":"illustrated vendor asset with visible lettering",
            "status":"REVIEW_ONLY"}

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--hand",type=Path,default=DEFAULT_HAND)
    ap.add_argument("--output",type=Path,required=True)
    args=ap.parse_args()
    receipts=[render(n,r,args.hand,args.output) for n,r in fixtures()]
    (args.output/"style01_hand_receipt.json").write_text(json.dumps(receipts,indent=2)+"\n")
    print(json.dumps(receipts,indent=2))
