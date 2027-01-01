"""B01 shots 03–04, 24 fps from the native guest take. Run at the game root."""
import argparse
import csv
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from subprocess import PIPE, Popen, check_output, run
import wave

from PIL import Image

ROOT = Path('.cache/quality')
TAKE = ROOT / 'nabke/bridge-film/take01'
TARGET = ROOT / 'nabke/survey-cut'
CANAL = ROOT / 'mesa/film/canal16a'
HOUSING = ROOT / 'amrudin/film/shell01/instrument.png'
W, V = (1920, 1080), (1080, 1920)
START, OUT, FPS, SAMPLES = 120, 288, 24, 2000
FRAMES = range(START, OUT)
APERTURE = (690, 60, 540, 960)
LANCZOS = Image.Resampling.LANCZOS
FF = ['ffmpeg', '-v', 'error', '-nostdin', '-n', '-threads', '1',
      '-filter_threads', '1', '-filter_complex_threads', '1']


def csv_rows(name):
    with (TAKE / name).open(encoding='utf8', newline='') as stream:
        return list(csv.DictReader(stream))


def write_table(dest, rows):
    with dest.open('x', encoding='utf8', newline='') as stream:
        writer = csv.DictWriter(stream, list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def digest(raw):
    return sha256(raw).hexdigest()


def contact_reference(folder):
    # Half-open sample range. Keep the onset, even though the Lock tail
    # continues into the hinge in the longer game recording.
    first, stop = START * SAMPLES, OUT * SAMPLES
    with wave.open(str(TAKE / 'contacts.wav'), 'rb') as src:
        assert (src.getnchannels(), src.getsampwidth(), src.getframerate()) == (2, 3, 48000)
        src.setpos(first)
        data = src.readframes(stop-first)
    assert len(data) == (stop-first)*6
    name = folder / 'B01_contacts_120-288.wav'
    with wave.open(str(name), 'wb') as dest:
        dest.setparams((2, 3, 48000, stop-first, 'NONE', 'PCM'))
        dest.writeframes(data)
    with wave.open(str(name), 'rb') as check:
        assert check.readframes(stop-first+1) == data
    notes = []
    for mark in csv_rows('contacts.csv'):
        lo, hi = int(mark['first_sample']), int(mark['end_exclusive'])
        if hi <= first or lo >= stop:
            continue
        assert first <= lo < stop
        notes.append(dict(name=mark['name'], b01_frame=mark['frame_24'],
                          local_sample=lo-first, end_exclusive=min(hi, stop)-first,
                          original_end=hi, gain=mark['gain'], pan=mark['pan']))
    assert [c['name'].rsplit('-', 1)[0] for c in notes] == ['rail-tick']*11 + ['key-primary']
    assert stop-first-notes[-1]['local_sample'] == 1056
    write_table(folder / 'contacts.csv', notes)
    return dict(samples=stop-first, sha256_pcm=digest(data), starts=len(notes),
                lock_start=notes[-1]['local_sample'], next_source_sample=stop)


def source():
    """Decode every changed plate plus the excluded hinge witness, in order."""
    meta = json.loads((TAKE / 'capture.json').read_text(encoding='utf8'))
    verified = json.loads((TAKE / 'verified.json').read_text(encoding='utf8'))
    assert meta['observations']['last'] == dict(seed=0, guess=5, score=100)
    assert (verified['in'], meta['fps'], meta['W'], meta['H']) == (96, 24, 2160, 3840)
    gate = TAKE / 'gate.mov'
    assert digest(gate.read_bytes()) == '66f8fff11383bb5d2cb807dd95f8ba74ea4bbd70582ffab3147d7878dd174100'
    cuts, states = meta['cuts'], meta['history']
    assert all(states[f]['reference'] == '2.0 m' and not states[f]['ring']
               and not states[f]['notice'] for f in FRAMES)
    assert states[287]['hinge'] is None and states[288]['hinge'] == 0 and cuts[288] != cuts[287]
    changes = [START] + [f for f in range(START+1, OUT+1) if cuts[f] != cuts[f-1]]
    selector = '+'.join(f'eq(n,{n-verified["in"]})' for n in changes)
    args = FF + ['-i', str(gate), '-map', '0:v', '-vf', f"select='{selector}'",
                 '-fps_mode', 'passthrough', '-pix_fmt', 'rgba', '-threads', '1', '-f', 'rawvideo', '-']
    with Popen(args, stdout=PIPE) as proc:
        for j, n in enumerate(changes):
            data = proc.stdout.read(2160*3840*4)
            assert digest(data) == cuts[n], f'Native frame {n} differs'
            if n != OUT:
                image = Image.frombytes('RGBA', (2160, 3840), data).convert('RGB')
                yield image, range(n, changes[j+1]), cuts[n]
        if proc.stdout.read(1) or proc.wait():
            raise RuntimeError('Native decode did not finish at the expected boundary')


def control_box(f):
    # The thumb travels ~485 native px. Keep the camera travel to 36 px so
    # every tick and both outer button faces stay visible on every frame.
    u = min(1., max(0., (f-200)/48))
    x = 6 + 36*u**3*(10-15*u+6*u**2)
    return (x, 2624, 2112, 1188)


def box_for(f, choice):
    # Boxes are x, y, width, height in the recorded 2160 by 3840 frame.
    if choice == 'V':
        return (0, 0, 2160, 3840)
    if f >= 200:
        return control_box(f)
    if choice == 'sequence':
        return (40, 450, 2080, 1170) if f < 160 else (112, 856, 1936, 1089)
    if choice == 'insert' and f >= 160:
        return (0, 450, 2160, 1080/0.7)
    return (0, 0, 2160, 3840)


def margins(box, dest, f, choice):
    # Bounds encompass whole controls, including shadows. A clean cut between
    # text groups keeps fragments of the preceding line out of the new view.
    x, y, width, height = box
    assert 0 <= x < x+width <= 2160 and 0 <= y < y+height <= 3840
    scale = dest[2]/width
    assert abs(dest[3]/height-scale) < 1e-8, 'nonuniform scaling'
    if choice == 'V' or height == 3840:
        bounds = (60, 60, 2100, 3670)
    elif f >= 200:
        assert y >= 2620  # below the instruction
        bounds = (80, 2680, 2080, 3670)
    elif choice == 'sequence' and f >= 160:
        bounds = (400, 1310, 1760, 1884)
    else:
        assert y >= 430  # below the question
        bounds = (400, 500, 1760, 1608 if choice == 'sequence' else 1884)
    left, top, right, bottom = bounds
    margin = min(left-x, top-y, x+width-right, y+height-bottom)*scale
    assert margin > 0, (f, choice, margin)
    return round(margin, 2)


def viewport(box, choice):
    if choice == 'V':
        return (0, 0, *V)
    if box[3] == 3840:
        return APERTURE
    if choice == 'insert' and box[1] == 450:
        return (204, 0, 1512, 1080)
    return (0, 0, *W)


def compose(image, scene, box, dest, size):
    x, y, w, h = box
    left, top, ow, oh = dest
    # Resample each shot straight from the original game frame exactly once.
    plate = image.resize((ow, oh), LANCZOS, box=(x, y, x+w, y+h))
    if plate.size == size:
        return plate
    if dest == APERTURE:
        out = scene.copy()
    else:
        # Same instrument in a closer lens. Only the flanking set is enlarged.
        crop = (APERTURE[0] + x/4, APERTURE[1] + y/4)
        k = ow / (w/4)
        l, t = crop[0] - left/k, crop[1] - top/k
        out = scene.resize(size, LANCZOS, box=(l, t, l+size[0]/k, t+size[1]/k))
    out.paste(plate, (left, top))
    assert out.crop((left, top, left+ow, top+oh)).tobytes() == plate.tobytes()
    return out


def native_plates():
    # Store only distinct lossless plates between decoding and encoding.
    # One FFmpeg process at a time, bounded memory even with the animated set.
    frames = {}
    for image, span, sha in source():
        packed = BytesIO()
        image.save(packed, 'PNG', compress_level=1)
        block = (sha, packed.getvalue())
        frames.update(dict.fromkeys(span, block))
    assert list(frames) == list(FRAMES)
    return frames


def set_frame(canal, housing, f):
    raw = (canal / f'W{f}.png').read_bytes()
    with Image.open(BytesIO(raw)) as scene:
        assert scene.size == W
        result = Image.alpha_composite(scene.convert('RGBA'), housing)
    assert result.getextrema()[3] == (255, 255)
    return result.convert('RGB'), digest(raw)


def check_movie(movie, size, rows):
    info = json.loads(check_output(['ffprobe', '-v', 'error', '-show_streams',
                                    '-of', 'json', str(movie)]))['streams']
    assert len(info) == 1
    stream = info[0]
    assert (stream['width'], stream['height']) == size
    assert stream['avg_frame_rate'] == '24/1' and stream['r_frame_rate'] == '24/1'
    assert int(stream['nb_frames']) == len(FRAMES) and float(stream['duration']) == 7
    if movie.suffix == '.mov':
        output = check_output(FF + ['-i', str(movie), '-map', '0:v', '-pix_fmt', 'rgb24',
                                    '-threads', '1', '-f', 'framehash', '-hash', 'sha256', '-'],
                              text=True)
        actual = [line.split(',')[-1].strip() for line in output.splitlines()
                  if line.startswith('0,')]
        assert actual == [r['rgb_sha256'] for r in rows], movie
    return dict(file=movie.name, pixels=size, frames=int(stream['nb_frames']),
                seconds=float(stream['duration']), format=stream['pix_fmt'],
                sha256=digest(movie.read_bytes()))


def deliver(folder, name, choice, native, records, canal, housing):
    size = V if choice == 'V' else W
    movie = folder / (name+'.mov')
    review = movie.with_suffix('.mp4')
    rows = []
    args = FF + ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', '%dx%d' % size,
                 '-framerate', str(FPS), '-i', '-', '-an', '-c:v', 'libx264rgb', '-threads', '1',
                 '-preset', 'veryfast', '-tune', 'zerolatency', '-crf', '0', '-g', '24',
                 '-pix_fmt', 'rgb24', '-colorspace', 'rgb', '-color_primaries', 'bt709',
                 '-color_trc', 'iec61966-2-1', '-color_range', 'pc',
                 '-video_track_timescale', '24000', str(movie)]
    previous = last_source = None
    with Popen(args, stdin=PIPE) as encoder:
        for f in FRAMES:
            sha, packed = native[f]
            if sha != last_source:
                image = Image.open(BytesIO(packed)).convert('RGB')
                last_source = sha
            box = box_for(f, choice)
            dest = viewport(box, choice)
            margin = margins(box, dest, f, choice)
            scene, bg = (None, '')
            if dest[2:] != size:
                scene, bg = set_frame(canal, housing, f)
            key = (sha, box, dest, bg)
            if key != previous:
                composed = compose(image, scene, box, dest, size)
                pixels = composed.tobytes()
                checksum = digest(pixels)
                previous = key
            if f in (120, 159, 160, 199, 200, 224, 244, 284, 287):
                composed.save(folder / f'{name}_{f}.png', compress_level=3)
            if encoder.stdin.write(pixels) != len(pixels):
                raise OSError(f'Short write on frame {f}')
            record = records[f]
            rows.append(dict(local=f-START, b01=f, gate=f-96, estimate_m=record['painted_estimate_m'],
                             inputs=record['inputs'], starts=record['starts'], crop_xywh=box,
                             dest_xywh=dest, min_margin_px=margin, take_rgba_sha256=sha,
                             set_png_sha256=bg, rgb_sha256=checksum))
    assert encoder.returncode == 0
    write_table(folder / (name+'.csv'), rows)
    master = check_movie(movie, size, rows)
    run(FF + ['-i', str(movie), '-an', '-vf', 'scale=iw:ih:out_color_matrix=bt709:flags=lanczos',
              '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', '-preset', 'veryfast',
              '-crf', '12', '-color_primaries', 'bt709', '-colorspace', 'bt709',
              '-color_trc', 'bt709', '-movflags', '+faststart', str(review)], check=True)
    proxy = check_movie(review, size, rows)
    margin = min(r['min_margin_px'] for r in rows)
    print(f'{name} {choice} | {len(rows)} RGB matches | min margin {margin} px', flush=True)
    return dict(choice=choice, master=master, review=proxy, min_margin_px=margin)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name', help='fresh local output directory name')
    parser.add_argument('--canal', default=CANAL, type=Path)
    parser.add_argument('--housing', default=HOUSING, type=Path)
    parser.add_argument('--compare', action='store_true', help='also encode both alternate wide cuts')
    args = parser.parse_args()
    if not __debug__:
        parser.error('Use Python with assertions enabled for the frame and sample checks.')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*', args.name):
        parser.error('Use one unqualified take name.')
    folder = TARGET / args.name
    if folder.exists():
        parser.error('Keep prior editions. Supply a new directory name.')
    housing = Image.open(args.housing)
    assert housing.mode == 'RGBA' and housing.size == W
    assert all((args.canal / f'W{f}.png').is_file() for f in range(120, 200))
    records = {int(row['frame']): row for row in csv_rows('frames.csv')}
    readings = [records[f]['painted_estimate_m'] for f in FRAMES]
    assert [v for n, v in enumerate(readings) if not n or readings[n-1] != v] == [
        f'{k/10:.1f}' for k in range(30, 51)]
    assert readings.index('5.0')+START == 244
    assert records[200]['inputs'] == 'survey-ruler pointerdown'
    assert records[249]['inputs'] == 'survey-ruler pointerup'
    assert records[284]['inputs'] == 'survey-lock pointerdown'
    assert records[287]['inputs'] == 'survey-lock pointerup | survey-lock click'
    print('Checking source and f288 hinge boundary', flush=True)
    native = native_plates()
    folder.mkdir(parents=True)
    check = dict(first=START, out_exclusive=OUT, fps=FPS, contact=contact_reference(folder),
                 housing_sha256=digest(args.housing.read_bytes()), edits={})
    choices = {'B01_W': 'insert', 'B01_V': 'V'}
    if args.compare:
        choices.update(B01_W_sequence='sequence', B01_W_inlay='inlay')
    for name, choice in choices.items():
        check['edits'][name] = deliver(folder, name, choice, native, records, args.canal, housing)
    (folder/'verified.json').write_text(json.dumps(check, indent=2)+'\n', encoding='utf8')
    print(folder, check['contact'])


if __name__ == '__main__':
    main()
