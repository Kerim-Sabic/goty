"""Use the local wardrobe's exact camera, rig sampling and world-space bone bindings."""
import sys
sys.dont_write_bytecode = True
from pathlib import Path
from math import pi, sin, cos
import bpy

HERE = Path(__file__).resolve().parent
WORK = HERE / "work"
sys.path[:0] = [str(HERE), str(HERE.parent / "wardrobe")]
import render as wardrobe
import props
from sculpt import data, materials

def prepare(index, samples):
    role = wardrobe.HEROES[index % 4]
    materials.clear()
    data.clear()
    scene = wardrobe.scene_setup(samples)
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.exposure = -.35
    wardrobe._setup_lighting(scene)
    scene.camera.rotation_euler = (pi/2-.22, 0, 0)
    scene.camera.location = (0, -6.2*cos(.22), 6.2*sin(.22))
    glb = wardrobe._glb_for(role, 1 if index == 6 else 0)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    rig.rotation_mode = "XYZ"
    rig.rotation_euler.z = 0
    wardrobe._pose(scene, rig, "Idle", 0)
    return role, scene, rig

def measure(index):
    role, scene, rig = prepare(index, 1)
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in scene.objects:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(deps)
        pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
        print("MESH", role, obj.name, *[f"{min(c):.2f}..{max(c):.2f}" for c in zip(*pts)])
    for key in ("handslot.r","handslot.l","head","chest"):
        b = rig.pose.bones[key]
        print("BONE", role, key, rig.matrix_world @ b.head)

def shoot(i, phase):
    import looks
    role, scene, rig = prepare(i, 40)
    wardrobe._swap_texture(WORK / f"swatch-{i}.png", 1)
    visible = looks.dress(i, role, scene, rig)
    rig.rotation_euler.z = .34 if role in ("knight", "barbarian") else -.28
    bpy.context.view_layer.update()
    scene.render.use_persistent_data = True
    for action, count, dim, samples in (("Idle", 1, 512, 40), ("Cheer", 12, 256, 18)):
        if phase not in ("all",action):
            continue
        scene.render.resolution_x = scene.render.resolution_y = dim
        scene.cycles.samples = samples
        frames = [(action, k) for k in range(count)]
        wardrobe._fit_camera(scene, rig, visible, frames, .90)
        for name,k in frames:
            wardrobe._pose(scene, rig, name, k)
            scene.render.filepath = str(WORK / f"{i}-{name}-{k}.png")
            bpy.ops.render.render(write_still=True)
        print("READY", i, role, action, scene.cycles.device, scene.render.threads, flush=True)

if __name__ == "__main__":
    phase, *ids = sys.argv[sys.argv.index("--")+1:]
    for i in map(int, ids or range(12)):
        if phase == "measure":
            measure(i)
        else:
            shoot(i, phase)
