"""Decode the benchmark sprites. With --passes, check the shadow-free source renders too."""
from pathlib import Path
import argparse,json
from PIL import Image

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
ART=ROOT/'assets/scale'
CACHE=ROOT/'.cache/benchmarks'
LIGHT='#EEF3FA'
DARK='#18243F'
RESIZE=Image.Resampling.LANCZOS
IDS='duck cone mug backpack chair scooter camera cactus suitcase bicycle arcade piano teapot postbox'.split()

def bounds(alpha):
    return alpha.point(lambda a:255 if a>127 else 0).getbbox()

def check(item,passes):
    key=item['id']
    im=Image.open(ART/(key+'.webp'))
    assert im.mode=='RGBA' and im.size==(768,768) and im.format=='WEBP'
    alpha=im.getchannel('A')
    assert alpha.getextrema()==(0,255)
    left,top,right,bottom=bounds(alpha)
    assert min(left,top,768-right,768-bottom)>0
    assert abs(bottom-722)<=1 and abs((right+left)/2-384)<1.1
    assert abs(item['width']-right+left)<=2 and abs(item['height']-bottom+top)<=2
    shadow=alpha.crop((0,722,768,768))
    assert shadow.getextrema()[1]>2,key
    if passes:
        folder=CACHE/'final'
        info=json.loads((folder/f'{key}.json').read_text(encoding='utf8'))
        assert info['item']==item
        a=info['anchor']
        assert a['feetY']==722 and a['projection']=='orthographic, camera elevation 15 deg'
        assert item['pxPerMeter']==round(a['pxPerUnitX']/info['mPerUnit'],2)
        mm=info['millimeters'][{'length':0,'height':2}[item['axis']]]
        assert abs(mm-1000*item['meters'])<.01
        beauty=Image.open(folder/f'{key}_beauty.png').getchannel('A')
        assert beauty.size==(1536,1536)
        box=bounds(beauty.resize(im.size,Image.Resampling.BOX))
        assert box[3]==722 and box[2]-box[0]==item['width'] and box[3]-box[1]==item['height'],(key,box,item)
    return im

def panel(items,ims,bg):
    width,height=390,232
    # One physical magnification for the entire pair. Each frame remains 768px
    # before magnification. The independent fits of the source art cancel out.
    scale=min((width-48)/sum(r['width']/r['pxPerMeter'] for r in items),
              (height-40)/max(r['height']/r['pxPerMeter'] for r in items))
    widths=[scale*r['width']/r['pxPerMeter'] for r in items]
    x=(width-sum(widths)-21)*.5
    plate=Image.new('RGBA',(width,height),bg)
    for r,w in zip(items,widths):
        side=round(768*scale/r['pxPerMeter'])
        f=ims[r['id']].resize((side,side),RESIZE)
        plate.alpha_composite(f,(round(x+.5*w-.5*side),round(height-22-side*722/768)))
        x+=w+21
    return plate

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--passes',action='store_true')
    args=p.parse_args()
    CACHE.mkdir(parents=True,exist_ok=True)
    rows=json.loads((HERE/'sizes.json').read_text(encoding='utf8'))
    assert [r['id'] for r in rows]==IDS
    records={r['id']:r for r in rows}
    ims={r['id']:check(r,args.passes) for r in rows}
    assert len({im.tobytes() for im in ims.values()})==14
    print('PASS 14 distinct 768x768 RGBA WebPs with shadows,',sum((ART/f'{k}.webp').stat().st_size for k in IDS),'bytes')
    if args.passes:
        print('PASS all 14 physical dimensions, pxPerMeter, shadow-free bounds and baseline 722')
    for k,edge in enumerate((100,200)):
        sheet=Image.new('RGB',(7*edge,4*edge))
        for j,col in enumerate((LIGHT,DARK)):
            half=Image.new('RGBA',(7*edge,2*edge),col)
            for i,key in enumerate(IDS):
                half.alpha_composite(ims[key].resize((edge,edge),RESIZE),(i%7*edge,i//7*edge))
            sheet.paste(half,(0,j*2*edge))
        sheet.save(CACHE/f'contact-{edge}.png')
    pairs=[('duck','mug'),('teapot','camera'),('cone','suitcase'),('cactus','backpack'),
           ('chair','scooter'),('bicycle','arcade'),('piano','postbox')]
    # Optional control pair from Main's existing studio art. Inputs are read-only.
    if all((ART/f'{k}.webp').is_file() for k in ('tv','fridge')):
        refs=json.loads((HERE.parent/'scale/anchors.json').read_text(encoding='utf8'))
        for key in ('tv','fridge'):
            im=Image.open(ART/f'{key}.webp')
            box=bounds(im.getchannel('A'))
            # OrthoCam.fit in the supplied 1-unit-per-meter TV and fridge builds.
            stamp=refs.get(key,{})
            density=stamp.get('real',{}).get('pxPerMeter',{'tv':541.35,'fridge':357.36}[key])
            ims[key]=im
            records[key]={'id':key,'pxPerMeter':density,'width':box[2]-box[0],'height':box[3]-box[1]}
        pairs.append(('tv','fridge'))
    sheet=Image.new('RGB',(780,928),LIGHT)
    for j,(a,b) in enumerate(pairs):
        strip=panel([records[a],records[b]],ims,LIGHT if j%4 in (0,3) else DARK)
        sheet.paste(strip,(390*(j%2),232*(j//2)))
    sheet.save(CACHE/'comparisons.png')
    print('PASS',len(pairs),'common-scale pairs and 100/200 px contact sheets')

if __name__=='__main__':
    main()
