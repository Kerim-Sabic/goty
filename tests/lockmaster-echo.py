"""Check the shipped Lockmaster, or build and verify its isolated review sheet."""
import argparse
import hashlib
import json
import sys
from math import hypot
from pathlib import Path
from statistics import mean

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT/'assets/petalreach'
STAGE = ROOT/'.cache/quality/mesa/character-life/release'
FILE = '3-cheer.webp'
OLD = '52957183c2cd58d532ab85de28a4012f9a6fa290a8f42beda9158d0472cfcb41'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def key_gap(alpha):
    # In the raised pose the key and hat are separate in the top 101 rows.
    pixels = {(x, y) for y in range(101) for x in range(190) if alpha.getpixel((x,y)) >= 128}
    groups = []
    while pixels:
        group = [pixels.pop()]
        for x,y in group:
            for p in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                if p in pixels:
                    pixels.remove(p)
                    group.append(p)
        groups.append(group)
    hat,key = sorted(groups,key=len,reverse=True)[:2]
    assert len(hat)>6500 and len(key)>240
    # Only outline pixels can be the closest pair.
    def edge(group):
        region = set(group)
        return [(x,y) for x,y in group if any(p not in region for p in
                ((x-1,y),(x+1,y),(x,y-1),(x,y+1)))]
    brim = edge(hat)
    return min(hypot(x-u,y-v) for x,y in edge(key) for u,v in brim)


def check(staged):
    path = (STAGE if staged else ART)/FILE
    sheet = Image.open(path)
    assert sheet.format=='WEBP' and sheet.mode=='RGBA' and sheet.n_frames==1
    assert sheet.size==(1024,768)
    neutral = Image.open(ART/'3.webp').resize((256,256),Image.Resampling.LANCZOS)
    boots,otter,gaps,levels,borders = [],[],[],[],[]
    poses = set()
    for j in range(12):
        x,y = j%4*256,j//4*256
        cell = sheet.crop((x,y,x+256,y+256))
        alpha = cell.getchannel('A')
        poses.add(alpha.tobytes())
        l,t,r,b = alpha.getbbox()
        borders.append(min(l,t,256-r,256-b))
        boots.append(alpha.crop((94,170,155,256)).getbbox()[3]+170)
        otter.append(alpha.crop((177,170,256,256)).getbbox()[3]+170)
        if 2<=j<=9:
            gaps.append(round(key_gap(alpha),2))
        if staged:
            with Image.open(STAGE/'work'/f'3-cheer-{j}.png') as raw:
                assert not ImageChops.difference(raw.getchannel('A'),alpha).getbbox(), j
        if j in (0,11):
            change = ImageChops.difference(neutral.getchannel('A'),alpha)
            assert mean(change.tobytes())<6, ('idle mismatch',j)
        levels.append(round(mean(v for v,a in zip(cell.convert('L').tobytes(),alpha.tobytes()) if a>=240),2))
    assert len(poses)==12 and min(borders)>=8
    assert min(gaps)>=10 and max(boots)-min(boots)<=2
    assert all(abs(y-245)<=1 for y in otter[:6]+otter[9:])
    assert otter[7]<min(otter[6],otter[8]) and 30<=otter[0]-otter[7]<=36
    assert max(levels)-min(levels)<12
    report = dict(path='assets/petalreach/'+FILE, sha256=digest(path), bytes=path.stat().st_size,
                  bootBottom=boots, otterBottom=otter, keyGap=gaps, opaqueLuma=levels,
                  padding=min(borders), frames=len(poses), durationMs=1670)
    print(json.dumps(report))
    if staged and digest(ART/FILE)==OLD:
        report.update(previousSha256=OLD, previousBytes=(ART/FILE).stat().st_size,
                      indexChanges=[])
        (STAGE/'delta.json').write_text(json.dumps(report,indent=2)+'\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--paint',action='store_true')
    mode.add_argument('--pack',action='store_true')
    mode.add_argument('--staged',action='store_true')
    args = parser.parse_args()
    if args.paint or args.pack:
        sys.dont_write_bytecode = True
        sys.path.insert(0,str(ROOT/'art/petalreach'))
        import pack
        pack.CACHE = pack.OUT = STAGE
        pack.WORK = STAGE/'work'
        if args.paint:
            pack.paint([3])
            sys.exit()
        pack.pack(3,'-cheer')
    check(args.staged or args.pack)
