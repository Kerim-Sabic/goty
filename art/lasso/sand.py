"""Lasso sand bed. Run by art/lasso/build.py inside Blender 5.2:

  blender -b --factory-startup -t 4 --python art/lasso/sand.py -- OUT.png [samples]

A top-down bed of wind-rippled sand with a few pebbles near the edges, lit by a
warm sun from the upper left and a cool sky. The middle stays calm because the
word tiles sit there.
"""
import math
import os
import random
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(args[0])
SAMPLES = int(args[1]) if len(args) > 1 else 96
# A tall bed: a phone screen shows nearly all of it, a wide window the middle.
W, H = 1080, 2160
SX, SY = 4.0, 8.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(7)
rng = np.random.default_rng(7)


def smooth_noise(nx, ny, cells, seed):
    """Value noise on a grid, bilinear with a smooth step."""
    r = np.random.default_rng(seed)
    grid = r.random((cells + 2, cells + 2))
    xs = np.linspace(0, cells, nx)
    ys = np.linspace(0, cells, ny)
    x0 = np.floor(xs).astype(int)
    y0 = np.floor(ys).astype(int)
    fx = xs - x0
    fy = ys - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    a = grid[np.ix_(y0, x0)]
    b = grid[np.ix_(y0, x0 + 1)]
    c = grid[np.ix_(y0 + 1, x0)]
    d = grid[np.ix_(y0 + 1, x0 + 1)]
    top = a + (b - a) * fx[None, :]
    bottom = c + (d - c) * fx[None, :]
    return top + (bottom - top) * fy[:, None]


def sand():
    nx, ny = 541, 1081
    xs = np.linspace(-SX / 2, SX / 2, nx)
    ys = np.linspace(-SY / 2, SY / 2, ny)
    x, y = np.meshgrid(xs, ys)
    warp = 0.20 * smooth_noise(nx, ny, 5, 1) + 0.07 * smooth_noise(nx, ny, 14, 2)
    # Wind ripples run across the bed, a little wavy, with crests sharper than troughs.
    phase = (y + 0.16 * np.sin(1.7 * x + 0.6) + warp) * (2 * math.pi / 0.26)
    ripple = 0.5 + 0.5 * np.sin(phase)
    ripple = ripple ** 1.8
    # A finer set of ripples rides on the main ones.
    fine = (0.5 + 0.5 * np.sin(phase * 3.1 + 2.4 * smooth_noise(nx, ny, 9, 5))) ** 2
    strength = 0.55 + 0.45 * smooth_noise(nx, ny, 4, 3)
    dunes = smooth_noise(nx, ny, 3, 4) - 0.5
    z = 0.019 * ripple * strength + 0.0035 * fine * strength + 0.06 * dunes + 0.0025 * rng.random((ny, nx))
    verts = np.stack([x, y, z], axis=-1).reshape(-1, 3)
    i = np.arange((ny - 1) * nx).reshape(ny - 1, nx)[:, :-1].reshape(-1)
    faces = np.stack([i, i + 1, i + nx + 1, i + nx], axis=-1)
    mesh = bpy.data.meshes.new("Sand")
    mesh.from_pydata(verts.tolist(), [], faces.tolist())
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new("Sand", mesh)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new("Sand")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.92
    coords = nodes.new("ShaderNodeTexCoord")
    blotch = nodes.new("ShaderNodeTexNoise")
    blotch.inputs["Scale"].default_value = 3.2
    blotch.inputs["Detail"].default_value = 5.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (0.78, 0.50, 0.23, 1)
    ramp.color_ramp.elements[1].position = 0.70
    ramp.color_ramp.elements[1].color = (0.93, 0.69, 0.38, 1)
    grain = nodes.new("ShaderNodeTexNoise")
    # Grains the camera can resolve, about two pixels across, in the surface and in the colour.
    grain.inputs["Scale"].default_value = 140.0
    grain.inputs["Detail"].default_value = 6.0
    grain.inputs["Roughness"].default_value = 0.75
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.5
    bump.inputs["Distance"].default_value = 0.006
    speck = nodes.new("ShaderNodeMixRGB")
    speck.blend_type = "MULTIPLY"
    speck.inputs["Fac"].default_value = 0.22
    links.new(coords.outputs["Object"], blotch.inputs["Vector"])
    links.new(coords.outputs["Object"], grain.inputs["Vector"])
    links.new(blotch.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], speck.inputs["Color1"])
    links.new(grain.outputs["Fac"], speck.inputs["Color2"])
    links.new(speck.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(grain.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mesh.materials.append(mat)


def pebbles():
    tones = [(0.36, 0.33, 0.30), (0.50, 0.42, 0.33), (0.46, 0.25, 0.16), (0.58, 0.47, 0.35), (0.27, 0.28, 0.32)]
    made = 0
    while made < 16:
        x = random.uniform(-SX / 2 + 0.25, SX / 2 - 0.25)
        y = random.uniform(-SY / 2, SY / 2)
        # Only on the open sand above and below the words, where the screen shows neither
        # the board nor its bars: 11 to 23 and 68 to 81 hundredths of the way down.
        down = 0.5 - y / SY
        if not (0.11 < down < 0.23 or 0.68 < down < 0.81):
            continue
        r = random.uniform(0.03, 0.07)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, y, r * 0.22))
        stone = bpy.context.object
        stone.scale = (random.uniform(0.8, 1.35), random.uniform(0.7, 1.1), random.uniform(0.32, 0.46))
        stone.rotation_euler = (0, 0, random.uniform(0, math.pi))
        bpy.ops.object.shade_smooth()
        mat = bpy.data.materials.new("Pebble")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*random.choice(tones), 1)
        bsdf.inputs["Roughness"].default_value = random.uniform(0.78, 0.92)
        stone.data.materials.append(mat)
        made += 1


def light_and_camera():
    world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    back = world.node_tree.nodes["Background"]
    back.inputs["Color"].default_value = (0.52, 0.70, 1.0, 1)
    back.inputs["Strength"].default_value = 0.6
    scene.world = world
    sun_data = bpy.data.lights.new("Sun", "SUN")
    sun_data.energy = 4.2
    sun_data.angle = math.radians(4)
    sun_data.color = (1.0, 0.93, 0.80)
    sun = bpy.data.objects.new("Sun", sun_data)
    scene.collection.objects.link(sun)
    # Low over the upper-left corner so every ripple throws a soft shadow down and right.
    sun.rotation_euler = (math.radians(58), 0, math.radians(-42))
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = SY
    cam = bpy.data.objects.new("Camera", cam_data)
    cam.location = (0, 0, 5)
    scene.collection.objects.link(cam)
    scene.camera = cam


def render():
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
    r.film_transparent = False
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.filepath = OUT
    c = scene.cycles
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
        c.device = "GPU"
    except Exception as error:
        print("GPU setup failed, CPU fallback:", error)
        c.device = "CPU"
    c.samples = SAMPLES
    c.use_adaptive_sampling = False
    c.seed = 7
    c.max_bounces = 4
    c.use_denoising = True
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    bpy.ops.render.render(write_still=True)
    print("sand", W, H, OUT)


sand()
pebbles()
light_and_camera()
render()
