"""Validate encoded hand placement at sampled frames of the isolated preview."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import subprocess
import numpy as np
from PIL import Image

spec=importlib.util.spec_from_file_location("handpreview",Path(__file__).with_name("style01_hand_preview.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

def verify(name,raw,video,hand_path,output):
    plan=m.make_plan(raw)
    total=plan["end_frame"]+18
    meta=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(video)]))
    stream=[s for s in meta["streams"] if s["codec_type"]=="video"][0]
    assert (stream["width"],stream["height"],stream["r_frame_rate"],int(stream["nb_frames"]))==(m.W,m.H,"30/1",total)
    assert not any(s["codec_type"]=="audio" for s in meta["streams"])
    frames=sorted({round((total-1)*q) for q in (.15,.4,.7,.98)})
    expression="+".join("eq(n\\,%d)"%f for f in frames)
    data=subprocess.check_output(["ffmpeg","-v","error","-i",str(video),"-vf","select="+expression,
        "-fps_mode","vfr","-f","rawvideo","-pix_fmt","rgb24","-"])
    nbytes=m.W*m.H*3
    assert len(data)==len(frames)*nbytes
    hand=m.load_hand(hand_path)
    a=np.asarray(hand)
    sheet=Image.new("RGB",(960,540))
    checks=[]
    for j,f in enumerate(frames):
        im=Image.frombytes("RGB",(m.W,m.H),data[j*nbytes:(j+1)*nbytes])
        mode,tip,_,_=m.pose(plan,f)
        sheet.paste(im.resize((480,270),Image.Resampling.LANCZOS),((j%2)*480,(j//2)*270))
        if tip:
            x,y=map(round,tip)
            width=min(hand.width,m.W-x);height=min(hand.height,m.H-y)
            assert width>0 and height>0
            src=a[:height,:width]
            mask=src[:,:,3]>245
            assert int(mask.sum())>100
            got=np.asarray(im)[y:y+height,x:x+width].astype(np.int16)
            delta=np.abs(got-src[:,:,:3].astype(np.int16))[mask]
            error=float(delta.mean())
            assert error<25,(name,f,error)
            checks.append({"frame":f,"mode":mode,"meanOpaquePixelError":round(error,3)})
    assert len(checks)>=2
    output.mkdir(parents=True,exist_ok=True)
    sheet.save(output/(name+"_decoded_contact.png"))
    return {"fixture":name,"sha256":hashlib.sha256(video.read_bytes()).hexdigest(),
            "frames":total,"sampledHandChecks":checks,"status":"PASS"}

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",type=Path,required=True)
    ap.add_argument("--hand",type=Path,default=m.DEFAULT_HAND)
    ap.add_argument("--output",type=Path,required=True)
    args=ap.parse_args()
    results=[verify(n,r,args.input/("style01_hand_"+n+".mp4"),args.hand,args.output) for n,r in m.fixtures()]
    (args.output/"decoded_hand_receipt.json").write_text(json.dumps(results,indent=2)+"\n")
    print(json.dumps(results,indent=2))
