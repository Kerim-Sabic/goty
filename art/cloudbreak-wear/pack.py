"""Render processing using our existing transparent wardrobe sheet layout."""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'art'))
from petalreach import pack

pack.CACHE = root/'.cache/quality/mesa/cloud'
pack.WORK = pack.CACHE/'work'
pack.OUT = root/'assets/cloudbreak-wear'
pack.RAMPS = [
 '81B539 15432D FF531E FFB837 FFF7CE', '2B93DA 0C3464 FFBB11 FFC856 D9FFFF',
 'FC4241 73324B 26DCD9 FFC341 FFF0AF', 'C24B23 582B2C 2DADA2 FF9D24 FFFBE1',
 'FFFADC 2440A8 218CFF FFC74E FFFFFF', '284BC6 150E56 9D6AFE F9B655 D8FFFF',
 '33DADD 35279F FE277B FFBD26 FFF9FB', 'FC9959 832F3B 0B6899 FEC344 FFFCDB',
]
mode,*ids = sys.argv[1:]
slots = list(map(int,ids or range(8)))
if mode=='paint':
    pack.paint(slots)
else:
    for i in slots:
        for part in {'all':['','-pet','-cheer'],'still':['','-pet'],'cheer':['-cheer']}[mode]:
            pack.pack(i,part)
