"""Check actual encoded SKETCH preview files, without calling a provider."""
from pathlib import Path
import argparse
import hashlib
import json
import subprocess


def inspect(path):
    raw=subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format",
                                 "-of","json",str(path)])
    meta=json.loads(raw)
    streams=meta["streams"]
    video=[s for s in streams if s["codec_type"]=="video"]
    if len(video)!=1:
        raise ValueError(f"{path}: expected one video stream")
    v=video[0]
    if (v["width"],v["height"],v["r_frame_rate"])!=(1280,720,"30/1"):
        raise ValueError(f"{path}: unexpected video format")
    subprocess.run(["ffmpeg","-v","error","-i",str(path),"-f","null","-"],check=True)
    return {"file":path.name,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
            "frames":int(v["nb_frames"]),"duration":float(meta["format"]["duration"]),
            "audio":any(s["codec_type"]=="audio" for s in streams),"decode":"PASS"}


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("directory",type=Path)
    args=ap.parse_args()
    print(json.dumps([inspect(args.directory/(n+".mp4")) for n in ("cup","leaf")],indent=2))
