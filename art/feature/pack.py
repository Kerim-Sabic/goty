"""Make a side-by-side-size proof and reduce the selected Blender render once."""
import argparse
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'.cache/quality/amrudin/feature'
STORE = ROOT/'store/art/feature.png'
FILTER = Image.Resampling.LANCZOS
VIEWS = ('day','festival')


def pack(draft, selection):
    sheet = Image.new('RGB',(1328,1048),'#101A2B')
    for row,key in enumerate(VIEWS):
        name = key+('-draft' if draft else '')
        with Image.open(OUT/(name+'.png')) as image:
            expected = (1024,500) if draft else (2048,1000)
            if image.size!=expected or image.mode!='RGB':
                raise ValueError(f'{name} has unexpected format {image.mode} {image.size}')
            master = image.copy() if draft else image.resize((1024,500),FILTER)
        small = master.resize((256,125),FILTER)
        sheet.paste(master,(16,16+516*row))
        sheet.paste(small,(1056,204+516*row))
        if not draft and key==selection:
            STORE.parent.mkdir(exist_ok=True,parents=True)
            master.save(STORE,compress_level=9)
            print(key, STORE.relative_to(ROOT), STORE.stat().st_size, 'bytes')
            small.save(OUT/'small.png')
    sheet.save(OUT/('draft.png' if draft else 'contact.png'))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    flags=parser.add_mutually_exclusive_group()
    flags.add_argument('--draft',action='store_true')
    flags.add_argument('--select',choices=VIEWS)
    args=parser.parse_args()
    pack(args.draft,args.select)
