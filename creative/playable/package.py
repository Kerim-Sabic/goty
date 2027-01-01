"""Package audited, standalone games and a local review gallery."""
from pathlib import Path
from base64 import b64encode
from html import escape
import argparse
import hashlib
import json
import zipfile

CARDS = {
    'scale':('To Scale','How tall is Pip?'),
    'line':('One Line','Join the numbers in order.'),
    'touchdown':('Touchdown','Can you land in Cape Town?'),
    'perfect':('Perfect','Match the gold angle.'),
    'nobody':('Nobody Said That','Find a bird that can’t fly.'),
    'top':('Top That','Which state is bigger?'),
}

ARCADE = {
    'angle':('Instinct · Angle','Can you make a 137° angle?'),
    'discovery':('Nobody Said That','Which kitchen tool would nobody think of?'),
    'landing':('Instinct · Landing','Where will the ball land?'),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def archive(output,items):
    with zipfile.ZipFile(output,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,content in items.items():
            info=zipfile.ZipInfo(name,(2027,1,1,0,0,0))
            info.compress_type=zipfile.ZIP_DEFLATED
            info.external_attr=0o100644 << 16
            info.create_system=3
            z.writestr(info,content)
    with zipfile.ZipFile(output) as z:
        if z.namelist()!=list(items) or any(z.read(k)!=v for k,v in items.items()):
            raise IOError(output)


def package(build,checks,out):
    games=json.loads((build/'inventory.json').read_text())
    evidence=json.loads((checks/'report.json').read_text())
    ids=sorted(game['id'] for game in games)
    if ids==sorted(ARCADE):
        gameset=ARCADE
        heading='Three puzzles to try'
        intro='Play offline. Try the kitchen challenge in English, Bosnian, Croatian or Serbian. Angle and Landing use English.'
    elif ids==sorted(CARDS):
        gameset=CARDS
        heading='Six ways to play'
        intro='Choose a game. Play offline as often as you like. These previews keep no scores or personal data.'
    else:
        raise ValueError('Expected the complete arcade or original pack')
    preview=out/'gallery'
    individual=out/'individual'
    out.mkdir(parents=True,exist_ok=False)
    individual.mkdir()
    preview.mkdir()
    cards=[]
    summary=[]
    for key,(name,headline) in gameset.items():
        record,=[item for item in games if item['id']==key]
        html=(build/(key+'.html')).read_bytes()
        expected=sha(html)
        if expected!=record['sha256'] or len(html)!=record['bytes']:
            raise ValueError(key)
        for path,value in record['inputs'].items():
            if sha(Path(path).read_bytes())!=value:
                raise ValueError('Rebuild after editing '+path)
        for engine in ('chromium','webkit'):
            run,=[t for t in evidence if t['name']==engine and t['id']==key]
            if run['sha256']!=expected or [s['stage'] for s in run['sizes']]!=['open','result','landscape','replay','reload']:
                raise ValueError('Test this version in '+engine)
        (preview/(key+'.html')).write_bytes(html)
        image=(checks/('webkit-'+key+'-open.png')).read_bytes()
        (preview/(key+'.png')).write_bytes(image)
        target=individual/('witlands-'+key+'.zip')
        archive(target,{'index.html':html})
        summary.append(dict(game=key,html=len(html),sha256=expected,zip=target.stat().st_size,
                            zip_sha256=sha(target.read_bytes())))
        cards.append(f'<a href="{key}.html"><img src="{key}.png" alt="" width="160" height="284">'
                     f'<span>{name}<strong>{headline}</strong><b>Play →</b></span></a>')
    fonts=[]
    credits=[]
    for face,license_name in (('Onest','onest'),('Bricolage','bricolagegrotesque')):
        data=b64encode((Path('assets/fonts')/(face+'.ttf')).read_bytes()).decode('ascii')
        fonts.append('@font-face{font-family:'+face+';src:url(data:font/ttf;base64,'+data+') format("truetype")}')
        credits.append(escape((Path('licenses')/(license_name+'-OFL.txt')).read_text(encoding='utf8')))
    site="""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'">
<title>Try Witlands</title>
<style>"""+'\n'.join(fonts)+"""
*{box-sizing:border-box}body{font:16px/1.4 Onest,system-ui,sans-serif;color:#e8f9ff;background:#08223b;margin:0}
main{margin:auto;max-width:1080px;padding:clamp(12px,3vw,38px)}
header{color:#ffda73;font:800 22px/1 Bricolage,sans-serif;text-shadow:0 2px #855114}
h1{font-family:Bricolage,sans-serif;font-size:clamp(29px,6vw,60px);line-height:1.05;letter-spacing:-.04em;margin:12px 0}
p{color:#b7d4e3;margin:14px 0 24px}
section{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(100%,287px),1fr))}
a{display:flex;align-items:center;gap:14px;border-radius:20px;text-decoration:none;color:#b7dce8;
border:1px solid #396080;padding:12px;background:linear-gradient(135deg,#12324a,#12475f)}
a:hover{border-color:#ffe3a0}a:focus-visible{outline:3px solid #ffe298;outline-offset:4px}
span{font-size:14px;font-weight:600}strong{display:block;font-family:Bricolage,sans-serif;color:#fff6df;font-size:clamp(18px,2vw,24px);line-height:1.12;margin:6px 0 14px}
b{display:inline-block;font-size:16px;color:#ffe193}
img{width:46%;height:auto;border-radius:10px;box-shadow:0 4px 14px #04152388}
</style>
<main><header>WITLANDS</header><h1>"""+heading+"""</h1>
<p>"""+intro+"""</p>
<section>"""+'\n'.join(cards)+"""</section>
<p>Use Back to return here. You can also open any individual game directly in a browser.</p></main><template id="licenses">"""+'\n'.join(credits)+"""</template></html>
"""
    (preview/'index.html').write_text(site,encoding='utf8',newline='\n')
    files={f.name:f.read_bytes() for f in sorted(preview.iterdir())}
    archive(out/'Witlands-playables.zip',files)
    (out/'sizes.json').write_text(json.dumps(summary,indent=2)+'\n')
    for row in summary:
        print(row['game'],row['html'],row['zip'])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('build','checks','out'):
        p.add_argument(key,type=Path)
    args=p.parse_args()
    package(args.build,args.checks,args.out)
