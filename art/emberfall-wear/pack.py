"""Recolour the shared wardrobe UVs and encode the original transparent passes."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'art'))
from petalreach import pack

pack.CACHE=root/'.cache/quality/mesa/ember'
pack.WORK=pack.CACHE/'work'
pack.OUT=root/'assets/emberfall-wear'
pack.RAMPS=[
 'FFF5D8 183A99 1F78E5 FFAD34 B1FFFF','222347 181429 13847E F69B35 ECF7EF',
 '423345 1D223D C75824 F99642 FFDC8B','D45631 6D252B 087F85 FFB530 FFF1BA',
 '272240 141224 8E134E FD4258 FAC769','113F63 16163D 009EAC 34FBEA FFD078',
 'BF1037 41142D F1421C FF8C29 FFF1B2','663450 281937 D7311C FFA310 FFFE74']
mode,*ids=sys.argv[1:]
slots=[int(s) for s in ids] or list(range(8))
if mode=='paint':
    pack.paint(slots)
else:
    for slot in slots:
        for suffix in dict(all=['','-pet','-cheer'],still=['','-pet'],cheer=['-cheer'])[mode]:
            pack.pack(slot,suffix)
