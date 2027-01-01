"""Preserve source plates for B02–06. Address the shared B01 movies by digest."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile
from stories import H,P,L,S,TAKES,CAM,MUSIC,HOME,SOUND,digest,storage

INDEX = 'sources.json'


def required():
    yield from (HOME/f'B01-60-{g}.mov' for g in 'WV')
    yield from (SOUND/(k+'.wav') for k in ('location','character','foley','effects'))


def components(takes):
    for folder in [H,P,L,S]:
        yield folder/'source.mov'
    for folder in [H,P,S,TAKES/'inserts/line-paced',TAKES/'guests/cut01/13']:
        yield folder/'contacts.wav'
    for name in ['ruler','lock','seat','paws','look']:
        yield S/'stems'/(name+'.wav')
    for name in ['key-primary','parachute','pin-lands','distance-line']:
        yield H/'stems'/(name+'.wav')
    yield TAKES/'guests/cut01/09/layers/W-brass.png'
    yield CAM/'canal16a/W120.png'
    for name in ['assemble','mix','deliver','stories','captions','check_stories','story_sources']:
        yield Path('creative/editing-projects')/(name+'.py')
    yield Path('creative/music/stories.json')
    for score in MUSIC.values():
        path=takes/(score['cue']+'.wav')
        if digest(path)!=score['sha256']:
            raise ValueError(path)
        yield path


def verify(path):
    with ZipFile(path) as z:
        info=json.loads(z.read(INDEX))
        if sorted(z.namelist())!=sorted([INDEX,*info['files']]):
            raise ValueError('Unexpected or duplicate archive entries')
        for name,expected in info['files'].items():
            p=Path(name)
            if p.is_absolute() or p.drive or '..' in p.parts or p.as_posix()!=name:
                raise ValueError('Invalid relative path')
            with z.open(name) as f:
                if hashlib.file_digest(f,'sha256').hexdigest()!=expected:
                    raise ValueError(name)
    if {p.name:digest(p) for p in required()}!=info['shared']:
        raise ValueError('Check the B01 masters and location, character, Foley and effects stems')
    print(len(info['files']),'sources and',len(info['shared']),'shared files verified',path.stat().st_size,'bytes')


def create(path,takes):
    storage(path.parent)
    pairs={}
    for file in components(takes):
        name=('takes/'+file.name) if file.parent==takes else file.as_posix()
        if file.is_absolute() and file.parent!=takes:
            raise ValueError(file)
        if '..' in Path(name).parts or name in pairs:
            raise ValueError(name)
        pairs[name]=file
    info={'files':{k:digest(v) for k,v in pairs.items()},
          'shared':{p.name:digest(p) for p in required()}}
    with ZipFile(path,'x',allowZip64=True) as z:
        for name,file in pairs.items():
            z.write(file,name)
        z.writestr(INDEX,json.dumps(info,indent=2)+'\n')
    verify(path)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('--takes',type=Path)
    args=parser.parse_args()
    if args.takes:
        create(args.archive,args.takes)
    else:
        verify(args.archive)
