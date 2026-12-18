"""Synthetic style preview using the existing picker SVGs as layered artwork.

Inkscape rasterizes the source layers. No persona files are generated or changed.
The red tie is a separate costume overlay reused from the blue-tie artwork.
"""
from pathlib import Path
import argparse
import base64
import copy
import hashlib
import json
import math
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
NS="http://www.w3.org/2000/svg"
ET.register_namespace("",NS)
W,H,FPS=960,540,30

def source_svg(name):
    if name not in ("BLUE_TIE","RED_TIE_TEDDY"):raise ValueError("unknown style")
    text=(ROOT/"Home.tsx").read_text(encoding="utf-8")
    match=re.search(r"const "+name+r"_BASE_IMAGE_DATA_URL = 'data:image/svg\+xml;base64,([^']+)'",text)
    if not match:raise ValueError("missing picker art")
    return ET.fromstring(base64.b64decode(match[1],validate=True))

def layers(name):
    root=source_svg(name)
    outer=list(root)[1]
    def layer(items, attrs):
        out=ET.Element(root.tag,dict(root.attrib))
        group=ET.SubElement(out,"{"+NS+"}g",dict(attrs))
        for item in items:group.append(copy.deepcopy(item))
        return out
    if name=="BLUE_TIE":
        items=list(outer)
        left=ET.Element("{"+NS+"}path",{"d":"M480 350 L420 380","fill":"none"})
        right=ET.Element("{"+NS+"}path",{"d":"M480 350 L540 380","fill":"none"})
        return {"body":layer([items[0],items[2]],outer.attrib),
                "left":layer([left],outer.attrib),"right":layer([right],outer.attrib),
                "head":layer([items[3]],outer.attrib),"tie":layer([items[4]],outer.attrib)}
    items=list(outer)
    inner=list(items[0])
    torso=ET.Element("{"+NS+"}g",dict(items[0].attrib))
    torso.append(copy.deepcopy(inner[3]))
    head=ET.Element("{"+NS+"}g",dict(items[0].attrib))
    for i in inner[:3]:head.append(copy.deepcopy(i))
    return {"body":layer([torso],outer.attrib),
            "head":layer([head]+items[1:],outer.attrib)}

