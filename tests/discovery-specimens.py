"""Check the actual staged renders and produce a pairwise calibration sheet."""
from pathlib import Path
import argparse
import json
import math
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'.cache/quality/mesa/discovery'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--staged', action='store_true', help='Inspect Blender output before promotion.')
staged = parser.parse_args().staged
ART = ROOT/'art/benchmarks/discovery'
OUT.mkdir(exist_ok=True, parents=True)
projection = json.loads((ART/'projection.json').read_text())
INCH = .0254
spec = {
    'pingpong': ('diameter', 40/1000),
    'puck': ('diameter', 3*INCH),
    'tenpin': ('height', 15*INCH),
    'stumps': ('height', 28*INCH),
    'shuttle': ('height', 184*12*INCH),
    'elizabeth': ('height', 96),
}
rows = json.loads(((OUT if staged else ART)/'sizes.json').read_text())
assert [r['id'] for r in rows] == list(spec)
sprites = []
total = 0
for item in rows:
    key = item['id']
    meta = projection[key]
    if staged:
        raw_meta = json.loads((OUT/'passes'/(key+'.json')).read_text())
        assert raw_meta['item'] == item and all(raw_meta[k] == meta[k] for k in meta), key
    axis, meters = spec[key]
    assert item['axis'] == axis
    assert math.isclose(item['meters'], meters, abs_tol=1e-10)
    dim = 0 if axis == 'diameter' else 2
    assert abs(meta['mm'][dim]-meters*1000) < .006, key
    assert math.isclose(meta['units'], meters, rel_tol=.0001)
    a = meta['anchor']
    assert a['projection'] == 'orthographic, camera elevation 15 deg'
    assert abs(a['pxPerUnitZ']-a['pxPerUnitX']*math.cos(math.radians(15))) < .001
    ppm = item['pxPerMeter']
    assert ppm == round(a['pxPerUnitX']/meta['units'], 2)
    assert meta['ss'] == 2
    if staged:
        with Image.open(OUT/'passes'/(key+'_beauty.png')) as raw:
            assert raw.size == (1536, 1536)
            body = raw.getchannel('A').resize((768, 768), Image.Resampling.BOX)
            bounds = body.point(lambda x: 255 if x >= 128 else 0).getbbox()
            assert all(abs(x-y) <= 1 for x,y in zip(bounds, a['bbox'])), key
    path = (OUT if staged else ROOT/'assets/discovery')/(key+'.webp')
    total += path.stat().st_size
    with Image.open(path) as im:
        assert im.format == 'WEBP' and im.size == (768, 768) and im.mode == 'RGBA'
        sprites.append(im.copy())
        alpha = im.getchannel('A')
        assert alpha.getextrema() == (0, 255)
        l,t,r,b = alpha.getbbox()
        clear = min(l, t, 768-r, 768-b)
        assert clear >= 4 and b > 722, key
        x,y,u,v = alpha.point(lambda z: 255 if z >= 128 else 0).getbbox()
        assert abs(v-722) <= 1 and abs((x+u)/2-384) <= 1, key
        assert abs(u-x-item['width']) <= 2 and abs(v-y-item['height']) <= 2
        if axis == 'diameter':
            assert abs(u-x-ppm*meters) < 2
        else:
            # Height projects with foreshortening, plus the body's visible depth.
            rise = ppm*meters*math.cos(math.radians(15))
            depth = math.hypot(*meta['mm'][:2])/1000
            assert rise-2 <= v-y <= rise+ppm*depth*math.sin(math.radians(15))+2
        print(key, axis, item['meters'], 'm', u-x, v-y, 'px, clear', clear)

sheet = Image.new('RGB', (800, 660), '#192C4B')
sheet.paste('#F9ECD2', (400, 0, 800, 660))
for j in range(3):
    left,right = rows[2*j:2*j+2]
    assert .4 <= left['meters']/right['meters'] <= 3
    scale = 162/max(left['meters'], right['meters'])
    for k in range(2):
        i = j*2+k
        side = round(768*scale/rows[i]['pxPerMeter'])
        sprite = sprites[i].resize((side, side), Image.Resampling.LANCZOS)
        for offset in (0, 400):
            p = (offset+100+k*200-side//2, 196+220*j-round(side*722/768))
            sheet.paste(sprite, p, sprite)
sheet.save(OUT/('pairs.png' if staged else 'shipped-pairs.png'))
print('PASS', len(rows), 'sprites,', total, 'bytes')
