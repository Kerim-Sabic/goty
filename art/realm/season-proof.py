"""Pack and inspect the outer realms without writing any Cloudbreak outputs."""
from pathlib import Path
from PIL import Image,ImageChops
import argparse
from pack import OUT,CACHE,page,rgba,grid,LANCZOS

NAMES = ['emberfall','frostveil','sunken-crown']

def inspect(n):
    tiles = [rgba(OUT/f'{8*n+i}.webp') for i in range(8)]
    for size in (128,256,512):
        atlas = rgba(OUT/'atlas'/f'{size}-{n}.webp')
        assert atlas.size==(4*size,2*size)
        for j in range(8):
            x,y = j%4*size,j//4*size
            cell = atlas.crop((x,y,x+size,y+size))
            l,t,r,b = cell.getbbox()
            assert min(l,t,size-r,size-b)>0,(n,size,j,cell.getbbox())
            match = grid([tiles[j]],1,size)
            assert not ImageChops.difference(cell.getchannel('A'),match.getchannel('A')).getbbox()
    with Image.open(OUT/'atlas'/f'mask-256-{n}.webp') as masks:
        assert masks.mode=='RGB' and masks.size==(1024,512)
        red,green,blue = masks.split()
        assert blue.getbbox() is None
        for j,tile in enumerate(tiles):
            x,y = j%4*256,j//4*256
            rendered = [c.crop((x,y,x+256,y+256)) for c in (red,green)]
            original = [rgba(OUT/layer/f'{8*n+j}.webp').getchannel('A') for layer in ('roof','flag')]
            assert not ImageChops.subtract(ImageChops.add(*original),tile.getchannel('A')).getbbox()
            down = [m.resize((256,256),Image.Resampling.BOX) for m in original]
            down[1] = ImageChops.darker(down[1],ImageChops.invert(down[0]))
            for channel,mask in zip(rendered,down):
                assert mask.getextrema()==(0,255)
                assert ImageChops.difference(channel,mask).getbbox() is None
    micro = grid(tiles,8,95,'#EFF4FE')
    m = Image.new('RGB',(760,190))
    m.paste(micro)
    m.paste(grid(tiles,8,95,'#162446'),(0,95))
    m.save(CACHE/f'small-{n}.png')
    print('PASS',n,'24 padded atlas cells matching tile coverage, 16 exact masks')

def stagger(n,edge,sz):
    # Use the same stagger, badge clearance and tint weights as the game board.
    atlas=rgba(OUT/'atlas'/f'{sz}-{n}.webp')
    packed=Image.open(OUT/'atlas'/f'mask-256-{n}.webp')
    bg=Image.open(OUT/'sky'/f'{NAMES[n-3]}.webp').convert('RGBA')
    w,h=round(3.82*edge),round(2.90*edge)
    patch=bg.crop((0,747,1170,1635)).resize((w,h),LANCZOS)
    for row in range(5):
        for col in range(3+row%2):
            idx=(row*3+col*5+1)%8
            def read(sheet,size):
                x,y=idx%4*size,idx//4*size
                return sheet.crop((x,y,x+size,y+size)).resize((edge,edge),LANCZOS)
            tile=read(atlas,sz)
            if (row+col)%3==0:
                red,green,_=read(packed,256).split()
                tint=Image.new('RGBA',tile.size,(255,156,25,255) if col%2 else (183,103,255,255))
                tint.putalpha(ImageChops.add(red.point(lambda a:a*.58),green.point(lambda a:a*.86)))
                tile.alpha_composite(tint)
            x=round((.055+.45*(1-row%2)+.9*col)*edge)
            y=round((.09+row*.42)*edge)
            patch.alpha_composite(tile,(x,y))
    return patch

def scene(n):
    slug = NAMES[n-3]
    sky = Image.open(OUT/'sky'/f'{slug}.webp')
    assert sky.size==(1170,2532) and sky.mode=='RGB'
    animal = rgba(OUT/'flight'/f'{slug}.webp')
    assert animal.size==(768,512)
    im = sky.convert('RGBA').resize((390,844),LANCZOS)
    origin = (35,126) if n<5 else (187,113)
    im.alpha_composite(animal.resize((159,106),LANCZOS),origin)
    atlas = rgba(OUT/'atlas'/f'256-{n}.webp')
    for j,frame in enumerate((0,1,2,3,4,5,6,7)):
        x,y = frame%4*256,frame//4*256
        tile = atlas.crop((x,y,x+256,y+256)).resize((95,95),LANCZOS)
        px,py = ((53+j*96,296) if j<3 else (101+(j-3)*96,387) if j<5 else (53+(j-5)*96,478))
        im.alpha_composite(tile,(px,py))
    return im

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--pack',nargs='+',type=int,choices=(3,4,5))
    parser.add_argument('--scenes',action='store_true')
    args = parser.parse_args()
    for n in args.pack or (3,4,5):
        if args.pack:
            page(n)
        inspect(n)
    if args.scenes:
        review = Image.new('RGB',(1170,844))
        for n in (3,4,5):
            review.paste(scene(n),((n-3)*390,0))
        review.save(CACHE/'seasons.png')
        print('PASS 3 RGB skies at 1170x2532, 3 RGBA flyers at 768x512')
        for edge,sz in ((67,128),(95,256)):
            frames = [stagger(n,edge,sz) for n in (3,4,5)]
            width,height = frames[0].size
            board = Image.new('RGB',(width*3,height))
            for i,frame in enumerate(frames):
                board.paste(frame,(i*width,0))
            board.save(CACHE/f'season-stack-{edge}.png')
            print('PASS staggered, tinted board at',edge,'px from',sz,'atlas')
