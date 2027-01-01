"""Verify the stereo delivery against the checked clean picture and game contacts."""
from pathlib import Path
from subprocess import check_output
import json
import sys

import numpy as np

cut, delivery = map(Path, sys.argv[1:])
reference = json.loads(Path('design-log/compass/companions-alignment.json').read_text('utf8'))
observed = json.loads((cut/'alignment.json').read_text('utf8'))
assert observed['marks'] == reference['marks'] and len(observed['marks']) == 24
assert max(map(abs, observed['offsetSamples'])) <= 1
clean = cut/'Six-small-friendships.mp4'


def video(path):
    return check_output(['ffmpeg', '-v', 'error', '-xerror', '-i', str(path), '-map', '0:v:0',
                         '-c:v', 'copy', '-f', 'hash', '-hash', 'sha256', '-'])


def pcm(path):
    data = check_output(['ffmpeg', '-v', 'error', '-xerror', '-i', str(path), '-map', '0:a:0',
                         '-ar', '48000', '-ac', '2', '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4').reshape(-1, 2)


info = json.loads(check_output(['ffprobe', '-v', 'error', '-count_frames', '-show_streams',
                                '-of', 'json', str(delivery)]))
v, a = info['streams']
assert (v['codec_name'], v['width'], v['height'], int(v['nb_read_frames'])) == ('h264', 1920, 1080, 720)
assert v['avg_frame_rate'] == '30/1' and video(clean) == video(delivery)
assert (a['codec_name'], a['channels'], a['sample_rate']) == ('aac', 2, '48000')
assert all(float(s['start_time']) == 0 and abs(float(s['duration'])-24) < .001 for s in (v, a))
decoded = pcm(delivery)
master = pcm(cut/'friends.wav')
n = 24*48000
assert n <= len(decoded) < n+1024 and len(master) == n
assert np.isfinite(decoded).all() and np.max(np.abs(decoded)) < 1
assert np.any(decoded[:, 0] != decoded[:, 1])
lags = []
for _, ms, _, _, _ in reference['marks'][::4]:
    start = ms*48
    # Compare both channels to the production mix and resolve the contact to one sample.
    expected = master[start:start+80160]
    def distance(lag):
        return np.mean((expected-decoded[start+lag:start+lag+len(expected)])**2)
    lag = min(range(-8, 9), key=distance)
    assert abs(lag) <= 1 and distance(lag) < .025*np.mean(expected**2)
    lags.append(lag)
print('Same checked picture, 720 frames, stereo AAC. Sample offsets', lags)
