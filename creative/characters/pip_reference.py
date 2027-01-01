"""Inspection plates only. Run from the root using Blender in background mode."""
import json
import os
from pathlib import Path
import sys
from math import radians

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(args) != 1 or ROOT / '.cache' / 'quality' / 'mesa' / 'film' not in Path(args[0]).resolve().parents:
    raise ValueError('Use a new subdirectory of .cache/quality/mesa/film')
out = Path(args[0]).resolve()
out.mkdir(parents=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'art' / 'scale'))
for pool in ['OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS']:
    os.environ[pool] = '3'

import bpy
import numpy as np
import cat
import studio

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.device = 'CPU'
s.cycles.samples = 12
s.cycles.use_denoising = True
s.cycles.denoising_use_gpu = False
s.cycles.max_bounces = 4
s.render.threads_mode = 'FIXED'
s.render.threads = 3
s.render.resolution_x = s.render.resolution_y = 384
s.render.resolution_percentage = 100
s.render.film_transparent = True
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGBA'
s.view_settings.view_transform = 'Khronos PBR Neutral'
studio.sprite_rig(s)
pip = cat.build()
root = pip['root']
cam = studio.OrthoCam(s)
cam.fit(studio.world_points(pip['objects']))
info = dict(real=pip['real'], objects=[o.name for o in pip['objects']],
            anchors={k: cam.px(p, 768) for k, p in pip['refs'].items()}, angles=[])
ref = json.loads((ROOT / 'art/scale/anchors.json').read_text())['cat']
info['error_px'] = {k: float(np.linalg.norm(np.subtract(v, ref[k]))) for k,v in info['anchors'].items()}
assert max(info['error_px'].values()) < 1, info
# Build eyes once. Rotate the intact hierarchy, never recalculate gaze per angle.
for name, yaw in [('match',-30), ('face',-53), ('side',0), ('back',90),
                  ('far',150), ('profile',-90), ('tail',45), ('reverse',-145)]:
    root.rotation_euler.z = radians(yaw)
    if name != 'match':
        cam.ob.data.ortho_scale = 1.61
        cam.ob.location = studio.Vector(0.51 * cam.up - 40 * cam.fwd)
    bpy.context.view_layer.update()
    pts = studio.world_points(pip['objects'])
    info['angles'].append(dict(name=name, yaw=yaw, low=pts.min(0).tolist(), high=pts.max(0).tolist()))
    s.render.filepath = str(out / (name + '.png'))
    bpy.ops.render.render(write_still=True)
(out / 'model.json').write_text(json.dumps(info, indent=2))
