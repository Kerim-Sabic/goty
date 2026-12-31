"""Seasonal swatches on the original 8x4 KayKit UV layout."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "wardrobe"))


# Base, deep fold, secondary, trim, light. Each row is in calendar order.
RAMPS = [
    "5EDBFF 244CBC 6436D5 FFD056 E8FFFE",
    "FF91BB C51653 8E1740 FFC345 FFF4EB",
    "81ED64 007E51 104B44 FFBA19 FFF1B8",
    "FFE62B FF8517 02AC99 51DF62 E8FFFE",
    "FFB4DB EC3874 048D70 FFB51D FFF4ED",
    "FFD539 E57505 5F2933 FFB31C FFF6B8",
    "41DBE5 0050B3 F24B3F DFFFFF D9FDFF",
    "FF9E10 B82D0B 80203C FFBC16 FFE286",
    "4658C5 121438 00AFA4 F5B83E FFF1D0",
    "B746EC 431563 FF6017 FFB319 E2EE80",
    "F78C26 B9300C 59322C E8AA41 FFE2A9",
    "FF352E B40D2C 008653 FFD426 FFFDF2",
]

def swatches(i):
    import palettes
    base, deep, accent, trim, light = RAMPS[i].split()
    body = (base,deep,light)
    cloth = (accent,deep,base)
    lining = (light,base,"FFFFFF")
    metal = (trim, "BC6421", "FFFFAE")
    dark = (deep, "1F1532", accent)
    role = ("knight","mage","rogue","barbarian")[i%4]
    cells = dict(getattr(palettes,role.upper()+"_PALETTES")[0])
    cells.update((
        {(3,0):body,(7,0):metal,(4,0):dark,(7,1):dark,(0,1):cloth,(1,1):metal,
         (2,1):lining,(3,1):lining,(5,1):metal,(6,1):metal},
        {(0,1):body,(1,1):body,(2,1):cloth,(3,0):metal,(4,0):metal,(5,0):cloth,
         (7,1):dark,(3,2):dark,(2,2):lining,(3,1):metal,(6,2):lining},
        {(0,1):body,(1,1):body if i==6 else cloth,(5,2):lining,(3,0):metal,
         (7,1):dark,(3,2):dark,(2,1):lining,(0,2):cloth},
        {(0,1):body,(1,1):cloth,(2,1):(light,"E6CAAB","FFFFFF"),(7,0):body,
         (7,2):lining,(3,0):metal,(7,1):dark,(3,2):dark,(4,1):cloth}
    )[i%4])
    assert not set(cells).intersection({(0,0),(1,0),(2,0)} | ({(7,2)} if role=="mage" else set()))
    palettes.TEX_OUT = HERE / "work"
    return palettes._apply_map(role+"_texture.png",cells,f"swatch-{i}.png")

if __name__ == "__main__":
    for i in range(12):
        print(swatches(i))