def raster_layers(name,folder):
    from PIL import Image
    result={}
    for key,svg in layers(name).items():
        src=folder/(name+"_"+key+".svg");png=src.with_suffix(".png")
        ET.ElementTree(svg).write(src,encoding="utf-8",xml_declaration=True)
        subprocess.run(["inkscape",str(src),"--export-filename="+str(png)],
                       check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        result[key]=Image.open(png).convert("RGBA")
    return result

def ease(x):
    x=max(0,min(1,x))
    return x*x*(3-2*x)

def timing(t):
    return {"enter":ease(t/.9),"gesture":ease((t-.8)/.8)*(1-ease((t-3.3)/.9)),
            "reaction":math.sin(math.pi*max(0,min(1,(t-2.2)/1.2))),
            "settle":ease((t-4.0)/.8)}

def prop(kind,t):
    from PIL import Image,ImageDraw
    im=Image.new("RGBA",(W,H));d=ImageDraw.Draw(im)
    ink=(35,43,47,255);w=5
    enter=timing(t)["enter"]
    dx=round((1-enter)*-115)
    if kind=="cup":
        # Cup and rising liquid level, shown as an original scene prop.
        level=round(342-45*ease((t-1.5)/1.1))
        d.ellipse((105+dx,370,365+dx,397),fill=(180,192,180,125))
        d.rounded_rectangle((302+dx,275,377+dx,348),radius=26,fill=(232,198,137,255),outline=ink,width=w)
        d.rounded_rectangle((316+dx,288,361+dx,333),radius=15,fill=(239,244,230,255),outline=ink,width=3)
        d.polygon([(145+dx,265),(155+dx,356),(177+dx,378),(278+dx,378),(305+dx,350),(315+dx,265)],
                  fill=(238,202,142,255),outline=ink,width=w)
        d.ellipse((145+dx,240,315+dx,289),fill=(252,226,177,255),outline=ink,width=w)
        d.ellipse((158+dx,251,302+dx,278),fill=(128,174,186,255),outline=ink,width=3)
        d.line((173+dx,level,282+dx,level),fill=(64,117,142,255),width=3)
    else:
        for j in range(3):
            y=351-j*50
            x=140+dx+j*13
            d.polygon([(x,y),(x+122,y),(x+151,y-16),(x+29,y-16)],
                      fill=(247,204,137,255),outline=ink,width=4)
            d.rectangle((x,y,x+122,y+37),fill=(217,155+j*15,90+j*15,255),outline=ink,width=4)
            d.polygon([(x+122,y),(x+151,y-16),(x+151,y+22),(x+122,y+37)],
                      fill=(182,123,75,255),outline=ink,width=4)
    return im

def frame(name,art,t,kind):
    from PIL import Image,ImageDraw
    s=timing(t)
    canvas=Image.new("RGBA",(W,H),(239,244,230,255))
    d=ImageDraw.Draw(canvas)
    d.rectangle((0,450,W,H),fill=(223,230,213,255))
    d.line((0,450,W,450),fill=(184,196,178,255),width=2)
    d.ellipse((530,437,747,463),fill=(179,191,172,255))
    canvas.alpha_composite(prop(kind,t))
    char=Image.new("RGBA",(W,H))
    char.alpha_composite(art["body"])
    if name=="BLUE_TIE":
        char.alpha_composite(art["right"])
        left=art["left"].rotate(-52*s["gesture"],center=(480,350),resample=Image.Resampling.BICUBIC)
        char.alpha_composite(left)
        char.alpha_composite(art["head"].rotate(5*s["reaction"],center=(480,330),
                                               resample=Image.Resampling.BICUBIC))
        char.alpha_composite(art["tie"])
    else:
        head=art["head"].rotate(9*s["reaction"]-4*s["gesture"],center=(480,330),
                                 resample=Image.Resampling.BICUBIC)
        char.alpha_composite(head)
        blue_tie=art["shared_tie"]
        char.alpha_composite(blue_tie,(462,326))
    char=char.resize((864,486),Image.Resampling.LANCZOS)
    canvas.alpha_composite(char,(205,30))
    return canvas.convert("RGB")

def render(name,kind,art,out):
    out.parent.mkdir(parents=True,exist_ok=True)
    ff=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
        "-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264",
        "-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-threads","2",
        "-movflags","+faststart",str(out)],stdin=subprocess.PIPE)
    try:
        for f in range(156):
            ff.stdin.write(frame(name,art,f/FPS,kind).tobytes())
        ff.stdin.close()
        if ff.wait():raise RuntimeError("encode failed")
    except BaseException:
        ff.kill();ff.wait();raise
    subprocess.run(["ffmpeg","-v","error","-i",str(out),"-f","null","-"],check=True)
    return {"style":name,"topic":kind,"frames":156,"fps":FPS,"resolution":[W,H],
            "sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"decode":"PASS",
            "audio":False,"status":"REVIEW_ONLY"}

if __name__=="__main__":
    from PIL import Image
    ap=argparse.ArgumentParser()
    ap.add_argument("--output",type=Path,required=True)
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    receipts=[]
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        blue=raster_layers("BLUE_TIE",folder)
        red=raster_layers("RED_TIE_TEDDY",folder)
        tie=blue["tie"].crop(blue["tie"].getbbox()).resize((35,48),Image.Resampling.LANCZOS)
        red["shared_tie"]=tie
        for name,art in (("BLUE_TIE",blue),("RED_TIE_TEDDY",red)):
            for kind in ("cup","blocks"):
                receipts.append(render(name,kind,art,args.output/(name+"_"+kind+".mp4")))
    (args.output/"character_receipt.json").write_text(json.dumps(receipts,indent=2)+"\n")
    print(json.dumps(receipts,indent=2))
