"""Encode the transparent renders and prove the *decoded* files, at phone sizes too."""
from pathlib import Path
import sys
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
WORK = HERE / "work"
OUT = HERE.parents[1] / "assets/monthly"
OUT.mkdir(parents=True,exist_ok=True)

def cell(sheet,i):
    x,y = (i%4)*256,(i//4)*256
    return sheet.crop((x,y,x+256,y+256))

def encode(i,action):
    is_idle = action == "Idle"
    def source(j):
        im = Image.open(WORK/f"{i}-{action}-{j}.png")
        assert im.mode == "RGBA" and im.size == ((512,512) if is_idle else (256,256))
        return im
    if is_idle:
        im = source(0)
    else:
        im = Image.new("RGBA",(1024,768))
        for j in range(12):
            im.paste(source(j),(256*(j%4),256*(j//4)))
    dest = OUT / (str(i) + (".webp" if is_idle else "-cheer.webp"))
    im.save(dest,quality=94 if is_idle else 88,method=5,alpha_quality=100)
    decoded = Image.open(dest)
    assert decoded.mode == "RGBA" and decoded.size == im.size
    assert ImageChops.difference(im.getchannel('A'),decoded.getchannel('A')).getbbox() is None
    print("ENCODED",dest.name,dest.stat().st_size)

def read(i,action):
    name = f"{i}.webp" if action == 'Idle' else f"{i}-cheer.webp"
    im = Image.open(OUT/name)
    assert im.format == "WEBP" and im.mode == "RGBA" and not im.is_animated
    assert im.size == ((512,512) if action == 'Idle' else (1024,768))
    return [im] if action == "Idle" else [cell(im,j) for j in range(12)]

def check(ids,action):
    padding,ids_seen = [],set()
    compared = 0
    for i in ids:
        frames = read(i,action)
        edges = []
        for j,f in enumerate(frames):
            a = f.getchannel("A")
            x,y,r,b = a.getbbox()
            n = a.width
            edges.append(min(x,y,n-r,n-b))
            assert n*.65 <= max(r-x,b-y) <= n*.92, (i,j,a.getbbox())
            src = WORK/f"{i}-{action}-{j}.png"
            if src.exists():
                gold = Image.open(src).getchannel('A')
                assert ImageChops.difference(gold,a).getbbox() is None, (i,j,"alpha/order mismatch")
                compared += 1
            assert a.getextrema()==(0,255) and a.histogram()[255] > n*n*.072, (i,a.getbbox())
            ids_seen.add(a.tobytes())
        assert min(edges)>=6,(i,edges)
        padding.extend(edges)
        print("QC",i,action,"frames",len(frames),"min padding",min(edges))
    assert len(ids_seen) == len(padding)
    print("PASS",len(padding),"distinct alpha frames, min edge",min(padding),"exact source alpha matches",compared)

def proof(ids,action,n=150):
    cols = min(4,len(ids)) if action == "Idle" else 12
    pieces = [f for i in ids for f in read(i,action)]
    rows = (len(pieces)+cols-1)//cols
    canv = Image.new('RGB',(cols*n,rows*n*2))
    for row,color in enumerate(('#EEF3FA','#101A2B')):
        canv.paste(color,(0,row*rows*n,cols*n,(row+1)*rows*n))
        for j,im in enumerate(pieces):
            f = im.resize((n,n),Image.Resampling.LANCZOS)
            canv.paste(f,(j%cols*n,(j//cols+row*rows)*n),f)
    canv.save(WORK/f"{action}-{ids[0]}-{ids[-1]}-{n}.png")

def playback(ids):
    frames = [read(i,"Cheer") for i in ids]
    result = []
    for j in range(12):
        stage = Image.new("RGB",(4*144,3*144),"#101A2B")
        for k,poses in enumerate(frames):
            im = poses[j].resize((144,144),Image.Resampling.LANCZOS)
            stage.paste(im,((k%4)*144,(k//4)*144),im)
        result.append(stage)
    dest = WORK/"cheer-review.webp"
    result[0].save(dest,save_all=True,append_images=result[1:],duration=100,loop=0,quality=91,method=4)
    playback = Image.open(dest)
    assert playback.n_frames==12
    for j in range(12):
        playback.seek(j)
        playback.load()
        assert playback.info["duration"]==100

if __name__ == "__main__":
    WORK.mkdir(parents=True, exist_ok=True)
    op,*sel = sys.argv[1:]
    ids = list(map(int,sel or range(12)))
    for action in ("Idle","Cheer"):
        if op in ("all", action):
            for i in ids:
                encode(i,action)
        if op in ("all",action,"qc"):
            check(ids,action)
            for n in ([90,190] if action=="Idle" else [90]):
                proof(ids,action,n)
    if op in ("qc","all"):
        if len(ids)==12:
            playback(ids)
        files = list(OUT.glob("*.webp"))
        print(len(files),"WebPs",sum(f.stat().st_size for f in files),"bytes")
