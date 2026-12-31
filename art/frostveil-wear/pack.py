"""Recolour the shared wardrobe UVs and encode the original transparent passes."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'art'))
from petalreach import pack

pack.CACHE=root/'.cache/quality/mesa/frost'
pack.WORK=pack.CACHE/'work'
pack.OUT=root/'assets/frostveil-wear'
pack.RAMPS=[
 'F95D1E 12385A 005B79 FFA12C FDEECD','32529A 191E55 942D68 C88B32 E7FFFF',
 '007C89 153366 CD1250 F73E56 D8FFFF','B72930 362133 346269 DA7622 F9DCAA',
 '138878 251D72 B2CAEF 38FFE1 F9FFFF','262593 1D134E 562BAC 42CCEF FEF8FF',
 'F94583 621455 426FC3 D3F5FF FFFFFF','923219 38202C 226054 F09832 FFF2D9']
mode,*ids=sys.argv[1:]
slots=[int(s) for s in ids] or list(range(8))
if mode=='paint':
    pack.paint(slots)
else:
    for slot in slots:
        for suffix in dict(all=['','-pet','-cheer'],still=['','-pet'],cheer=['-cheer'])[mode]:
            pack.pack(slot,suffix)
