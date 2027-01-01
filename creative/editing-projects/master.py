"""Join the signed-off B01 picture and mix without re-encoding either stream."""
import argparse
from pathlib import Path
import csv
import json
import subprocess as sp
from assemble import FF, RATE, GATES, digest, probe, storage


def payload(path, stream):
    result = sp.check_output([*FF, '-i', str(path), '-map', '0:'+stream+':0',
                              '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-'])
    token = result.decode('ascii').strip().split('=', 1)[1]
    if len(token) != 64:
        raise ValueError('Invalid stream checksum')
    return token


def pair(picture, audio, output, gate, check):
    name = 'B01-60-'+gate
    src = picture/(name+'.mov')
    dest = output/src.name
    log = dest.with_suffix('.json')
    with src.with_suffix('.csv').open(newline='') as file:
        rows = list(csv.DictReader(file))
    if [int(r['source_frame']) for r in rows] != list(range(60*RATE)):
        raise ValueError('Unexpected source timeline')
    if not check:
        storage(output)
        if log.exists() or dest.exists():
            raise FileExistsError(dest)
        sp.run([*FF, '-i', str(src), '-i', str(audio), '-map', '0:v:0', '-map', '1:a:0',
                '-c', 'copy', '-movflags', '+faststart', str(dest)], check=True)
    video, sound = probe(dest)
    if (video['width'],video['height']) != GATES[gate] or video['pix_fmt'] != 'gbrp':
        raise ValueError('Picture mismatch')
    if int(video['nb_frames']) != len(rows) or video['avg_frame_rate'] != f'{RATE}/1':
        raise ValueError('Unexpected frame count or frame rate')
    if sound['codec_name'] != 'pcm_s24le' or int(sound['sample_rate']) != 48000 or sound['channels'] != 2:
        raise ValueError('Expected stereo 48 kHz 24-bit PCM')
    for stream in (video, sound):
        if float(stream['start_time']) != 0 or float(stream['duration']) != 60:
            raise ValueError('Timing mismatch')
    evidence = {'file':dest.name,'frames':len(rows),'rate':RATE,'sha256':digest(dest)}
    for key, before in [('v', src), ('a', audio)]:
        clean = payload(before, key)
        if payload(dest, key) != clean:
            raise ValueError('Stream bytes changed')
        evidence[key+'_packet_sha256'] = clean
    if check:
        if json.loads(log.read_text()) != evidence:
            raise ValueError('Archive has changed')
    else:
        with log.open('x') as f:
            json.dump(evidence, f, indent=2)
    print(name, evidence['sha256'], flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('picture', type=Path)
    p.add_argument('audio', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--check', action='store_true')
    args = p.parse_args()
    if not args.check:
        args.output.mkdir(exist_ok=True, parents=True)
    for g in 'WV':
        pair(args.picture, args.audio, args.output, g, args.check)
