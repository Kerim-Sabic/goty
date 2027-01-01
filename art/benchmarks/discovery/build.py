"""Isolated discovery renders. Run inside Blender from the project root."""
from pathlib import Path
import json
import sys
import argparse

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parents[1]/'scale')]
import studio
import workshop
import props

# Inset the studio shadow ramp to leave a clear sampling gutter at every edge.
original_fade = studio.edge_fade


def inset_fade(h, w, margin):
    import numpy as np
    return np.pad(original_fade(h-8, w-8, margin), 4)


studio.edge_fade = inset_fade

OUT = ROOT/'.cache/quality/mesa/discovery'
# Nominal endpoints. Dimensions of other details are illustrative.
SPECS = {
    'pingpong': ('Table tennis ball', 'diameter', .040, 0),
    'puck': ('Ice hockey puck', 'diameter', .0762, 0),
    'tenpin': ('Bowling pin', 'height', .381, 0),
    'stumps': ('Cricket stumps', 'height', .7112, -10),
    'shuttle': ('Space Shuttle launch stack', 'height', 56.0832, -18),
    'elizabeth': ('Elizabeth Tower', 'height', 96, -22),
}


def render(key, preview):
    label, axis, meters, yaw = SPECS[key]
    directory = OUT/('proof' if preview else 'passes')
    directory.mkdir(parents=True, exist_ok=True)
    ss, samples, shade = (1, 12, 8) if preview else (2, 64, 24)
    scene = studio.new_scene()
    studio.setup_render(scene, 768*ss, 768*ss, samples, preview=preview, threads=3)
    rig = studio.sprite_rig(scene)
    # The diameter of both circular props is the full horizontal extent.
    fit_axis = 'length' if axis == 'diameter' else axis
    model = workshop.finish(getattr(props, key), fit_axis, meters, yaw)
    units = model['real']['metersPerUnit']
    path = (directory if preview else OUT)/(key+'.webp')
    assert abs(units/meters-1) < .0001, (key, units, meters)
    stamp = studio.shoot_sprite(scene, key, model['objects'], str(path), str(directory),
                               res=768, ss=ss, samples=samples, shadow_samples=shade,
                               rig=rig, quality=95, shadow_margin=.36 if axis == "diameter" else .12)
    entry = dict(id=key, name=label, axis=axis, meters=meters,
                 pxPerMeter=round(stamp['pxPerUnitX']/units, 2),
                 width=stamp['pxWidth'], height=stamp['pxHeight'])
    print('DISCOVERY', key, model['sizeMM'], stamp['bbox'], flush=True)
    (directory/(key+'.json')).write_text(json.dumps(dict(
        item=entry, anchor=stamp, mm=model['sizeMM'], units=units, ss=ss, yaw=yaw
    ), indent=2)+'\n', encoding='utf8')


parser = argparse.ArgumentParser()
parser.add_argument('--proof', action='store_true')
parser.add_argument('names', nargs='*')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
for name in args.names or SPECS:
    render(name, args.proof)
if not args.proof and all((OUT/'passes'/(k+'.json')).exists() for k in SPECS):
    rows = [json.loads((OUT/'passes'/(k+'.json')).read_text())['item'] for k in SPECS]
    (OUT/'sizes.json').write_text(json.dumps(rows, indent=2)+'\n', encoding='utf8')
