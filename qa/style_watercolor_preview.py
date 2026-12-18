"""Synthetic watercolor reveal previews with stable paper and pigment textures.

This is a local template experiment. The generated shapes are original geometry.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W,H,FPS=1280,720,30

def curve(a,b,c,d,n=40):
    return [tuple((1-t)**3*a[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t**3*d[k]
                  for k in (0,1)) for t in np.linspace(0,1,n)]

def mask(polys=(),lines=()):
    im=Image.new("L",(W,H),0);d=ImageDraw.Draw(im)
    for p in polys:d.polygon(p,fill=255)
    for p,w in lines:d.line(p,fill=255,width=w,joint="curve")
    return im

def noise(rng,scale):
    small=rng.integers(0,256,(max(2,H//scale),max(2,W//scale)),dtype=np.uint8)
    return np.asarray(Image.fromarray(small).resize((W,H),Image.Resampling.BICUBIC),
                      dtype=np.float32)/255

def pigment(m,color,rng,alpha=.78):
    # Soft bleeding at the edge, denser pigment at the drying boundary.
    core=np.asarray(m.filter(ImageFilter.GaussianBlur(1.3)),dtype=np.float32)/255
    bleed=np.asarray(m.filter(ImageFilter.GaussianBlur(5)),dtype=np.float32)/255
    edge=np.maximum(0,core-np.asarray(m.filter(ImageFilter.GaussianBlur(8)),dtype=np.float32)/255)
    grain=noise(rng,2)*.12+noise(rng,14)*.17+noise(rng,60)*.22
    grad=np.linspace(.83,1.1,H,dtype=np.float32)[:,None]
    opacity=np.clip((core*.89+bleed*.18)*(alpha*(.66+grain)*grad)+edge*.52,0,.98)
    return np.array(color,dtype=np.float32),opacity

def botanical():
    rng=np.random.default_rng(422)
    layers=[]
    stem=curve((345,641),(500,480),(645,290),(819,104))
    layers.append((*pigment(mask(lines=[(stem,7)]),(86,112,66),rng,.84),0,.44,"x"))
    polys=[];veins=[]
    for i,t in enumerate((.14,.25,.37,.49,.61,.72,.83)):
        cx,cy=stem[round(t*(len(stem)-1))]
        side=-1 if i%2==0 else 1
        tip=(cx+side*(150-4*i),cy-68-4*i)
        left=curve((cx,cy),(cx+side*20,cy-93),(tip[0]-side*30,tip[1]-32),tip)
        right=curve(tip,(tip[0]-side*9,tip[1]+50),(cx+side*60,cy+20),(cx,cy))
        polys.append(left+right)
        mid=curve((cx,cy),(cx+side*50,cy-20),(tip[0]-side*30,tip[1]+8),tip)
        veins.append((mid,3))
        for f in (.25,.43,.61,.78):
            x,y=mid[round(f*(len(mid)-1))]
            veins.append(([(x,y),(x-side*14,y-19)],2))
    layers.append((*pigment(mask(polys),(105,155,87),rng,.76),.10,.68,"y"))
    layers.append((*pigment(mask(polys),(49,112,91),rng,.28),.35,.81,"x"))
    layers.append((*pigment(mask(lines=veins),(65,104,75),rng,.70),.62,.92,"y"))
    return layers,422

def landscape():
    rng=np.random.default_rng(871)
    layers=[]
    sky=mask([[(75,80),(1205,80),(1190,420),(95,440)]])
    layers.append((*pigment(sky,(123,177,204),rng,.51),0,.33,"x"))
    far=[(70,467),(195,344),(307,233),(381,302),(489,216),(612,323),
         (722,239),(801,174),(918,270),(1018,226),(1206,411),(1200,535),(65,535)]
    layers.append((*pigment(mask([far]),(112,139,166),rng,.70),.15,.51,"x"))
    near=[(70,479),(170,405),(290,376),(410,437),(541,351),(651,383),(785,309),
          (935,385),(1050,337),(1200,405),(1210,560),(66,560)]
    layers.append((*pigment(mask([near]),(101,153,132),rng,.77),.30,.68,"x"))
    foreground=[(65,513),(183,473),(328,492),(482,453),(660,504),(792,463),
                (938,474),(1100,438),(1211,471),(1210,645),(70,645)]
    layers.append((*pigment(mask([foreground]),(139,153,95),rng,.78),.46,.79,"x"))
    trees=[]
    for x,y,s in [(158,511,1),(198,500,.8),(244,508,.7),(925,497,.9),(968,486,1.2),
                  (1022,481,.8),(1110,484,1.1)]:
        trees.append([(x,y-80*s),(x-18*s,y-40*s),(x-8*s,y-40*s),(x-25*s,y-13*s),
                      (x-4*s,y-13*s),(x-4*s,y),(x+4*s,y),(x+4*s,y-13*s),
                      (x+25*s,y-13*s),(x+8*s,y-40*s),(x+18*s,y-40*s)])
    layers.append((*pigment(mask(trees),(47,105,85),rng,.85),.63,.94,"x"))
    return layers,871

def render(name,make,out):
    layers,seed=make();rng=np.random.default_rng(seed+1)
    paper_noise=noise(rng,2)*3+noise(rng,12)*2
    paper=np.empty((H,W,3),dtype=np.float32)
    for k,c in enumerate((250,247,238)):paper[:,:,k]=c-paper_noise
    xx=np.linspace(0,1,W,dtype=np.float32)[None,:]
    yy=np.linspace(0,1,H,dtype=np.float32)[:,None]
    ff=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
      "-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","veryfast",
      "-crf","18","-pix_fmt","yuv420p","-threads","2","-movflags","+faststart",str(out)],
      stdin=subprocess.PIPE)
    try:
      for f in range(180):
        t=f/165
        rgb=paper.copy()
        for color,alpha,start,end,direction in layers:
            p=np.clip((t-start)/(end-start),0,1)
            # Soft moving wash boundary, with a fixed uneven paper texture.
            axis=xx if direction=="x" else yy
            reveal=np.clip((p*1.10-axis+.05)/.09,0,1)
            a=(alpha*reveal)[:,:,None]
            rgb=rgb*(1-a)+color[None,None,:]*a
        ff.stdin.write(np.clip(rgb,0,255).astype(np.uint8).tobytes())
      ff.stdin.close()
      if ff.wait():raise RuntimeError("encode failed")
    except BaseException:
      ff.kill();ff.wait();raise
    subprocess.run(["ffmpeg","-v","error","-i",str(out),"-f","null","-"],check=True)
    return {"fixture":name,"frames":180,"fps":FPS,"resolution":[W,H],
            "sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"decode":"PASS",
            "audio":False,"status":"REVIEW_ONLY"}

if __name__=="__main__":
    ap=argparse.ArgumentParser();ap.add_argument("--output",type=Path,required=True);args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    results=[render(n,f,args.output/(n+".mp4")) for n,f in (("botanical",botanical),("landscape",landscape))]
    (args.output/"watercolor_receipt.json").write_text(json.dumps(results,indent=2)+"\n")
    print(json.dumps(results,indent=2))
