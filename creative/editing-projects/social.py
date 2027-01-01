"""Reframe B02 through B06 on their original 24 Hz clock. Only --export writes full size."""
import argparse
import csv
import ctypes
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import subprocess as sp
import sys
from typing import NamedTuple

sys.dont_write_bytecode = True
from assemble import FF, GATES, RATE, SHOTS, digest
from stories import CUTS, LENGTH, length
from PIL import Image, ImageChops, ImageDraw, ImageStat

# Apertures in the delivered story, before scaling. Every crop has exact
# destination proportions. A shot can change camera only at an indexed cut.
class View(NamedTuple):
    camera: str
    x: int
    y: int
    w: int
    h: int
    inset: int = 0  # horizontal margin on each side at 1080 wide


def portrait(s=420, f=284):
    return View('V', 0, s, 1080, 1080), View('V', 0, f, 1080, 1350)


CASE = View('W', 420, 0, 1080, 1080), View('W', 528, 0, 864, 1080)
# A 1:1 view cannot hold both Pip's tail and the full ruler and result.
# Fit those pixels on ink. Keep the same moving character and one plate.
SIZE = View('V', 0, 606, 1080, 1296, 90), portrait(420,570)[1]
FAIR = CASE[0], portrait()[1]
# Follow Pip's paw from B01 f1320 to f1334, before the sign turns.
# Both stories reach that same press at local f240. Keep 4:2:0 crops even.
KEY_Y = (126, 128, 136, 148, 164, 184, 206, 228, 250, 272, 292, 308, 320, 328, 330)
KEY = View('W', 584, KEY_Y[0], 750, 750), View('W', 658, KEY_Y[0], 600, 750)
# The tagline first faces camera at 1335. Only V shows the entire turn.
SIGN = portrait(420,104)
WALK = View('V', 0, 430, 1080, 1080), View('V', 0, 0, 1080, 1500, 54)
PLANS = {
    'B02': [(0,'crossing',portrait()), (48,'flight',portrait()),
            (96,'Hanoi',CASE), (142,'descent',CASE), (169,'landing',CASE),
            (216,'distance hold',portrait(590,570)), (264,'signature',SIGN)],
    'B03': [(0,'study hold',portrait()), (48,'beads',portrait()),
            (196,'result',CASE), (240,'key',KEY), (255,'signature',SIGN)],
    'B04': [(0,'Survey',CASE), (40,'two metres',(View('V',0,138,1080,1080),View('V',8,0,1064,1330))),
            (80,'estimate',portrait(840,516)), (168,'hinge',CASE),
            (182,'walk',WALK), (286,'signature',SIGN)],
    'B05': [(0,'Pip',portrait()), (36,'guess',CASE), (68,'measure',SIZE),
            (116,'score hold',CASE), (118,'Grove',CASE), (160,'banks',portrait()), (208,'paw',portrait()),
            (232,'key',KEY), (255,'signature',SIGN)],
    'B06': [(0,'offer',FAIR), (33,'review',FAIR), (98,'receipt',portrait()),
            (168,'koi',portrait()), (240,'city',portrait(532,350)), (288,'signature',SIGN)],
}
PROOF = {
    'B02': [125,141,155,190,191,223,320],
    'B03': [94,106,147,186,218,248,253,256,258,320],
    'B04': [60,104,124,164,176,243,253,320],
    'B05': [83,92,93,105,106,249,253,256,258,280,330],
    'B06': [42,99,135,198,210,220,264,330],
}


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def headroom():
    """Windows system commit in GiB. Keep the same floor for pilots and masters."""
    if sys.platform == 'win32':
        class Counters(ctypes.Structure):
            _fields_ = [('cb', ctypes.c_uint32), ('pages', ctypes.c_size_t * 10),
                        ('counts', ctypes.c_uint32 * 3)]
        info = Counters()
        info.cb = ctypes.sizeof(info)
        if not ctypes.windll.psapi.GetPerformanceInfo(ctypes.byref(info), info.cb):
            raise ctypes.WinError()
        total, limit, *rest = info.pages
        free = (limit - total) * rest[-1] / 2**30
        if free < 7:
            raise OSError(f'Only {free:.2f} GiB free commit. Need 7 GiB.')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def streams(path, size):
    """Check presentation times, including AAC priming, independently of frame count."""
    command = ['ffprobe', '-v', 'error', '-threads', '1', '-show_streams', '-show_packets',
               '-show_data_hash', 'sha256', '-show_entries',
               'packet=stream_index,pts,dts,duration,data_hash:packet_side_data',
               '-of', 'json', str(path)]
    info = json.loads(sp.check_output(command))
    v, a = info['streams']
    require((v['codec_name'], v['width'], v['height'], v['pix_fmt']) ==
            ('h264', *size, 'yuv420p'), f'{path} picture')
    require(v['avg_frame_rate'] == v['r_frame_rate'] == '24/1' and
            v['time_base'] == '1/24000' and int(v['nb_frames']) == LENGTH and
            int(v['duration_ts']) == LENGTH*1000 and v['color_space'] == 'bt709', f'{path} clock or colour')
    require((a['codec_name'], a['time_base'], a['channels'], int(a['duration_ts'])) ==
            ('aac', '1/48000', 2, LENGTH*2000) and int(a['start_pts']) == int(v['start_pts']) == 0,
            f'{path} audio')
    times = sorted(p['pts'] for p in info['packets'] if p['stream_index'] == v['index'])
    require(times == list(range(0, LENGTH*1000, 1000)), f'{path} missing or repeated video PTS')
    packets = [p for p in info['packets'] if p['stream_index'] == a['index']]
    require(packets and all(p.get('data_hash', '').startswith('SHA256:') for p in packets),
            f'{path} missing audio hashes')
    return hashlib.sha256(json.dumps(packets, sort_keys=True).encode()).hexdigest()


