"""Mist footprint checks and offline placement proofs. No browser or game state."""
from argparse import ArgumentParser
from pathlib import Path
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT / '.cache/quality/mesa/mist'
ACTIVE = ROOT / 'assets/realm/atlas/mist.webp'


def cells(path):
    with Image.open(path) as atlas:
        assert atlas.format == 'WEBP' and atlas.size == (1024, 512)
        assert atlas.mode == 'RGBA' and not atlas.is_animated
        return [atlas.crop((x, y, x+256, y+256)) for y in (0,256)
                for x in range(0,1024,256)]


def ring(radius):
    # Match createWorld's spiral enumeration before Island's stable y-sort.
    yield 0, 0
    for size in range(1,radius+1):
        q, r = size, 0
        for dq, dr in ((-1,1),(-1,0),(0,-1),(1,-1),(1,0),(0,1)):
            for _ in range(size):
                yield q,r
                q += dq
                r += dr


def board(tiles, side, opacity, extent, radius=5, active=None, sky='#1C294E'):
    w,h = extent
    out = Image.new('RGBA', extent, sky)
    for i,(q,r) in sorted(enumerate(ring(radius)), key=lambda pair:pair[1][1]):
        x = w/2+side*(.887*(q+r*.5)-.5)
        y = h/2+side*(.412*r-.60)
        if x>=w or y>=h or x+side<=0 or y+side<=0:
            continue
        # Map directly onto fractional origins, matching Skia linear filtering.
        scale = 256/side
        tile = tiles[i%8].convert('RGBa').transform(extent, Image.Transform.AFFINE,
            (scale,0,-x*scale,0,scale,-y*scale), Image.Resampling.BILINEAR).convert('RGBA')
        if i != active:
            tile.putalpha(tile.getchannel('A').point(lambda v: v*opacity))
        out.alpha_composite(tile)
    return out


def proof(tiles, stem):
    # The small screen has a 268 px wide board. The header and footer reserve
    # 76 px, leaving 158 px for the camera. Selection is full opacity.
    plate = Image.new('RGB', (804, 330), '#0D1833')
    for i,(side,alpha,radius) in enumerate(((82,.64,5),(256/9.907,.86,5),(256/13.455,.86,7))):
        plate.paste(board(tiles,side,alpha,(268,158),radius,0),(268*i,0))
    plate.paste(board(tiles,149,.64,(804,164),sky='#675A80'),(0,166))
    plate.save(STAGE / (stem+'-board.png'))
    contact = Image.new('RGB',(1024,512),'#172345')
    for i,tile in enumerate(tiles):
        contact.paste(tile,(256*(i%4),256*(i//4)),tile)
    contact.save(STAGE / (stem+'-cells.png'))


def check(path,tiles):
    assert path.stat().st_size < 105000
    assert len({tile.tobytes() for tile in tiles}) == 8
    crests = []
    for i,tile in enumerate(tiles):
        a = tile.getchannel('A')
        x,y,r,b = a.getbbox()
        region = ImageStat.Stat(tile.crop((45,111,211,188)).convert('L'))
        print(i,(x,y,r,b),'mean %.1f sd %.1f'%(region.mean[0],region.stddev[0]))
        assert min(x,y,256-r,256-b)>=3
        assert a.getpixel((128,154))==255
        left,top,right,bottom = a.point(lambda v: 255 if v >= 128 else 0).getbbox()
        assert abs(left-13)<=2 and abs(right-243)<=2
        assert 68<=top<=90 and 232<=bottom<=246
        crests.append(top)
        if path != ACTIVE:
            assert 160<region.mean[0]<225 and 12<region.stddev[0]<28
    if path != ACTIVE:
        assert max(crests)-min(crests)>=5
    for side in (19,26,82,149):
        mask = board(tiles,side,1,(side*3,side*2),sky=(0,0,0,0)).getchannel('A')
        print('interior alpha',side,mask.getextrema())
        assert mask.getextrema()[0]>=253, f'gap at {side}px'
    print('PASS',path.name,path.stat().st_size,'bytes')


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--staged',action='store_true')
    parser.add_argument('--proof',choices=('before','first','final'))
    args = parser.parse_args()
    path = STAGE/'mist.webp' if args.staged else ACTIVE
    tiles = cells(path)
    if args.proof:
        STAGE.mkdir(parents=True,exist_ok=True)
        proof(tiles,args.proof)
    check(path,tiles)
