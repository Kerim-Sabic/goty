"""Reconstruct the two interface contacts and the reveal from the game's observed source buffers."""
from pathlib import Path
import sys
import json
import wave
import numpy as np

root = Path(sys.argv[1])
take = json.loads((root/'take.json').read_text())
assert not take['proof'] and not take['errors']
assert take['frames'] == 168 and take['fps'] == 24
assert len(list(root.glob('[0-9][0-9][0-9].png'))) == take['frames']
assert len(take['contacts']) == 3
assert [c['frame'] for c in take['contacts']] == [33, 98, 98]
log = take['log']
assert len(log) == 10 and log[-1] == dict(seat=0, light=7, stage=5, **{'from':312, 'to':262})
rate = 48000
stems = np.zeros((2, rate*take['frames']//take['fps']))
for i,c in enumerate(take['contacts']):
    raw = np.fromfile(root/f'effect-{i}.f32', dtype='<f4')
    assert c['channels'] == 1 and raw.size == c['samples'] and c['args'] == []
    samples = np.interp(np.arange(0,len(raw),c['speed']*c['rate']/rate),np.arange(len(raw)),raw)
    offset = c['frame']*rate//take['fps']
    stems[int(i==2),offset:offset+len(samples)] += samples*c['amplitude']
    print(c['frame'], offset, len(samples), 'samples')
for name,pcm in zip(['buttons','koi','contacts'],[*stems,stems.sum(axis=0)]):
    peak = float(np.abs(pcm).max())
    assert 0 < peak < .98
    print(name, round(20*np.log10(peak),2), 'dBFS')
    with wave.open(str(root/(name+'.wav')),'wb') as f:
        f.setparams((1,2,rate,len(pcm),'NONE','not compressed'))
        f.writeframes(np.rint(pcm*32767).astype('<i2').tobytes())
