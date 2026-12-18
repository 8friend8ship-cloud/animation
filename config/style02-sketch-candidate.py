"""Reusable SKETCH candidate. Graphite drawing on a stable paper canvas.

Uses the existing stroke timing planner. No external source footage, personas,
speech, network calls or publishing. The preview renderer is optional.
"""
from pathlib import Path
import argparse
import importlib.util
import json
import math
import random
import subprocess

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("stroke_planner", HERE / "style01-stroke-plan-v2-candidate.py")
planner = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(planner)
FPS = 30


def cubic(a, b, c, d, n=28):
    return [tuple((1-t)**3*a[k] + 3*(1-t)**2*t*b[k] + 3*(1-t)*t*t*c[k] + t**3*d[k]
                  for k in (0, 1)) for t in (i/n for i in range(n+1))]


def arc(cx, cy, rx, ry, start=0, end=2*math.pi, n=52):
    return [(cx+rx*math.cos(start+(end-start)*i/n), cy+ry*math.sin(start+(end-start)*i/n))
            for i in range(n+1)]


def join(*paths):
    result = []
    for p in paths:
        result.extend(p[1:] if result and result[-1] == p[0] else p)
    return result


def stroke(name, beat, points, role="contour"):
    return dict(id=name, beat_id=beat, points=points, role=role)


def leaf_fixture():
    a, tip = (.39, .70), (.68, .20)
    left = cubic(a, (.22,.50), (.38,.24), tip, 64)
    right = cubic(a, (.72,.61), (.79,.38), tip, 64)
    mid = cubic(a, (.49,.55), (.56,.37), tip, 64)
    out = [
      stroke("stem", "structure", cubic((.32,.84),(.35,.79),(.37,.74),a)),
      stroke("leaf_left", "outline", left),
      stroke("leaf_right", "outline", list(reversed(right))),
      stroke("midrib", "detail", mid, "detail"),
    ]
    for j, t in enumerate((.17,.29,.41,.53,.65,.76,.85)):
        i=round(t*64); x,y=mid[i]
        for side, edge in ((-1,left),(1,right)):
            q=edge[min(63,round((t+.075)*64))]
            end=(x+(q[0]-x)*.83,y+(q[1]-y)*.83)
            out.append(stroke(f"vein_{j}_{side}", "veins",
                cubic((x,y),(x+side*.012,y-.013),
                      (end[0]-side*.009,end[1]+.005),end,12), "detail"))
    # Curved graphite hatching, clipped between the midrib and the leaf edge.
    for j in range(31):
        t=.09+j*.025
        x,y=mid[min(63,round(t*64))]
        ex,ey=right[min(63,round((t+.045)*64))]
        span=.80 if j%3 else .61
        ex,ey=x+(ex-x)*span,y+(ey-y)*span
        out.append(stroke(f"shade_{j}", "shadow",
            cubic((x+.002,y),(x+(ex-x)*.32,y+(ey-y)*.20),
                  (x+(ex-x)*.72,y+(ey-y)*.65),(ex,ey),10), "hatch"))
    for j in range(13):
        t=.17+j*.045
        x,y=mid[min(63,round(t*64))]
        ex,ey=left[min(63,round((t+.035)*64))]
        out.append(stroke(f"light_{j}", "shadow",
            cubic((x-.003,y),(x+(ex-x)*.17,y+(ey-y)*.30),
                  (x+(ex-x)*.31,y+(ey-y)*.60),(x+(ex-x)*.46,y+(ey-y)*.72),8), "hatch"))
    return out


def cup_fixture():
    out = [
      stroke("rim", "outline", arc(.47,.30,.18,.055)),
      stroke("body", "outline", join(
        cubic((.29,.30),(.30,.48),(.31,.67),(.34,.72)),
        cubic((.34,.72),(.40,.77),(.53,.77),(.60,.72)),
        cubic((.60,.72),(.63,.63),(.64,.45),(.65,.30)))),
      stroke("handle_outer", "outline", cubic((.64,.39),(.84,.34),(.84,.61),(.62,.62))),
      stroke("handle_inner", "detail", cubic((.64,.43),(.76,.40),(.77,.56),(.63,.57)), "detail"),
      stroke("inner_rim", "detail", arc(.47,.302,.153,.038), "detail"),
      stroke("foot", "detail", cubic((.35,.73),(.43,.78),(.54,.78),(.59,.73)), "detail"),
    ]
    # Curved shading describes the vessel's volume. Shadow stays beneath it.
    for j in range(34):
        y=.355+j*.0105
        x=.297+.043*((y-.355)/.36)
        width=.028+.035*math.sin(math.pi*(j+1)/35)
        out.append(stroke(f"shade_{j}", "shadow",
          cubic((x,y),(x+width*.25,y+.006),(x+width*.73,y+.012),
                (x+width,y+.014),10), "hatch"))
    for j in range(12):
        y=.65+j*.005
        out.append(stroke(f"base_{j}", "shadow",
          cubic((.38,y),(.42,y+.013),(.51,y+.016),(.56,y+.004),12), "hatch"))
    for j in range(8):
        y=.758+j*.004
        shrink=j*.008
        out.append(stroke(f"cast_{j}", "cast_shadow",
          cubic((.35+shrink,y),(.42+shrink,y+.006),(.61,y+.009),(.66-shrink,y+.003),14), "hatch"))
    return out


