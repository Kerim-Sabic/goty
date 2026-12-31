"""Sunken Crown paints for the shared character UVs and sprite encoder."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'art'))
from petalreach import pack

pack.CACHE = ROOT/'.cache/quality/amrudin/sunken'
pack.WORK = pack.CACHE/'work'
pack.OUT = ROOT/'assets/sunken-wear'
pack.RAMPS = [
    'FA4C25 142E64 FFF6E1 FFB72D FFFCEE', '00A982 073865 86D832 F59325 B1F9EE',
    'CD2878 582878 FF9551 FFCE45 FFFACD', '174E82 102551 CA4924 FFAA26 FFF0BC',
    'FFF3DF 7941BC 09B6BE F5AD51 FFECFA', '24246A 171634 6846DF 1FECD4 E8E2FF',
    '00B6BD 143A64 E6612A FEB934 FFF5D2', '1974C4 15306D EAA140 FFB438 CCFAFF']

if __name__ == '__main__':
    task, *selection = sys.argv[1:]
    slots = list(map(int, selection or range(8)))
    if task == 'paint':
        pack.paint(slots)
    else:
        for slot in slots:
            for tag in {'idle': ['', '-pet'], 'cheer': ['-cheer'], 'all': ['', '-pet', '-cheer']}[task]:
                pack.pack(slot, tag)
