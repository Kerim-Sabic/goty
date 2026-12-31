"""Use the shared UV layout and transparent sprite encoder."""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'art'))
from petalreach import pack

pack.CACHE = ROOT/'.cache/quality/amrudin/meridian'
pack.WORK = pack.CACHE/'work'
pack.OUT = ROOT/'assets/meridian-wear'
pack.RAMPS = [
    '097A84 072546 FF4726 FFB937 FFF5CE', '353458 18182D 1FC2BC FFAB27 FFEAB5',
    'F77828 461546 123677 FFBD32 C1FFFF', '228CA0 133457 C4531C FFB625 FFE8BE',
    'CA122F 5A1334 301349 FFC435 FFF8B6', 'FFF6D9 553C99 214BCF FFAF1B E0FFFF',
    '3E2AA3 111331 FF2870 FFA63B FAFFFF', 'AD4522 511830 00A990 FFB327 FFFCE1']
if __name__ == '__main__':
    mode,*ids = sys.argv[1:]
    slots = list(map(int,ids or range(8)))
    if mode == 'paint':
        pack.paint(slots)
    else:
        for i in slots:
            for suffix in {'all':['','-pet','-cheer'],'still':['','-pet'],'cheer':['-cheer']}[mode]:
                pack.pack(i,suffix)
