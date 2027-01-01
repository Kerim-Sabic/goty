"""Separate accessible sound captions for the dialogue-free B01 family."""
import argparse
from pathlib import Path
import subprocess as sp

# Timed independently to the five mixes. Frames are relative to the cut.
LABELS = {
    'music':('Playful music','Razigrana muzika','Razigrana glazba','Разиграна музика'),
    'river':('Water trickles','Žubor vode','Žubor vode','Жубор воде'),
    'ruler':('Ruler ticks','Klikovi na ravnalu','Klikovi na ravnalu','Кликтање лењира'),
    'span':('Bridge clicks into place','Most se uglavi','Most sjeda na mjesto','Мост належе уз клик'),
    'pads':('Little paws on wood','Šapice po drvetu','Šapice po drvu','Шапице по дрвету'),
    'drop':('A drop splashes','Kap pljusne','Kap pljusne','Кап пљусне'),
    'prop':('Propeller whirs','Zujanje propelera','Zujanje propelera','Зујање пропелера'),
    'chute':('Parachute opens','Padobran se otvara','Padobran se otvara','Падобран се отвара'),
    'points':('Score chimes','Zvuk bodova','Zvuk bodova','Звук поена'),
    'sketch':('Pencil on paper','Olovka po papiru','Olovka po papiru','Оловка по папиру'),
    'lock':('Vault dials click','Klikovi brave','Klikovi brave','Кликтање браве'),
    'light':('Lantern chimes','Zvuk lampiona','Zvuk lampiona','Звук лампиона'),
    'cloth':('Silk rustles','Šuštanje svile','Šuštanje svile','Шуштање свиле'),
    'key':('Key turns and latches','Ključ se okrene i klikne','Ključ se okrene i klikne','Кључ се окреће и кликне'),
    'silk':('Parachute opens','Šum padobrana','Šum padobrana','Шум падобрана'),
    'land':('Pin lands','Igla pada na kartu','Igla pada na kartu','Игла пада на карту'),
    'end':('Music fades','Muzika se stišava','Glazba se stišava','Музика се стишава'),
}
CUES = {
    60:[(0,61,'music'),(62,105,'river'),(205,263,'ruler'),(287,325,'span'),
        (326,369,'pads'),(454,493,'drop'),(508,561,'prop'),(598,632,'chute'),
        (656,690,'points'),(691,725,'sketch'),(729,764,'lock'),(866,918,'light'),
        (971,1015,'cloth'),(1320,1360,'key'),(1388,1439,'end')],
    45:[(0,54,'music'),(69,111,'river'),(157,209,'ruler'),(239,275,'span'),
        (276,315,'pads'),(406,446,'drop'),(453,503,'prop'),(550,583,'chute'),
        (584,616,'sketch'),(715,761,'light'),(958,997,'key'),(1031,1079,'end')],
    30:[(0,48,'music'),(50,95,'river'),(117,172,'ruler'),(199,239,'span'),
        (240,280,'pads'),(386,434,'light'),(598,644,'key'),(669,719,'end')],
    15:[(0,48,'music'),(85,139,'ruler'),(167,205,'span'),(206,247,'pads'),(312,359,'end')],
    6:[(0,44,'music'),(59,97,'span'),(101,143,'end')],
}


def stamp(frame):
    ms=round(frame*1000/24)
    return f'00:00:{ms//1000:02d}.{ms%1000:03d}'


STORIES = {
    'B02':[(0,48,'music'),(50,88,'prop'),(142,168,'silk'),(169,198,'land'),(313,359,'end')],
    'B03':[(0,48,'music'),(83,126,'sketch'),(150,183,'sketch'),(186,222,'points'),(240,282,'key'),(318,359,'end')],
    'B04':[(0,48,'music'),(85,132,'ruler'),(167,203,'span'),(204,240,'pads'),(310,359,'end')],
    'B05':[(0,48,'music'),(96,136,'points'),(178,214,'river'),(240,282,'key'),(312,359,'end')],
    'B06':[(0,48,'music'),(98,142,'light'),(203,247,'cloth'),(302,359,'end')],
}


def build(output,stories=False):
    output.mkdir(parents=True,exist_ok=False)
    count=0
    jobs=[(name,15,cues) for name,cues in STORIES.items()] if stories else [('B01',n,c) for n,c in CUES.items()]
    for name,seconds,cues in jobs:
        for idx,locale in enumerate(('en','bs','hr','sr')):
            parts=['WEBVTT']
            end=-1
            for start,stop,key in cues:
                label='['+LABELS[key][idx]+']'
                if not end<start<stop<24*seconds or len(label)*24/(stop-start)>18:
                    raise ValueError((locale,key))
                parts.append(f'{stamp(start)} --> {stamp(stop)}\n{label}')
                end=stop
            dest=output/f'{name}-{seconds}.{locale}.vtt'
            with dest.open('x',encoding='utf8',newline='\n') as f:
                f.write('\n\n'.join(parts)+'\n')
            actual=sp.check_output(['ffprobe','-v','error','-count_packets','-select_streams','s:0',
                                    '-show_entries','stream=nb_read_packets','-of','csv=p=0',str(dest)])
            if int(actual)!=len(cues):
                raise ValueError(dest)
            count+=len(cues)
    print(count,'cues verified')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--stories',action='store_true')
    args=parser.parse_args()
    build(args.out,args.stories)
