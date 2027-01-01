"""Archive editable reels, exact cue sources and the editing tools, then read them back.

No signed downloads, save files, host paths, database extracts or whole scratch
directories belong here. Recover into a separate, clean copy of the repository.
"""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

from assemble import GATES, SHOTS, digest, verified, storage, TAKES
from mix import locate
from short_audio import TAKES as SCORES


def collect(reels, music):
    result = {}
    def add(name, path):
        if name in result or name.startswith('/') or '..' in Path(name).parts:
            raise ValueError(name)
        if not path.is_file():
            raise FileNotFoundError(path)
        result[name] = path

    for gate in GATES:
        for label in SHOTS:
            clip, hashes = verified(reels, label, gate)
            a,b = SHOTS[label]
            if len(hashes) != b-a:
                raise ValueError(label)
            for part in (clip,clip.with_suffix('.json')):
                add('B01/reels/'+part.name,part)
    for tag, path in locate(music).items():
        add('B01/takes/'+tag+'.wav',path)
    for duration, expected in SCORES.items():
        file, = [p for p in music.glob('*.wav')
                 if p.stat().st_size==44+48000*4*duration and digest(p)==expected]
        add(f'B01/takes/score-{duration}.wav',file)
    for relative in ('bridge-film/take01/contacts.wav','guests/cut01/09/contacts.wav',
                     'guests/cut01/13/contacts.wav','inserts/edit01/contacts.wav',
                     'inserts/scale-take01/stems/score-lands.wav'):
        p=TAKES/relative
        add(p.as_posix(),p)
    for name in ('ruler','lock','seat','paws','look','canal'):
        p=TAKES/'bridge-film/take01/stems'/(name+'.wav')
        add(p.as_posix(),p)
    for name in ('pip-paw-0','pip-paw-1','key-clasp-2','bridge-seat-2','rail-tick-1','water-step-1'):
        p=Path('assets/contact')/(name+'.mp3')
        add(p.as_posix(),p)
    for name in ('audio/sky-0','audio/sky-1','audio/sky-2','fields/petalreach-1'):
        p=Path('assets')/(name+'.mp3')
        add(p.as_posix(),p)
    for directory in ('editing-projects','quality-control','music'):
        for p in sorted((Path('creative')/directory).iterdir()):
            if p.suffix in ('.py','.ps1','.mjs','.json','.md'):
                add(p.as_posix(),p)
    return result


def verify(dest):
    with zipfile.ZipFile(dest,'r') as z:
        expected=json.loads(z.read('B01/sha256.json'))
        names=list(expected)+['B01/sha256.json']
        if sorted(z.namelist())!=sorted(names):
            raise ValueError('Unexpected archive entries')
        for name, wanted in expected.items():
            with z.open(name) as f:
                if hashlib.file_digest(f,'sha256').hexdigest()!=wanted:
                    raise IOError(name)
        print(len(expected),'files read back and verified',dest.stat().st_size,'bytes',flush=True)


def create(reels,music,dest):
    storage(dest.parent)
    files=collect(reels,music)
    inventory={k:digest(v) for k,v in files.items()}
    with zipfile.ZipFile(dest,'x',allowZip64=True) as z:
        for name,path in files.items():
            z.write(path,name)
        z.writestr('B01/sha256.json',json.dumps(inventory,indent=2)+'\n')
    verify(dest)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('--reels',type=Path)
    p.add_argument('--sources',type=Path,default=Path('../../outputs/score'))
    p.add_argument('--verify',action='store_true')
    args=p.parse_args()
    if args.verify:
        verify(args.archive)
    elif args.reels:
        create(args.reels,args.sources,args.archive)
    else:
        p.error('Select a reel directory or verify an existing archive.')
