"""One call and response, sampled on the existing 12-cell wardrobe clock."""
import bpy
from mathutils import Euler, Matrix
from companions import mammal
from sculpt import finish


def otter(scene):
    # Flush at authored boundaries before the material batch merges moving pieces.
    groups = {}

    def seal(name):
        before = set(scene.objects)
        finish()
        for obj in scene.objects:
            if obj not in before:
                obj.name = 'Otter.' + name
                groups.setdefault(name, []).append(obj)

    mammal(False, seal)
    return groups


def pivot(point, transform):
    origin = Matrix.Translation(point)
    return origin @ transform @ origin.inverted()


def glance(rig, cue):
    # Freeze this sample so dependency graph evaluation cannot overwrite the nod.
    # wardrobe._pose binds the original action again at the next sample.
    if not cue:
        return
    sample = [(bone, bone.matrix_basis.copy()) for bone in rig.pose.bones]
    rig.animation_data.action = None
    for bone, basis in sample:
        bone.matrix_basis = basis
    bpy.context.view_layer.update()
    head = rig.pose.bones['head']
    world = rig.matrix_world
    look = Euler((cue*.95, 0, cue*1.65)).to_matrix().to_4x4()
    head.matrix = world.inverted() @ pivot(world @ head.head, look) @ world @ head.matrix


# Source time, gaze, lift, compression, ear tilt, otter turn, tail pitch.
# The otter stays planted until the key is up. Frame 6 is also the still for Calm.
# Finish the nod just shy of neutral for the handoff to the dedicated portrait.
BEATS = (
    (-1,    0,   0,    0,    0,    0,    0),
    (.35,  .14,  0,    0,   -.04, -.03,  0),
    (2,    .31,  0,    0,   -.13, -.18, .10),
    (3,    .20,  0,   .023, -.28, -.37, .28),
    (4,    .04,  0,   .082, -.13, -.41, .41),
    (5,     0,   0,   .144,  .08, -.22, .62),
    (6,     0,  .240,  0,   -.16, -.11,-.12),
    (7,    .04, .367,  0,   -.23,  .23,-.22),
    (8,    .24, .267,  0,    .03,  .13, .20),
    (9,    .32,  0,   .135,  .15, -.22, .68),
    (10.85,.16,  0,   .025, -.09, -.13, .32),
    (-1,   .025, 0,    0,    0,    0,    0),
)


def exchange(rig, groups, pose, j):
    time, cue, jump, dip, tilt, turn, tail = BEATS[j]
    pose(time)
    glance(rig, cue)
    root = Matrix.LocRotScale((.894+.13*jump, -.36, jump),
                              Euler((0, -.27*jump, -.41+turn*.44)), (.737,)*3)
    neck = Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Rotation(turn, 4, 'Z')
    local = {
        'head': Matrix.Translation((0, 0, -dip)) @ pivot((0, 0, .451), neck),
        'paws': Matrix.Translation((0, -dip*.18, -dip*.44+jump*.095)),
        'body': pivot((0, 0, .025), Matrix.Diagonal((1+dip*.61, 1+dip*.35, 1-dip*1.6, 1))),
        'left': Matrix.Translation((0, 0, jump*.065)),
        'right': Matrix.Translation((0, 0, jump*.27)),
        'tail': pivot((.13, .14, .108), Matrix.Rotation(-tail, 4, 'Y')),
    }
    for name, transform in local.items():
        for obj in groups[name]:
            obj.matrix_world = root @ transform
    bpy.context.view_layer.update()
