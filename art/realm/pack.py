"""Build cropped-free texture atlases and verify the saved WebPs. Pillow 13."""
import argparse
from pathlib import Path
from PIL import Image,ImageChops

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT/'.cache/models/realm'
OUT = ROOT/'assets/realm'
LANCZOS = Image.Resampling.LANCZOS
white = (255,255,255,255)

def rgba(path,edge=True):
    with Image.open(path) as im:
        assert im.mode == 'RGBA',(path,im.mode)
        a = im.getchannel('A')
        bbox = a.getbbox()
        assert bbox and a.getextrema() == (0,255),path
        if edge:
            assert min(*bbox[:2],im.width-bbox[2],im.height-bbox[3])>=2,(path,bbox)
        return im.copy()

def webp(img,path,lossless=False,quality=92):
    path.parent.mkdir(parents=True,exist_ok=True)
    img.save(path,format='WEBP',quality=quality,method=5,lossless=lossless,alpha_quality=100)
    saved = rgba(path)
    assert saved.size == img.size,path
    assert ImageChops.difference(img.getchannel('A'),saved.getchannel('A')).getbbox() is None,path
    return saved

def grid(frames,cols,size,background=(0,0,0,0)):
    atlas = Image.new('RGBA',(size*cols,size*((len(frames)+cols-1)//cols)),background)
    for i,img in enumerate(frames):
        if img.width != size:
            assert img.width>size and img.width==img.height
            # Clip Lanczos ringing outside the original silhouette's bounding box.
            bounds = img.getbbox()
            scale = size/img.width
            img = img.resize((size,size),LANCZOS)
            if img.mode == 'RGBA':
                from math import floor,ceil
                x,y,r,b = bounds
                rect = (floor(x*scale),floor(y*scale),ceil(r*scale),ceil(b*scale))
                clean = Image.new('L',img.size)
                clean.paste(img.getchannel('A').crop(rect),rect)
                img.putalpha(clean)
        atlas.alpha_composite(img,((i%cols)*size,(i//cols)*size))
    return atlas

def mask_page(number,mats):
    # Store independent coverages as opaque RGB for Skia's color matrix.
    # BOX is a positive box average, so no ringing reaches adjacent sprites.
    full = Image.new('RGB',(2048,1024))
    for i,img in enumerate(mats):
        full.paste(img.convert('RGB'),((i%4)*512,(i//4)*512))
    packed = full.resize((1024,512),Image.Resampling.BOX)
    r,g,b = packed.split()
    # Half-up rounding two complementary 2x2 averages can overshoot by 1.
    g = ImageChops.darker(g,ImageChops.invert(r))
    packed = Image.merge('RGB',(r,g,b))
    path = OUT/'atlas'/f'mask-256-{number}.webp'
    packed.save(path,format='WEBP',lossless=True,quality=96,method=5)
    with Image.open(path) as saved:
        assert saved.mode=='RGB' and saved.size==(1024,512)
        assert ImageChops.difference(saved,packed).getbbox() is None
        assert saved.getchannel('B').getextrema()==(0,0)
        for i in range(8):
            x,y = (i%4)*256,(i//4)*256
            frame = saved.crop((x,y,x+256,y+256))
            assert all(frame.getchannel(c).getextrema()==(0,255) for c in 'RG')
    print('Exact RGB mask page',number,path.stat().st_size,'bytes')

def page(number):
    tiles = []
    mats = []
    for idx in range(number*8,number*8+8):
        t = rgba(OUT/f'{idx}.webp')
        assert t.size == (512,512)
        matte = rgba(CACHE/f'mask-{idx}.png')
        assert matte.size == t.size
        masks = []
        for key,c in [('roof','R'),('flag','G')]:
            a = ImageChops.multiply(matte.getchannel(c),matte.getchannel('A'))
            # Remove Blender's ±1 quantization dither and clamp subpixel edge coverage.
            a = a.point(lambda n: 0 if n<=1 else (255 if n>=254 else n))
            available = t.getchannel('A')
            if masks:
                available = ImageChops.subtract(available,masks[0])
            a = ImageChops.darker(a,available)
            cover = round(sum(n*i for i,n in enumerate(a.histogram()))/255)
            assert cover>150,(idx,key,cover)
            overlay = Image.new('RGBA',a.size,white)
            overlay.putalpha(a)
            webp(overlay,OUT/key/f'{idx}.webp',lossless=True)
            masks.append(a)
        assert not ImageChops.subtract(ImageChops.add(*masks),t.getchannel('A')).getbbox()
        mats.append(Image.merge('RGBA',(*masks,Image.new('L',t.size,0),t.getchannel('A'))))
        tiles.append(t)
        print('Tile',idx,t.size,'bounds',t.getbbox(),'flag',masks[1].getbbox())
    for size in (128,256,512):
        webp(grid(tiles,4,size),OUT/'atlas'/f'{size}-{number}.webp')
    mask_page(number,mats)
    grid(tiles,4,280,'#EEF3FA').save(CACHE/f'page-{number}.png')
    grid(mats,4,220,'#152438').save(CACHE/f'mats-{number}.png')

def sheet(folder,name):
    frames = [rgba(CACHE/folder/f'{name}-{i}.png') for i in range(12)]
    assert all(im.size==(256,256) for im in frames)
    assert len({im.tobytes() for im in frames})==12,name
    sheet = webp(grid(frames,4,256),OUT/folder/f'{name}.webp',quality=90)
    rendered = [sheet.crop(((i%4)*256,(i//4)*256,(i%4+1)*256,(i//4+1)*256)) for i in range(12)]
    diffs = []
    for i,img in enumerate(rendered):
        diff = ImageChops.difference(img.convert('RGBa'),rendered[i-1].convert('RGBa'))
        diff = diff.getchannel(0)
        diffs.append(sum(j*n for j,n in enumerate(diff.histogram())))
    assert min(diffs)>0,name
    print('Sheet',name,sheet.size,'loop delta',diffs[0],'other max',max(diffs[1:]))
    return rendered

def map_test(size,count):
    width,height = round(3.85*size),round(2.95*size)
    board = Image.new('RGBA',(width*2,height),'#d7edff')
    board.paste('#10233b',(width,0,width*2,height))
    tiles = [rgba(OUT/f'{idx}.webp').resize((size,size),LANCZOS) for idx in range(count)]
    for shift in (0,width):
        for row in range(5):
            for col in range(3+row%2):
                tx = round((.52+(1-row%2)*.45+.9*col)*size)
                ty = round((.72+row*.42)*size)
                board.alpha_composite(tiles[(row*3+col*5+1)%count],(shift+tx-round(.5*size),ty-round(.6*size)))
    board.save(CACHE/f'stack-{size}.png')

def pack_heroes():
    review = []
    for name in ('knight','mage'):
        webp(rgba(CACHE/'heroes'/f'{name}.png'),OUT/'heroes'/f'{name}.webp',quality=96)
        for key in ('idle','walk','cheer'):
            review.extend(sheet('heroes',f'{name}-{key}'))
    grid(review,12,116,'#CBDFF4').save(CACHE/'heroes.png')

def pack_motion():
    review = []
    for idx in range(8):
        review.extend(sheet('motion',str(idx)))
    grid(review,12,116,'#C8E2F7').save(CACHE/'motion.png')

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--page',type=int,choices=[0,1,2])
    parser.add_argument('--motion',action='store_true')
    parser.add_argument('--heroes',action='store_true')
    args = parser.parse_args()
    all_parts = args.page is None and not args.motion and not args.heroes
    if all_parts or args.page is not None:
        for n in (range(3) if all_parts else [args.page]):
            page(n)
        for size in (100,220):
            map_test(size,24 if all_parts else 8)
    if all_parts or args.motion:
        pack_motion()
    if all_parts or args.heroes:
        pack_heroes()
    exports = list(OUT.rglob('*.webp'))
    print('Exported total',len(exports),'WebPs',sum(path.stat().st_size for path in exports),'bytes')