def originals(folder, story):
    """Reject stale pictures and tables that change any pause, take or reveal."""
    expected = []
    for part in CUTS[story]:
        take, first, _, mode = part
        for i in range(length(part)):
            expected.append((take, first if mode.endswith('-still') else first+i, mode))
    require(len(expected) == LENGTH == 360, story)
    inputs, hashes, tables = {}, {}, {}
    for gate in 'WV':
        stem = story+'-15-'+gate
        path = folder/(stem+'.mp4')
        proof = folder/'checks'/stem
        data = read(proof.with_suffix('.json'))
        with proof.with_suffix('.csv').open(encoding='utf-8-sig', newline='') as rows:
            table = list(csv.DictReader(rows))
        require([int(r['frame']) for r in table] == list(range(LENGTH)), stem+' table length')
        require([(r['take'], int(r['absolute_source_frame']), r['framing']) for r in table] ==
                expected, stem+' edit mismatch')
        require(digest(path) == data['sha256'], stem+' source digest')
        inputs[gate], hashes[gate], tables[gate] = path, data['sha256'], table
        audio = streams(path, GATES[gate])
        if gate == 'W':
            reference = audio
        else:
            require(audio == reference, stem+' different audio packet payloads or times')
    return inputs, hashes, tables, audio


@lru_cache(maxsize=None)
def reel(folder, camera, label):
    path = folder/(camera+'-'+label+'.mov')
    info = read(path.with_suffix('.json'))
    lo, hi = SHOTS[label]
    require((info['gate'], info['shot'], info['start'], info['end']) == (camera, label, lo, hi)
            and len(info['rgb']) == hi-lo and digest(path) == info['sha256'], path)
    return path, info


class Shot(NamedTuple):
    first: int
    end: int
    beat: str
    view: View
    source: Path
    seek: int
    digest: str

    def at(self, frame):
        if self.beat == 'key':
            return self.view._replace(y=KEY_Y[max(0, frame-240)])
        return self.view

    def top(self):
        # FFmpeg counts n from zero downstream of trim. Use identical integers
        # for the crop and the evidence table, including the f232–239 hold.
        y = str(self.at(self.end-1).y)
        if self.beat == 'key':
            for i in range(self.end-2, self.first-1, -1):
                if self.at(i).y != self.at(i+1).y:
                    y = f'if(lte(n,{i-self.first}),{self.at(i).y},{y})'
        return y