def schedule(raw, fps=FPS):
    """Time each stroke by length; leave at least two frames between strokes."""
    frame, timed = 3, []
    for s in raw:
        length=sum(math.dist(a,b) for a,b in zip(s["points"],s["points"][1:]))
        duration=max(3, math.ceil(length * fps / 1.25))
        timed.append({k:s[k] for k in ("id","beat_id","points")} |
                     {"start_s":frame/fps,"end_s":(frame+duration)/fps})
        frame+=duration+2
    plan=planner.compile_strokes(timed,fps)
    plan["style_id"]="SKETCH"
    plan["roles"]={s["id"]:s["role"] for s in raw}
    return plan


def paper(size=(1280,720)):
    from PIL import Image, ImageDraw
    rng=random.Random(3207)
    im=Image.new("RGB",size,(248,245,236))
    d=ImageDraw.Draw(im)
    w,h=size
    for _ in range(w*h//13):
        x,y=rng.randrange(w),rng.randrange(h)
        v=rng.choice((231,236,240,251,253))
        d.point((x,y),fill=(v,min(255,v-2),max(0,v-8)))
    for _ in range(2200):
        x,y=rng.randrange(w),rng.randrange(h)
        d.line((x,y,x+rng.randrange(1,5),y+1),fill=(237,234,225),width=1)
    return im


def render(raw, destination, fps=FPS):
    from PIL import Image, ImageDraw
    plan=schedule(raw,fps)
    destination=Path(destination)
    destination.parent.mkdir(parents=True,exist_ok=True)
    w,h=1280,720
    base=paper((w,h))
    ink=Image.new("L",(w,h),0)
    def xy(p):return (w/2+(p[0]-.5)*1350,h/2+(p[1]-.5)*820)
    # Stable layered graphite marks follow the complete visible polyline.
    def draw_path(layer,pts,role):
        pts=[xy(p) for p in pts]
        if len(pts)<2:return
        from PIL import ImageChops
        # Use a stable pressure profile for every partial path. A faint second
        # contour gives the graphite edge a paper-like grain.
        mark=Image.new("L",(w,h),0)
        d=ImageDraw.Draw(mark)
        width,opacity={"contour":(4,232),"detail":(3,190),"hatch":(2,140)}[role]
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            pressure=.84+.16*math.sin(i*1.71+.4)
            d.line((a,b),fill=round(opacity*pressure),width=width)
        if role!="hatch":
            d.line([(x+.9,y-.7) for x,y in pts],fill=round(opacity*.35),width=1)
        layer.paste(ImageChops.lighter(layer,mark))
    enc=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
        "-s",f"{w}x{h}","-r",str(fps),"-i","-","-an","-c:v","libx264","-preset","veryfast",
        "-crf","19","-pix_fmt","yuv420p","-threads","2","-movflags","+faststart",str(destination)],stdin=subprocess.PIPE)
    finished=0
    try:
        for f in range(plan["end_frame"]+fps):
            while finished<len(plan["strokes"]) and f>=plan["strokes"][finished]["end_frame"]:
                s=plan["strokes"][finished]
                draw_path(ink,s["points"],plan["roles"][s["id"]])
                finished+=1
            frame_ink=ink.copy()
            state=planner.at_frame(plan,f)
            if state["active"]:
                a=state["active"]
                draw_path(frame_ink,a["visible_path"],plan["roles"][a["id"]])
            im=base.copy()
            im.paste((54,50,45),(0,0,w,h),frame_ink)
            enc.stdin.write(im.tobytes())
        enc.stdin.close()
        if enc.wait()!=0:raise RuntimeError("ffmpeg encode failed")
    except BaseException:
        enc.kill()
        enc.wait()
        raise
    return {"style_id":"SKETCH","frames":plan["end_frame"]+fps,"fps":fps,
            "strokes":len(raw),"beats":list(dict.fromkeys(s["beat_id"] for s in raw))}


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--output",required=True)
    args=ap.parse_args()
    out=Path(args.output)
    for name,fixture in (("leaf",leaf_fixture()),("cup",cup_fixture())):
        print(json.dumps({"fixture":name,**render(fixture,out/(name+".mp4"))},ensure_ascii=False))
