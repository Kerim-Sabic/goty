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
    micro = grid(tiles,8,95,'#EFF4FE')
    m = Image.new('RGB',(760,190))
    m.paste(micro)
    m.paste(grid(tiles,8,95,'#162446'),(0,95))
    m.save(CACHE/f'small-{n}.png')
    print('PASS',n,'24 padded atlas cells matching tile coverage at each size')

def scene(n):
    slug = NAMES[n-3]
    sky = Image.open(OUT/'sky'/f'{slug}.webp')
    assert sky.size==(1170,2532) and sky.mode=='RGB'
    animal = rgba(OUT/'flight'/f'{slug}.webp')
    assert animal.size==(768,512)
    im = sky.convert('RGBA').resize((390,844),LANCZOS)
    im.alpha_composite(animal.resize((159,106),LANCZOS),(38,140))
    atlas = rgba(OUT/'atlas'/f'256-{n}.webp')
    for j,frame in enumerate((0,1,2,3,4,5,6,7)):
        x,y = frame%4*256,frame//4*256
        tile = atlas.crop((x,y,x+256,y+256)).resize((95,95),LANCZOS)
        px,py = ((62+j*87,304) if j<3 else (106+(j-3)*87,390) if j<5 else (62+(j-5)*87,476))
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