def plan(story, gate, inputs, hashes, tables, reels):
    layout = PLANS[story]
    size = GATES[gate]
    points = [s[0] for s in layout] + [LENGTH]
    require(points[0] == 0 and points == sorted(set(points)), 'Unordered cuts')
    for i, (start, beat, views) in enumerate(layout):
        end = points[i+1]
        view = views[0 if gate == 'S' else 1]
        cam, x, y, w, h, inset = view
        require(0 <= x < x+w <= GATES[cam][0] and 0 <= y < y+h <= GATES[cam][1]
                and inset >= 0 and inset%6 == 0 and w*size[1] == h*(size[0]-2*inset), (story, gate, beat, view))
        rows = tables[cam][start:end]
        take = rows[0]['take']
        index = int(rows[0]['absolute_source_frame'])
        require(all(r['take'] == take and r['framing'] == rows[0]['framing'] for r in rows), beat)
        src, seek, sha = inputs[cam], start, hashes[cam]
        if reels and take == 'B':
            label, = [k for k, (lo, hi) in SHOTS.items() if lo <= index < hi]
            src, info = reel(reels, cam, label)
            sha, seek = info['sha256'], index-info['start']
            require(info['rgb'][seek:seek+len(rows)] == [r['rgb_sha256'] for r in rows],
                    f'{story} {gate} {beat} does not match lossless reel')
        shot = Shot(start, end, beat, view, src, seek, sha)
        require(all(0 <= shot.at(i).y <= GATES[cam][1]-h for i in range(start, end)), beat)
        yield shot


def blocks(cmd, count, nbytes):
    with sp.Popen(cmd, stdout=sp.PIPE) as proc:
        for _ in range(count):
            raw = proc.stdout.read(nbytes)
            if len(raw) != nbytes:
                raise IOError('Short frame from '+str(cmd))
            yield raw
        if proc.stdout.read(1) or proc.wait():
            raise IOError('Unexpected FFmpeg output '+str(cmd))


