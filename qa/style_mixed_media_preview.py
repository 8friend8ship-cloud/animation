"""Photo plus animated drawing preview, using attributed CC0 test photographs."""
from pathlib import Path
import argparse
import hashlib
import json
import math
import subprocess
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parent
W,H,FPS=1280,720,30
FIXTURES={
 "brick":{"sha":"7966caf324f6ba843118d98f7a07746d22f6a343430add0233eca5f6eaaa8fcf",
          "crop":(0,100,512,388)},
 "coffee":{"sha":"cc02f8ca188b167c775a7101b5d767d1e71792cf762c33d6fa15a4599b5a8de7",
           "crop":(0,0,600,337)}
}
def source(name):
    p=ROOT/(name+".png")
    if hashlib.sha256(p.read_bytes()).hexdigest()!=FIXTURES[name]["sha"]:
        raise ValueError("fixture hash mismatch")
    return Image.open(p).convert("RGBA")

def ellipse(cx,cy,rx,ry):
    return [(cx+rx*math.cos(t),cy+ry*math.sin(t)) for t in (2*math.pi*i/100 for i in range(101))]

def strokes(name):
    if name=="coffee":
        return [(ellipse(290,114,110,93),(.9,2.3)),
                (ellipse(363,273,38,52),(2.3,3.5)),
                ([(380,233),(418,197),(430,163)],(3.5,4.4))]
    return [([(221,149),(245,149),(251,252),(226,252),(221,149)],(.8,2.1)),
            ([(263,77),(287,77),(292,181),(268,181),(263,77)],(2.1,3.4)),
            ([(234,259),(238,298),(261,298)],(3.4,4.4))]

def visible(points,q):
    lengths=[0.]
    for a,b in zip(points,points[1:]):lengths.append(lengths[-1]+math.dist(a,b))
    target=lengths[-1]*max(0,min(1,q))
    for i in range(1,len(points)):
        if lengths[i]>=target:
            f=(target-lengths[i-1])/(lengths[i]-lengths[i-1])
            a,b=points[i-1],points[i]
            return points[:i]+[tuple(a[k]+f*(b[k]-a[k]) for k in (0,1))]
    return points

def frame(name,photo,t):
    base=photo.copy()
    layer=Image.new("RGBA",photo.size)
    d=ImageDraw.Draw(layer)
    for points,(start,end) in strokes(name):
        q=max(0,min(1,(t-start)/(end-start)))
        if q>0:
            p=visible(points,q)
            d.line(p,fill=(25,49,52,225),width=4,joint="curve")
            d.line(p,fill=(255,211,71,255),width=2,joint="curve")
    base.alpha_composite(layer)
    x0,y0,x1,y1=FIXTURES[name]["crop"]
    z=1+.065*(max(0,min(1,t/5.2))**2*(3-2*max(0,min(1,t/5.2))))
    cx=(x0+x1)/2;cy=(y0+y1)/2
    hw=(x1-x0)/2/z;hh=(y1-y0)/2/z
    box=(round(cx-hw),round(cy-hh),round(cx+hw),round(cy+hh))
    return base.crop(box).resize((W,H),Image.Resampling.LANCZOS).convert("RGB")

def render(name,out):
    photo=source(name)
    ff=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
      "-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","veryfast",
      "-crf","18","-pix_fmt","yuv420p","-threads","2","-movflags","+faststart",str(out)],
      stdin=subprocess.PIPE)
    try:
        for f in range(165):ff.stdin.write(frame(name,photo,f/FPS).tobytes())
        ff.stdin.close()
        if ff.wait():raise RuntimeError("encode failed")
    except BaseException:
        ff.kill();ff.wait();raise
    subprocess.run(["ffmpeg","-v","error","-i",str(out),"-f","null","-"],check=True)
    return {"fixture":name,"frames":165,"fps":FPS,"resolution":[W,H],"audio":False,
            "sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"decode":"PASS","status":"REVIEW_ONLY"}

if __name__=="__main__":
    ap=argparse.ArgumentParser();ap.add_argument("--output",type=Path,required=True);args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    r=[render(n,args.output/(n+".mp4")) for n in FIXTURES]
    (args.output/"mixed_receipt.json").write_text(json.dumps(r,indent=2)+"\n")
    print(json.dumps(r,indent=2))
