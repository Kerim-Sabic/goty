"""Join two actual navigation-mix captures, keeping gesture spacing and stereo."""
from pathlib import Path
import json
import subprocess
import sys

def compare(first, second, destination):
    roots = [Path(first), Path(second)]
    takes = [json.loads((p / "trace.json").read_text(encoding="utf-8")) for p in roots]
    assert [c["step"] for c in takes[0]["cues"]] == [c["step"] for c in takes[1]["cues"]]
    assert all(r["rate"] == 48000 and not r["gaps"] for r in takes)
    target = min(r["mix"]["integrated"] for r in takes)
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-n"]
    filters = []
    for i, (p, r) in enumerate(zip(roots, takes)):
        cmd.extend(["-threads", "2", "-i", str(p / "play.mp4"), "-i", str(p / "mix.wav")])
        label = "01   Earlier build" if i == 0 else "02   Compass and new controls"
        filters.append(f"[{i*2}:v]setpts=PTS-STARTPTS,pad=390:896:0:52:color=0x0a162b,"
                       "drawtext=fontfile=assets/fonts/Onest.ttf:fontsize=19:fontcolor=0xabf9e6:"
                       f"x=16:y=15:text='{label}'[v{i}]")
        trim = target - r["mix"]["integrated"]
        print(label, "gain", round(trim, 2), "dB")
        filters.append(f"[{i*2+1}:a]volume={trim:.2f}dB,afade=t=in:d=0.01,"
                       f"afade=t=out:st={r['length']-.065:.6f}:d=0.06[a{i}]")
    filters.append("[v0][a0][v1][a1]concat=n=2:v=1:a=1[video][audio]")
    out = Path(destination)
    out.parent.mkdir(exist_ok=True, parents=True)
    subprocess.run(cmd+["-filter_complex_threads","2","-filter_complex",";".join(filters),
                        "-map","[video]","-map","[audio]","-c:v","libx264","-pix_fmt","yuv420p",
                        "-crf","20","-threads","3","-preset","fast","-c:a","aac","-b:a","224k",
                        "-movflags","+faststart",str(out)], check=True)
    subprocess.run(["ffmpeg","-v","error","-xerror","-threads","2","-i",str(out),"-f","null","-"], check=True)
    print(out.stat().st_size, "bytes")

if __name__ == "__main__":
    compare(*sys.argv[1:])