def frames(shot, size):
    _, x, _, w, h, inset = shot.view
    width, height = size
    inset = inset*width//1080
    # Whole-second seek + exact frame trim avoids fractional time rounding.
    seconds, offset = divmod(shot.seek, RATE)
    n = shot.end-shot.first
    colour = 'in_range=full' if shot.source.suffix == '.mov' else 'in_range=tv:in_color_matrix=bt709'
    chain = (f'trim=start_frame={offset}:end_frame={offset+n},setpts=PTS-STARTPTS,'
             f"crop={w}:{h}:{x}:'{shot.top()}':exact=1,scale={width-2*inset}:{height}:flags=lanczos+accurate_rnd:"
             f'{colour}:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p')
    if inset:
        chain += f',pad={width}:{height}:{inset}:0:color=0x0B1D35'
    cmd = [*FF, '-ss', str(seconds), '-i', str(shot.source), '-an', '-vf', chain,
           '-fps_mode', 'passthrough', '-threads', '1', '-f', 'rawvideo', '-']
    yield from blocks(cmd, n, width*height*3//2)


def encode(cuts, audio, dest, size):
    width, height = size
    # Tag the raw pipe at both ends. An untagged input can trigger a second
    # colour conversion in FFmpeg even when both pixel formats are yuv420p.
    colour = ['-colorspace', 'bt709', '-color_primaries', 'bt709',
              '-color_trc', 'bt709', '-color_range', 'tv']
    cmd = [*FF, '-f', 'rawvideo', '-video_size', f'{width}x{height}', '-framerate', '24',
           '-pix_fmt', 'yuv420p', *colour, '-i', '-', '-vn', '-threads', '1', '-i', str(audio),
           '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'copy', '-c:v', 'libx264', '-threads', '1',
           '-preset', 'veryfast', '-profile:v', 'high', '-crf', '14', '-g', '48',
           '-pix_fmt', 'yuv420p', *colour, '-video_track_timescale', '24000',
           '-fps_mode:v', 'passthrough', '-movflags', '+faststart', str(dest)]
    samples, checksums = [], []
    with sp.Popen(cmd, stdin=sp.PIPE) as encoder:
        for shot in cuts:
            headroom()
            for raw in frames(shot, size):
                samples.append(luma(raw, size))
                checksums.append(hashlib.sha256(raw).hexdigest())
                encoder.stdin.write(raw)
        encoder.stdin.close()
        if encoder.wait() or len(checksums) != LENGTH:
            raise IOError('Incomplete '+str(dest))
    return samples, checksums


def tiny(y):
    return y.resize((72, y.height*72//y.width), Image.Resampling.BOX)


def luma(raw, size):
    return tiny(Image.frombytes('L', size, raw[:size[0]*size[1]]))


def verify(movie, size, samples, marks, aac, sheet):
    headroom()
    require(streams(movie, size) == aac, 'AAC packets or timing changed')
    w, h = 360, 360*size[1]//size[0]
    page = Image.new('RGB', (4*w, ((len(marks)+3)//4)*(h+20)), '#071d32')
    label = ImageDraw.Draw(page)
    cmd = [*FF, '-i', str(movie), '-an', '-vf',
           f'scale={w}:{h}:flags=area:in_color_matrix=bt709,format=rgb24',
           '-fps_mode', 'passthrough', '-threads', '1', '-f', 'rawvideo', '-']
    errors, slot = [], 0
    for i, raw in enumerate(blocks(cmd, LENGTH, w*h*3)):
        img = Image.frombytes('RGB', (w, h), raw)
        # Compare the decoded frame with the actual crop fed to the encoder.
        # Both thumbnails use 709 studio luma. This is a gross mismatch check.
        y = tiny(img.convert('L', (0.182586, 0.614231, 0.062007, 16.0)))
        low, high = y.getextrema()
        require(high-low > 40, f'Blank or flat frame {i}')
        error = ImageStat.Stat(ImageChops.difference(samples[i], y)).mean[0]
        require(error < 4, f'Decoded picture mismatch at {i}, MAE {error:.2f}')
        errors.append(round(error, 4))
        if i in marks:
            x, top = slot%4*w, slot//4*(h+20)
            page.paste(img, (x, top))
            label.text((x+4, top+h+2), f'{movie.stem}   f{i:03}   {i/RATE:.3f} s', fill='white')
            slot += 1
    require(slot == len(marks), 'Incomplete review sheet')
    page.save(sheet, quality=95, subsampling=0)
    return errors


def render(args, story, gate, original):
    inputs, hashes, tables, aac = original
    headroom()
    cuts = list(plan(story, gate, inputs, hashes, tables, args.reels))
    marks = set(PROOF[story])
    for shot in cuts:
        marks.update([shot.first, shot.end-1])
    size = GATES[gate] if args.export else tuple(v//3 for v in GATES[gate])
    stem = story+'-15-'+gate+('' if args.export else '-pilot')
    movie = args.output/(stem+'.mp4')
    proof = args.output/'checks'/stem
    for path in [movie, *(proof.with_suffix(ext) for ext in ('.csv','.json','.jpg'))]:
        if path.exists():
            raise FileExistsError(path)
    samples, yuv = encode(cuts, inputs['V'], movie, size)
    errors = verify(movie, size, samples, marks, aac, proof.with_suffix('.jpg'))
    with proof.with_suffix('.csv').open('x', newline='', encoding='utf-8') as out:
        writer = csv.writer(out)
        writer.writerow(['frame','take','absolute_source_frame','framing','beat','camera',
                         'source','file_frame','x','y','width','height','inset_per_side_at_1080','story_rgb_sha256',
                         'input_yuv420p_sha256','decoded_luma_mae'])
        for s in cuts:
            for i in range(s.first, s.end):
                row = tables[s.view.camera][i]
                writer.writerow([i,row['take'],row['absolute_source_frame'],row['framing'],s.beat,
                                 s.view.camera,s.source.name,s.seek+i-s.first,*s.at(i)[1:],
                                 row['rgb_sha256'],yuv[i],errors[i]])
    report = dict(file=movie.name, sha256=digest(movie), frames=LENGTH, fps=RATE, size=size,
                  mode='export' if args.export else 'pilot', sources={s.source.name:s.digest for s in cuts},
                  stories=hashes, audio=inputs['V'].name, stereo_hz=48000, audio_packet_sha256=aac,
                  verified_frame_pts=True, max_luma_mae=max(errors), review_frames=sorted(marks),
                  cuts=[dict(first=s.first, end=s.end, beat=s.beat, view=s.view,
                             top=[s.at(i).y for i in range(s.first,s.end)] if s.beat == 'key' else s.view.y)
                        for s in cuts])
    with proof.with_suffix('.json').open('x', encoding='utf-8') as out:
        json.dump(report, out, indent=2)
        out.write('\n')
    print(movie, len(yuv), 'frames, AAC exact, max thumbnail MAE', max(errors), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stories_dir', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--reels', type=Path, help='Optional B01 work02 W/V lossless reels with JSON')
    parser.add_argument('--stories', nargs='+', choices=sorted(PLANS), default=sorted(PLANS))
    parser.add_argument('--gates', choices=['S','F','SF'], default='SF')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--pilot', action='store_true', help='360-pixel review copies')
    mode.add_argument('--export', action='store_true', help='1080-pixel private masters')
    args = parser.parse_args()
    headroom()
    (args.output/'checks').mkdir(parents=True, exist_ok=True)
    for story in args.stories:
        original = originals(args.stories_dir, story)
        for gate in args.gates:
            render(args, story, gate, original)


if __name__ == '__main__':
    main()
