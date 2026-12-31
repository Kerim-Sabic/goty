"""Inspect decoded pins on the two actual reward backgrounds."""
from PIL import Image
from pathlib import Path
from hashlib import sha256
import sys
root=Path(__file__).resolve().parents[2]
files=sorted((root/'assets/regalia').glob('*.webp'), key=lambda p:int(p.stem))
if '--sample' not in sys.argv:
    assert [int(f.stem) for f in files]==list(range(1,41))
assert len(set(sha256(f.read_bytes()).digest() for f in files))==len(files)
sheet=Image.new("RGB",(1000,200*((len(files)+4)//5)),'#0D203B')
margin=384
for i,path in enumerate(files):
    img=Image.open(path).convert("RGBA")
    assert img.size==(384,384)
    a,b,c,d=img.getchannel("A").getbbox()
    margin=min(a,b,384-c,384-d,margin)
    x=i%5*200
    y=i//5*200
    sheet.paste('#EEF3FA',(x,y+134,x+200,y+200))
    for sz,dx,dy in [(132,0,0),(55,137,35),(55,72,139)]:
        p=img.resize((sz,sz),Image.Resampling.LANCZOS)
        sheet.paste(p,(x+dx,y+dy),p)
folder=root/'design-log/regalia'
folder.mkdir(exist_ok=True,parents=True)
sheet.save(folder/('study.png' if '--sample' in sys.argv else 'inspection.png'))
print(len(files),'unique pins,',margin,'px clearance,',sum(f.stat().st_size for f in files),'bytes')
assert margin>=5
