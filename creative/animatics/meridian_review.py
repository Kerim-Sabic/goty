"""Contact prints and silent, native-size B01 proxies. Run from project root."""
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops, ImageStat

root = Path(__file__).resolve().parents[2]
film = root / '.cache/quality/mesa/film'
base = (film / 'meridian').resolve()
take = (base / sys.argv[1]).resolve()
assert take.parent == base and take.is_dir()
font = ImageFont.truetype(str(root / 'assets/fonts/Black.ttf'), 16)
ink = '#10223A'

def label(im, x, y, title):
    ImageDraw.Draw(im).text((x, y), title, font=font, fill='#FFE2A3')

def fit(im, size):
    out = Image.new('RGB', size, ink)
    im.thumbnail(size, Image.Resampling.LANCZOS)
    out.paste(im, ((size[0]-im.width)//2, (size[1]-im.height)//2))
    return out

def proxy(g):
    frames = [take / f'{g}{i}.png' for i in range(528,576)]
    with Image.open(frames[0]) as im:
        size = im.size
    movie = take / (g+'.mp4')
    run = subprocess.run
    run(['ffmpeg','-v','error','-n','-threads','2','-framerate','24','-start_number','528',
         '-i',str(take/(g+'%03d.png')),'-frames:v','48','-an','-filter_threads','1',
         '-vf','scale=out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-threads','2',
         '-crf','14','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-movflags','+faststart',str(movie)], check=True)
    data = json.loads(run(['ffprobe','-v','error','-show_streams','-of','json',str(movie)],
                          check=True,capture_output=True).stdout)
    stream, = data['streams']
    assert (stream['width'],stream['height']) == size
    assert stream['avg_frame_rate']=='24/1' and float(stream['duration'])==2
    p = subprocess.Popen(['ffmpeg','-v','error','-threads','2','-i',str(movie),'-filter_threads','1',
                          '-pix_fmt','rgb24','-threads','1','-f','rawvideo','-'], stdout=subprocess.PIPE)
    errors = []
    prev = None
    cell = (160,90) if g=='W' else (90,160)
    sheet = Image.new('RGB',(cell[0]*8,cell[1]*6))
    for i,path in enumerate(frames):
        view = Image.frombytes('RGB',size,p.stdout.read(3*size[0]*size[1]))
        if prev is not None:
            assert ImageChops.difference(prev,view).getbbox()
        prev = view
        with Image.open(path) as im:
            errors.append(sum(ImageStat.Stat(ImageChops.difference(im.convert('RGB'),view)).mean)/3)
        sheet.paste(fit(view,cell),(i%8*cell[0],i//8*cell[1]))
    assert not p.stdout.read(1) and p.wait()==0
    sheet.save(take/(g+'-motion.png'))
    print(g, size, '48 decoded frames, max mean absolute RGB error', round(max(errors),3))

def cuts():
    pilot = root/'.cache/quality/claude/landing/pilot-2/selects/f576.png'
    sheet = Image.new('RGB',(1668 if pilot.exists() else 1336,568),ink)
    for i,f in enumerate((527,528,551,575)):
        x = 8+i*332
        label(sheet,x,6,'B01    /    '+str(f))
        for g,y,box in [('W',32,(320,180)),('V',224,(320,320))]:
            folder = film/'optixStory01' if f==527 else take
            sheet.paste(fit(Image.open(folder/f'{g}{f}.png'),box),(x,y))
    if pilot.exists():
        label(sheet,1336,6,'576    /    pilot • crop + full')
        with Image.open(pilot) as im:
            sheet.paste(fit(im.crop((0,157,360,360)),(320,180)),(1336,32))
            sheet.paste(fit(im,(320,320)),(1336,224))
    sheet.save(take/'cut.png')

def boards():
    # Legacy game stills for composition only. Preserve uniform pixel scale.
    refs = [
        ('09    Touchdown','touchdown/aim', (.5,.37), 'Track the canopy'),
        ('10    To Scale','launch/tall-07-pip', (.5,.525), 'Ball to Pip'),
        ('11    One Line','line/390-en-mid', (.5,.48), 'Follow the bend'),
        ('12    Lockpick','lockpick/en-5-read', (.5,.37), 'Hold the clue colours')]
    sheet = Image.new('RGB',(1336,776),ink)
    label(sheet,10,8,'B01    /    FRAMING STUDIES      •      Archive references only')
    for i,(title,path,(u,v),note) in enumerate(refs):
        x = 8+i*332
        label(sheet,x,42,title)
        im = Image.open(root/('design-log/'+path+'.png')).convert('RGB')
        w,h = im.size
        y = round(v*h-9*w/32)
        sheet.paste(fit(im.crop((0,y,w,y+round(9*w/16))),(320,180)),(x,74))
        sheet.paste(fit(im,(320,454)),(x,272))
        label(sheet,x,740,note)
    sheet.save(take/'boards.png')

if __name__=='__main__':
    log = [json.loads(line) for line in (take/'flight.jsonl').read_text().splitlines()]
    assert [(row['f'],row['g']) for row in log] == [(f,g) for f in range(528,576) for g in 'WV']
    for g in 'WV':
        rows = [row for row in log if row['g']==g]
        for row in rows[-16:]:
            for marker in ['nose','tail','flag']:
                assert all(.04 < v < .96 for v in row[marker]), (marker,row)
        print(g, 'start',rows[0]['centre'],rows[0]['diameter'],'exit', rows[-1]['centre'])
    boards()
    cuts()
    for g in 'WV':
        proxy(g)
