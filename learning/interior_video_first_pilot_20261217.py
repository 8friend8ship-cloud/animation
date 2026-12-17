"""Render an original, private P06 video-first review from a verified scene manifest.

Requires Python 3, Pillow, NumPy, SciPy and FFmpeg. No network or voice synthesis.
Scene sources must already be cleared for private review. Public release is separate.
"""
import argparse, hashlib, json, math, subprocess, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.io import wavfile

FPS = 24
FRAMES = 144

def sha(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def run(args):
    p = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode:
        raise RuntimeError(p.stderr.decode("utf-8", "replace")[-3000:])
    return p.stdout

def font_at(path, size):
    try:
        return ImageFont.truetype(path, size, index=1)
    except OSError:
        return ImageFont.truetype(path, size, index=0)

def overlay(path, width, height, scene, font_path, vertical):
    if not scene.get("title"):
        return False
    y = np.arange(height, dtype=np.float32)
    start = height * (0.62 if vertical else 0.63)
    a = np.clip((y - start) / (height - start), 0, 1) ** 1.35
    pixels = np.zeros((height, width, 4), dtype=np.uint8)
    pixels[:, :, :3] = [17, 21, 24]
    pixels[:, :, 3] = (a[:, None] * (185 if vertical else 165)).astype(np.uint8)
    im = Image.fromarray(pixels, "RGBA")
    draw = ImageDraw.Draw(im)
    x = 48 if vertical else 72
    base = int(height * (0.765 if vertical else 0.77))
    small = font_at(font_path, 20 if vertical else 17)
    size = (53 if scene.get("hero") else 42) if vertical else (52 if scene.get("hero") else 39)
    max_width = width - x - (100 if vertical else 70)
    while True:
        font = font_at(font_path, size)
        if draw.textlength(scene["title"], font=font) <= max_width or size <= 24:
            break
        size -= 1
    accent = (221, 185, 131, 255)
    light = (248, 246, 238, 255)
    draw.line((x, base - 31, x + (48 if vertical else 42), base - 31), fill=accent, width=3)
    draw.text((x, base - 63), scene["label"], font=small, fill=accent, stroke_width=0)
    draw.text((x, base - 12), scene["title"], font=font, fill=light, stroke_width=1, stroke_fill=(25, 27, 29, 130))
    im.save(path)
    return True

def marker_image(path, label, font_path):
    # A small, antialiased marker. The scene supplies manually reviewed positions.
    scale = 2
    im = Image.new("RGBA", (170*scale, 82*scale))
    d = ImageDraw.Draw(im)
    def box(v): return tuple(round(x*scale) for x in v)
    gold = (224, 190, 139, 255)
    ink = (20, 24, 27, 210)
    d.ellipse(box((5,49,23,67)), outline=ink, width=5*scale)
    d.arc(box((5,49,23,67)), 25, 325, fill=gold, width=2*scale)
    d.line(box((14,58,36,24,49,24)), fill=ink, width=4*scale, joint="curve")
    d.line(box((14,58,36,24,49,24)), fill=gold, width=2*scale, joint="curve")
    font = font_at(font_path, 22*scale)
    d.text(box((53,8)), label, font=font, fill=(250,247,237,255),
           stroke_width=2*scale, stroke_fill=ink)
    im.resize((170,82), Image.Resampling.LANCZOS).save(path)

def track_expression(points, axis, extent, anchor, limit):
    if len(points) < 2: raise ValueError("at least two tracking points required")
    points = sorted(points, key=lambda p:p["t"])
    vals = [(p["t"], p[axis]*extent-anchor) for p in points]
    expr = f"{vals[-1][1]:.3f}"
    for (t0,v0),(t1,v1) in reversed(list(zip(vals,vals[1:]))):
        if t1 <= t0: raise ValueError("duplicate tracking time")
        segment = f"{v0:.3f}+({v1-v0:.3f})*(t-{t0:.3f})/{t1-t0:.3f}"
        expr = f"if(lt(t,{t1:.3f}),{segment},{expr})"
    return f"max(0,min({limit},if(lt(t,{vals[0][0]:.3f}),{vals[0][1]:.3f},{expr})))"

def original_sound(path, seconds, profile="wide"):
    rate = 48000
    n = int(seconds * rate)
    mix = np.zeros((n, 2), dtype=np.float32)
    chords = [(50,57,60,64),(53,60,64,69),(55,62,65,70),(48,55,60,64)]
    bar_seconds = {"instagram": 4.5, "threads": 3.8, "naver_clip": 4.2, "tiktok": 3.5}.get(profile, 4)
    if profile == "instagram":
        chords = [(53,60,64,69),(48,55,60,64),(50,57,60,65),(55,62,65,70)]
    elif profile == "tiktok":
        chords = [(50,57,60,65),(48,55,60,64),(46,53,57,62),(48,55,60,64)]
    def add(note, at, length, gain, pan):
        i = int(at * rate)
        if i >= n: return
        count = min(int(length * rate), n-i)
        t = np.arange(count, dtype=np.float32) / rate
        freq = 440 * (2 ** ((note-69)/12))
        env = (1-np.exp(-t*55)) * np.exp(-t*1.55) * np.minimum(1, (length-t)*5)
        tone = (np.sin(2*np.pi*freq*t) + .27*np.sin(2*np.pi*freq*2.003*t)
                + .09*np.sin(2*np.pi*freq*3.01*t)) * env * gain
        mix[i:i+count,0] += tone * (1-pan*.35)
        mix[i:i+count,1] += tone * (1+pan*.35)
    for bar in range(math.ceil(seconds/bar_seconds)):
        chord = chords[bar % len(chords)]
        add(chord[0]-12, bar*bar_seconds, bar_seconds*.92, .028, 0)
        for j, k in enumerate((1,2,3,2)):
            add(chord[k]+12, bar*bar_seconds+j*bar_seconds*.21+.12, 2.1, .026 if j else .035, (-1)**j*.7)
    fade = np.ones(n, dtype=np.float32)
    count = min(int(rate*1.5), n//2)
    fade[:count] = np.linspace(0,1,count)
    fade[-count:] = np.linspace(1,0,count)
    mix *= fade[:,None] * 2.2
    peak = np.max(np.abs(mix))
    if peak > .42: mix *= .42/peak
    wavfile.write(path, rate, (mix*32767).astype(np.int16))

def render(manifest, base, out, font, profile):
    vertical = profile != "wide"
    width, height = (720,1280) if vertical else (1280,720)
    scenes = manifest["profiles"][profile]
    if not scenes: raise ValueError("empty scenes")
    frames = [round(float(s.get("durationSec", 6))*FPS) for s in scenes]
    if any(f < FPS*2 or f > FRAMES for f in frames): raise ValueError("scene duration")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="p06_render_", dir=out.parent) as tmp:
        tmp = Path(tmp)
        parts = []
        for i, scene in enumerate(scenes):
            src = base / scene["file"]
            if sha(src) != scene["sha256"]: raise ValueError("source hash mismatch: "+str(src))
            png = tmp / ("overlay_%02d.png" % i)
            has = overlay(png,width,height,scene,font,vertical)
            dest = tmp / ("shot_%02d.mp4" % i)
            args = ["ffmpeg","-hide_banner","-loglevel","error","-y","-threads","4","-i",str(src)]
            filters = ["[0:v]fps=24,tpad=stop_mode=clone:stop_duration=0.2,setsar=1,"
                       "eq=gamma=1.06:contrast=1.01:saturation=1.02[base]"]
            seconds = frames[i]/FPS
            last = "base"
            input_index = 1
            if has:
                args += ["-loop","1","-framerate",str(FPS),"-i",str(png)]
                filters += [f"[{input_index}:v]format=rgba,fade=t=in:st=0.18:d=0.35:alpha=1,"
                            f"fade=t=out:st={max(.7,seconds-.95):.3f}:d=0.5:alpha=1[title]",
                            "[base][title]overlay=x=0:y='if(lt(t,0.8),14*(1-t/0.8),0)':shortest=1[titled]"]
                last = "titled"
                input_index += 1
            callout = scene.get("callout")
            if callout:
                mark = tmp / ("marker_%02d.png" % i)
                marker_image(mark,callout["label"],font)
                args += ["-loop","1","-framerate",str(FPS),"-i",str(mark)]
                start, end = callout["start"], min(callout["end"], seconds-.1)
                if not 0 <= start < end <= 6 or end-start < 0.6: raise ValueError("callout time")
                x = track_expression(callout["points"],"x",width,14,width-170)
                y = track_expression(callout["points"],"y",height,58,height-82)
                filters += [f"[{input_index}:v]format=rgba,fade=t=in:st={start}:d=0.25:alpha=1,"
                            f"fade=t=out:st={end-0.25}:d=0.25:alpha=1[marker]",
                            f"[{last}][marker]overlay=x='{x}':y='{y}':eval=frame:shortest=1[marked]"]
                last = "marked"
            filters += [f"[{last}]format=yuv420p[v]"]
            args += ["-filter_complex_threads","2","-filter_complex",";".join(filters),"-map","[v]"]
            args += ["-an","-frames:v",str(frames[i]),"-c:v","libx264","-threads","4",
                     "-preset","veryfast","-crf","20","-pix_fmt","yuv420p",
                     "-movflags","+faststart",str(dest)]
            run(args)
            parts.append(dest)
        concat = tmp / "concat.txt"
        concat.write_text("".join("file '"+p.as_posix()+"'\n" for p in parts),encoding="utf-8")
        wav = tmp / "original_sound.wav"
        original_sound(wav, sum(frames)/FPS, profile)
        run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",str(concat),
             "-i",str(wav),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","160k",
             "-shortest","-movflags","+faststart",str(out)])
    return {"file":out.name,"sha256":sha(out),"profile":profile,"seconds":sum(frames)/FPS,
            "status":"PRIVATE_REVIEW_ONLY","voice":"NONE","sound":"ORIGINAL_SYNTHETIC_NONVOICE"}

if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--manifest",required=True)
    p.add_argument("--font",required=True)
    p.add_argument("--profile",choices=["wide","vertical","instagram","threads","naver_clip","tiktok"],required=True)
    p.add_argument("--output",required=True)
    a=p.parse_args()
    source=Path(a.manifest).resolve()
    result=render(json.loads(source.read_text(encoding="utf-8")),source.parent,Path(a.output).resolve(),a.font,a.profile)
    print(json.dumps(result,ensure_ascii=False))

