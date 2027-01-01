"""Weather Scribe paired cheer. Default check reads only the shipped art."""
import argparse
import hashlib
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT/'assets/cloudbreak-wear'
STAGE = ROOT/'.cache/quality/mesa/weather-scribe'
NAME = '1-cheer.webp'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(folder):
    # The wardrobe and isolated companion still use their original art.
    assert digest(ART/'1.webp') == 'a7ac181ccfd253784a21856e283beec46f4af2779d623a80ec29b7ab6562426e'
    assert digest(ART/'1-pet.webp') == '60ab67a1588063b7246d25ecf4fc11a105cacdf4e329eaf6fefdac482ceff1eb'
    sheet = Image.open(folder/NAME)
    assert sheet.format == 'WEBP' and sheet.mode == 'RGBA' and sheet.n_frames == 1
    assert sheet.size == (1024,768)
    toes, boots, borders, poses, hat = [], [], [], [], []
    for j in range(12):
        x,y = 256*(j%4), 256*(j//4)
        cell = sheet.crop((x,y,x+256,y+256))
        alpha = cell.getchannel('A')
        if folder == STAGE:
            with Image.open(folder/f'1-cheer-{j}.png') as raw:
                assert alpha.tobytes() == raw.getchannel('A').tobytes(), j
        poses.append(alpha.tobytes())
        l,t,r,b = alpha.getbbox()
        borders.append(min(l,t,256-r,256-b))
        toes.append(alpha.crop((176,135,256,256)).getbbox()[3]+134)
        boots.append(alpha.crop((85,185,159,256)).getbbox()[3]+184)
        # Blue enamel below the casting hand and immediately above the frog.
        hat.append(sum(n for n,(r,g,b,a) in cell.crop((177,145,251,211)).getcolors(5000)
                       if a>140 and b>r+45 and b>g+20))
    assert min(borders)>=8, borders
    assert poses[0]==poses[11] and len(set(poses))==11
    assert min(toes)>=241 and max(toes)-min(toes)<=1, toes
    assert min(boots)>=235 and max(boots)-min(boots)<=1, boots
    assert max(hat[0],hat[11])<10 and min(hat[5:9])>200, hat
    print('12 poses, border',min(borders),'frog',min(toes),max(toes),
          'boots',min(boots),max(boots),'held hat pixels',hat[6])
    print(NAME,digest(folder/NAME))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', action='store_true', help='pack and check the private render')
    args = parser.parse_args()
    if args.stage:
        sys.dont_write_bytecode = True
        sys.path.insert(0,str(ROOT/'art'))
        from petalreach import pack
        pack.OUT = pack.WORK = STAGE
        pack.pack(1,'-cheer')
    check(STAGE if args.stage else ART)
