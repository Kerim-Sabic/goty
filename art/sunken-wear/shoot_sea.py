"""Fixed camera across all 13 paired poses. Uses the Meridian body and lens."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent/'meridian-wear')]
from shoot import prepare, loom, photo, bpy, wardrobe, lens
from tide import Workshop, props, optics, pi, cos, sin, rise, tau, ramp
from reef import dress
from fauna import pair

mode, *slots = sys.argv[sys.argv.index('--')+1:]
assert mode in ('study', 'full', 'cheer')
CACHE = here.parents[1]/'.cache/quality/amrudin/sunken'
loom.WORK = CACHE/('study' if mode == 'study' else 'work')
loom.WORK.mkdir(parents=True, exist_ok=True)


def light(sc):
    assert sc.cycles.device == 'GPU'
    bpy.data.lights['Lake'].color = (.32, .86, 1.)
    bpy.data.lights['Rim'].color = (.64, .99, 1.)
    optics()


def shoot(i):
    if mode != 'cheer':
        wardrobe.materials.clear()
        sc = wardrobe.scene_setup(38)
        sc.render.threads_mode = 'FIXED'
        sc.render.threads = 4
        sc.render.image_settings.file_format = 'PNG'
        sc.view_settings.exposure = -.35
        wardrobe._setup_lighting(sc)
        light(sc)
        sc.camera.rotation_euler = (pi/2-.22, 0, 0)
        sc.camera.location = (0, -6.2*cos(.22), 6.2*sin(.22))
        solo = Workshop(sc)
        pair(solo, i, True)
        solo.set_pose(0)
        bpy.context.view_layer.update()
        lens(sc, solo.parts, lambda _:None)
        photo(sc, f'{i}-pet', 0, 256, 12 if mode == 'study' else 38)
    role, sc, rig = prepare(i%4, 40)
    wardrobe._swap_texture(CACHE/'work'/f'swatch-{i}.png', 1)
    body = props._show_meshes(role, set(), sc)
    for item in body:
        if item.name == 'Barbarian_Round_Shield':
            item.hide_render = True
    light(sc)
    shop = Workshop(sc, rig)
    dress(shop, i)
    pair(shop, i)
    sc.render.use_persistent_data = True
    def pose(frame):
        f = {10:10.4, 11:11.99}.get(frame, max(0, frame))
        wardrobe._pose(sc, rig, 'Idle' if frame < 0 else 'Cheer', f)
        angle = (.17, -.165, -.168, .164, .154, -.133, .181, .165)[i]
        rig.rotation_euler.z = angle*(1-rise(f))
        if i == 6:
            v = tau*ramp(f, 2, 11)
            rig.location.x = -.176*sin(v)
            rig.location.z = .113*(1-cos(v))
            rig.rotation_euler.z += .409*sin(v)
        bpy.context.view_layer.update()
        shop.set_pose(f)
        bpy.context.view_layer.update()
    lens(sc, body+shop.parts, pose, body)
    if mode != 'cheer':
        pose(-1)
        photo(sc, str(i), 0, 512, 12 if mode == 'study' else 42)
    for f in ((3, 6, 8) if mode == 'study' else range(12)):
        pose(f)
        photo(sc, f'{i}-cheer', f, 256, 12 if mode == 'study' else 24)


for index in map(int, slots or range(8)):
    shoot(index)
