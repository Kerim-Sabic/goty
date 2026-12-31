"""Four playful high-read close-up animated 3D reaction emotes using original base KayKit heroes.

  - bravo   : Base Barbarian (joyful double clap right in front of chest, rosy cheeks, star-sparks & crisp ring)
  - oops    : Base Rogue     (hand touching forehead + palm-up shrug, wincing brows, sweat drop & dizzy stars)
  - wow     : Base Mage      (both hands to cheeks, popping wizard hat, golden star-eyes & wonder sparkles)
  - respect : Base Knight    (crisp visor salute touching helmet + noble nod, golden laurel wreath & honor glint)

Uses world-space bone aiming so every hand lands accurately in front of the hero silhouette,
original base KayKit textures (zero words, no weapons), and a clean carved floating bust collar
medallion base for >= 4 px transparent margins at 192 px and crisp 64 px reads.
"""

from __future__ import annotations

from dataclasses import dataclass
from math import cos, pi, sin, tau
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Quaternion, Vector

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from materials import make_celestial_material  # noqa: E402


def _attach_to_bone(objs: list[bpy.types.Object], rig: bpy.types.Object, bone_name: str) -> None:
    if not objs:
        return
    if bone_name == "root":
        inv = rig.matrix_world.inverted()
        for obj in objs:
            obj.parent = rig
            obj.matrix_parent_inverse = inv
        return
    pb = rig.pose.bones[bone_name]
    bone_world_tail = rig.matrix_world @ Matrix.Translation(pb.tail - pb.head) @ pb.matrix
    inv = bone_world_tail.inverted()
    for obj in objs:
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_parent_inverse = inv


def _add_mesh(name: str, verts, faces, mat: bpy.types.Material, *, smooth: bool = True) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces, shade_flat=not smooth)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _ico(name: str, pos: tuple[float, float, float], r: tuple[float, float, float], mat: bpy.types.Material, sub: int = 2) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    bm.verts.index_update()
    verts = [(v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    obj = _add_mesh(name, verts, faces, mat, smooth=True)
    obj.location = Vector(pos)
    return obj


def _pill(name: str, p: tuple[float, float, float], q: tuple[float, float, float], r0: float, r1: float, mat: bpy.types.Material, segs: int = 10) -> bpy.types.Object:
    pv, qv = Vector(p), Vector(q)
    dv = qv - pv
    length = dv.length
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=length)
    bm.verts.index_update()
    verts = [tuple(v.co) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    obj = _add_mesh(name, verts, faces, mat, smooth=True)
    obj.location = (pv + qv) * 0.5
    obj.rotation_euler = dv.to_track_quat("Z", "Y").to_euler()
    return obj


def _star4(name: str, pos: tuple[float, float, float], outer: float, inner: float, depth: float, mat: bpy.types.Material) -> bpy.types.Object:
    verts = []
    for k in range(8):
        a = k * tau / 8.0 + pi / 2.0
        r = outer if k % 2 == 0 else inner
        verts.append((r * cos(a), 0.0, r * sin(a)))
    verts.append((0.0, -depth, 0.0))
    verts.append((0.0, depth, 0.0))
    faces = []
    for k in range(8):
        nk = (k + 1) % 8
        faces.append((k, nk, 8))
        faces.append((nk, k, 9))
    obj = _add_mesh(name, verts, faces, mat, smooth=False)
    obj.location = Vector(pos)
    return obj


def _star5(name: str, pos: tuple[float, float, float], outer: float, inner: float, depth: float, mat: bpy.types.Material) -> bpy.types.Object:
    verts = []
    for k in range(10):
        a = k * tau / 10.0 + pi / 2.0
        r = outer if k % 2 == 0 else inner
        verts.append((r * cos(a), 0.0, r * sin(a)))
    verts.append((0.0, -depth, 0.0))
    verts.append((0.0, depth, 0.0))
    faces = []
    for k in range(10):
        nk = (k + 1) % 10
        faces.append((k, nk, 10))
        faces.append((nk, k, 11))
    obj = _add_mesh(name, verts, faces, mat, smooth=False)
    obj.location = Vector(pos)
    return obj


def _torus(name: str, pos: tuple[float, float, float], r: float, t: float, mat: bpy.types.Material, segs: int = 32, arc: float = tau) -> bpy.types.Object:
    verts, faces = [], []
    closed = arc >= tau - 1e-4
    rc = segs if closed else segs + 1
    mseg = 10
    for i in range(rc):
        a = -arc * 0.5 + arc * (i / segs)
        for j in range(mseg):
            b = j * tau / mseg
            rr = r + t * cos(b)
            verts.append((rr * cos(a), rr * sin(a), t * sin(b)))
    for i in range(segs):
        ni = (i + 1) % rc
        if not closed and i + 1 >= rc:
            break
        for j in range(mseg):
            nj = (j + 1) % mseg
            a0 = i * mseg + j
            b0 = ni * mseg + j
            b1 = ni * mseg + nj
            a1 = i * mseg + nj
            faces.append((a0, b0, b1, a1))
    if not closed:
        faces.append(tuple(reversed(range(mseg))))
        eb = segs * mseg
        faces.append(tuple(eb + j for j in range(mseg)))
    obj = _add_mesh(name, verts, faces, mat, smooth=True)
    obj.location = Vector(pos)
    return obj


def _teardrop(name: str, pos: tuple[float, float, float], r: float, h: float, mat: bpy.types.Material) -> bpy.types.Object:
    verts, faces = [], []
    rings = 10
    segs = 14
    for i in range(rings + 1):
        u = i / rings
        z = -r + (r + h) * u
        if u < 0.45:
            rad = r * sin((u / 0.45) * pi * 0.5)
        else:
            rad = r * ((1.0 - u) / 0.55) ** 1.15
        rad = max(0.004, rad)
        for j in range(segs):
            a = j * tau / segs
            verts.append((rad * cos(a), rad * sin(a), z))
    for i in range(rings):
        for j in range(segs):
            nj = (j + 1) % segs
            a0 = i * segs + j
            b0 = (i + 1) * segs + j
            b1 = (i + 1) * segs + nj
            a1 = i * segs + nj
            faces.append((a0, b0, b1, a1))
    faces.append(tuple(reversed(range(segs))))
    eb = rings * segs
    faces.append(tuple(eb + j for j in range(segs)))
    obj = _add_mesh(name, verts, faces, mat, smooth=True)
    obj.location = Vector(pos)
    return obj


def _build_bust_base(prefix: str, trim_hex: str, body_hex: str) -> list[bpy.types.Object]:
    mat_trim = make_celestial_material(f"{prefix}_BustTrim", trim_hex, metallic=0.68, roughness=0.24, coat=0.45)
    mat_body = make_celestial_material(f"{prefix}_BustBody", body_hex, roughness=0.35, coat=0.32)
    disc_bm = bmesh.new()
    bmesh.ops.create_cone(disc_bm, cap_ends=True, segments=28, radius1=0.42, radius2=0.50, depth=0.14)
    disc_bm.verts.index_update()
    dv = [tuple(v.co) for v in disc_bm.verts]
    df = [tuple(v.index for v in f.verts) for f in disc_bm.faces]
    disc_bm.free()
    base = _add_mesh(f"{prefix}_BustDisc", dv, df, mat_body, smooth=True)
    base.location = Vector((0.0, 0.0, 0.38))
    rim = _torus(f"{prefix}_BustRim", (0.0, 0.0, 0.44), 0.50, 0.048, mat_trim, segs=36)
    return [base, rim]


def _aim_bone_armature_dir(rig: bpy.types.Object, bone_name: str, target_dir: Vector) -> None:
    """Rotate a pose bone in ARMATURE local space so its +Y (head->tail) aligns exactly with target_dir."""
    pb = rig.pose.bones[bone_name]
    bpy.context.view_layer.update()
    cur_dir = (pb.tail - pb.head).normalized()
    tgt = target_dir.normalized()
    delta_q = cur_dir.rotation_difference(tgt)
    new_mat = delta_q.to_matrix().to_4x4() @ pb.matrix.to_3x3().to_4x4()
    new_mat.translation = pb.matrix.translation
    pb.matrix = new_mat
    bpy.context.view_layer.update()


def _reset_pose_quats(rig: bpy.types.Object, base_quats: dict[str, Quaternion]) -> None:
    for bn, q in base_quats.items():
        pb = rig.pose.bones[bn]
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = q.copy()
    bpy.context.view_layer.update()


def _show_bust_meshes(hero: str, keep_extra: set[str], sc: bpy.types.Scene) -> list[bpy.types.Object]:
    prefix = hero.capitalize() + "_"
    allowed = {
        f"{prefix}Body",
        f"{prefix}Head",
        f"{prefix}ArmLeft",
        f"{prefix}ArmRight",
        *keep_extra,
    }
    visible: list[bpy.types.Object] = []
    for obj in sc.objects:
        if obj.type != "MESH":
            continue
        show = obj.name in allowed
        obj.hide_render = not show
        if show:
            visible.append(obj)
    return visible


@dataclass
class EmoteController:
    emote: str
    rig: bpy.types.Object
    base_quats: dict[str, Quaternion]
    base_rig_z: float
    update_fn: object


def build_emote(emote: str, rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], EmoteController]:
    act = bpy.data.actions["Idle"]
    rig.animation_data.use_nla = False
    rig.animation_data.action = act
    rig.animation_data.action_slot = act.slots[0]
    sc.frame_set(int(act.frame_range[0]))
    bpy.context.view_layer.update()
    rig.animation_data.action = None
    base_quats = {pb.name: pb.rotation_quaternion.copy() for pb in rig.pose.bones}
    base_rig_z = rig.location.z

    mat_gold = make_celestial_material("E_Gold", "FFC828", metallic=0.72, roughness=0.22, emission_hex="FFAE18", emission_strength=0.95)
    mat_coral = make_celestial_material("E_Coral", "FF5B4A", roughness=0.26, emission_hex="FF4E3C", emission_strength=0.65)
    mat_cyan = make_celestial_material("E_Cyan", "38E0FF", roughness=0.12, coat=0.85, emission_hex="1CC8FF", emission_strength=0.95)
    mat_ink = make_celestial_material("E_Ink", "141A2E", roughness=0.35)
    mat_mint = make_celestial_material("E_Mint", "17C896", roughness=0.28, coat=0.38)
    mat_cream = make_celestial_material("E_Cream", "FFF6E4", roughness=0.26, emission_hex="FFF0B8", emission_strength=1.1)
    mat_blush = make_celestial_material("E_Blush", "FF7A88", roughness=0.45)

    # -----------------------------------------------------------------------
    # BRAVO: Base Barbarian — Joyful double clap in front of chest + rosy cheeks + crisp sparks
    # -----------------------------------------------------------------------
    if emote == "bravo":
        visible = _show_bust_meshes("barbarian", {"Barbarian_Hat"}, sc)
        bust = _build_bust_base("Bravo", "FFC21A", "8F2B24")
        _attach_to_bone(bust, rig, "root")
        visible.extend(bust)

        # NO brow pills on Barbarian bear hat! Only warm happy rosy cheeks on his face.
        face_props = [
            _ico("Bravo_CheekL", (0.35, -0.44, 1.56), (0.095, 0.036, 0.056), mat_blush),
            _ico("Bravo_CheekR", (-0.35, -0.44, 1.56), (0.095, 0.036, 0.056), mat_blush),
        ]
        _attach_to_bone(face_props, rig, "head")
        visible.extend(face_props)

        # Chunky golden & coral cheer stars bursting outward from clapping hands (clear of face!)
        sparks = []
        for k in range(6):
            ang = k * tau / 6.0 + pi / 6.0
            sp = _star4(f"Bravo_Spark_{k}", (0.0, -0.78, 1.05), 0.17, 0.068, 0.042, mat_gold if k % 2 == 0 else mat_coral)
            sparks.append((sp, ang))
        clap_ring = _torus("Bravo_Ring", (0.0, -0.60, 0.88), 0.24, 0.020, mat_gold, segs=28)
        clap_ring.rotation_euler = Euler((0.0, 0.0, 0.0))  # flat horizontal burst ring below beard
        _attach_to_bone([s for s, _ in sparks] + [clap_ring], rig, "root")
        visible.extend([s for s, _ in sparks] + [clap_ring])

        def update_bravo(phase: float) -> None:
            clap = 0.5 - 0.5 * cos(2.0 * phase)  # 2 joyful claps / 1.0s loop
            _reset_pose_quats(rig, base_quats)
            rig.location.z = base_rig_z + 0.07 * abs(sin(2.0 * phase))
            # Armature space: -Y is forward (toward camera), +X is left, +Z is up
            out_x = 0.85 - 0.52 * clap
            _aim_bone_armature_dir(rig, "upperarm.l", Vector((out_x, -0.82, -0.18)))
            _aim_bone_armature_dir(rig, "lowerarm.l", Vector((-0.62 * clap - 0.05, -0.88, 0.58)))
            _aim_bone_armature_dir(rig, "upperarm.r", Vector((-out_x, -0.82, -0.18)))
            _aim_bone_armature_dir(rig, "lowerarm.r", Vector((0.62 * clap + 0.05, -0.88, 0.58)))
            _aim_bone_armature_dir(rig, "head", Vector((0.06 * sin(phase), -0.16 * clap, 1.0)))

            burst = clap ** 1.5
            for k, (sp, ang) in enumerate(sparks):
                # Fan stars around left & right clapping zone (never covering nose/eyes)
                rx = 0.44 + 0.36 * burst
                rz = 0.36 + 0.24 * burst
                sp.location = Vector((cos(ang) * rx, -0.58, 1.10 + sin(ang) * rz))
                sv = 0.38 + 0.90 * burst
                sp.scale = Vector((sv, sv, sv))
            rs = 0.55 + 0.95 * burst
            clap_ring.scale = Vector((rs, rs, rs))
            clap_ring.location = Vector((0.0, -0.60, 0.88))
            bpy.context.view_layer.update()

        return visible, EmoteController("bravo", rig, base_quats, base_rig_z, update_bravo)

    # -----------------------------------------------------------------------
    # OOPS: Base Rogue — Hand on forehead + comical shrug, glossy sweat drop & dizzy stars
    # -----------------------------------------------------------------------
    if emote == "oops":
        visible = _show_bust_meshes("rogue", set(), sc)
        bust = _build_bust_base("Oops", "D99400", "2C4062")
        _attach_to_bone(bust, rig, "root")
        visible.extend(bust)

        o_mouth = _torus("Oops_Mouth", (0.0, -0.52, 1.44), 0.072, 0.025, mat_ink, segs=18)
        o_mouth.rotation_euler = Euler((pi / 2, 0, 0))
        face_props = [
            _pill("Oops_BrowL", (0.12, -0.50, 1.88), (0.31, -0.46, 1.76), 0.032, 0.026, mat_ink),
            _pill("Oops_BrowR", (-0.12, -0.50, 1.74), (-0.31, -0.46, 1.86), 0.032, 0.026, mat_ink),
            o_mouth,
            _ico("Oops_BlushL", (0.32, -0.46, 1.54), (0.088, 0.032, 0.052), mat_blush),
            _ico("Oops_BlushR", (-0.32, -0.46, 1.54), (0.088, 0.032, 0.052), mat_blush),
        ]
        _attach_to_bone(face_props, rig, "head")
        visible.extend(face_props)

        sweat = _teardrop("Oops_Sweat", (0.64, -0.22, 1.96), 0.135, 0.25, mat_cyan)
        bonk = _star4("Oops_Bonk", (-0.54, -0.32, 2.02), 0.18, 0.068, 0.042, mat_coral)
        dizzy_stars = [_star5(f"Oops_Star_{k}", (0, 0, 2.48), 0.15, 0.066, 0.040, mat_gold) for k in range(3)]
        _attach_to_bone([sweat, bonk] + dizzy_stars, rig, "root")
        visible.extend([sweat, bonk] + dizzy_stars)

        def update_oops(phase: float) -> None:
            wiggle = sin(phase)
            _reset_pose_quats(rig, base_quats)
            rig.location.z = base_rig_z + 0.035 * sin(2.0 * phase)
            # Right arm raised up to temple/forehead (rubbing sheepishly)
            _aim_bone_armature_dir(rig, "upperarm.r", Vector((-0.78, -0.58, 0.44)))
            _aim_bone_armature_dir(rig, "lowerarm.r", Vector((0.36 + 0.14 * sin(2.0 * phase), -0.45, 0.92)))
            # Left arm raised out sideways in comical "whoops!" shrug
            _aim_bone_armature_dir(rig, "upperarm.l", Vector((0.92, -0.28, -0.10 + 0.16 * wiggle)))
            _aim_bone_armature_dir(rig, "lowerarm.l", Vector((0.68, -0.52, 0.64 + 0.16 * wiggle)))
            _aim_bone_armature_dir(rig, "head", Vector((0.16 + 0.05 * wiggle, -0.06, 1.0)))

            drop_t = 0.5 - 0.5 * cos(phase)
            sweat.location = Vector((0.64 + 0.03 * drop_t, -0.20, 2.04 - 0.28 * drop_t))
            sw_s = 0.92 + 0.20 * sin(phase)
            sweat.scale = Vector((sw_s, sw_s, sw_s))
            bk_s = 0.60 + 0.50 * abs(sin(2.0 * phase))
            bonk.scale = Vector((bk_s, bk_s, bk_s))
            for k, st in enumerate(dizzy_stars):
                a = phase + k * tau / 3.0
                st.location = Vector((0.48 * cos(a), 0.16 * sin(a) - 0.06, 2.40 + 0.09 * sin(a)))
                st.rotation_euler = Euler((0.0, 0.18, 0.15 * sin(a)))
            bpy.context.view_layer.update()

        return visible, EmoteController("oops", rig, base_quats, base_rig_z, update_oops)

    # -----------------------------------------------------------------------
    # WOW: Base Mage — Both hands cupped to cheeks, popping hat, golden star-eyes & wonder bursts
    # -----------------------------------------------------------------------
    if emote == "wow":
        visible = _show_bust_meshes("mage", {"Mage_Hat"}, sc)
        bust = _build_bust_base("Wow", "FFC21A", "2B3A86")
        _attach_to_bone(bust, rig, "root")
        visible.extend(bust)

        hat_obj = bpy.data.objects["Mage_Hat"]
        hat_rest_verts = [v.co.copy() for v in hat_obj.data.vertices]

        star_l = _star4("Wow_EyeL", (0.20, -0.52, 1.62), 0.135, 0.048, 0.038, mat_gold)
        star_r = _star4("Wow_EyeR", (-0.20, -0.52, 1.62), 0.135, 0.048, 0.038, mat_gold)
        o_mouth = _ico("Wow_Mouth", (0.0, -0.52, 1.40), (0.118, 0.056, 0.132), mat_ink)
        mouth_hi = _ico("Wow_MouthIn", (0.0, -0.55, 1.36), (0.072, 0.032, 0.054), mat_coral)
        brow_l = _pill("Wow_BrowL", (0.10, -0.50, 1.84), (0.30, -0.46, 1.82), 0.034, 0.028, mat_ink)
        brow_r = _pill("Wow_BrowR", (-0.10, -0.50, 1.84), (-0.30, -0.46, 1.82), 0.034, 0.028, mat_ink)
        face_props = [star_l, star_r, o_mouth, mouth_hi, brow_l, brow_r]
        _attach_to_bone(face_props, rig, "head")
        visible.extend(face_props)

        w_sparks = []
        for k in range(6):
            ang = k * tau / 6.0 + pi / 6.0
            mat_s = mat_gold if k % 2 == 0 else mat_cyan
            sp = _star4(f"Wow_Spark_{k}", (0, 0, 1.6), 0.19, 0.068, 0.042, mat_s)
            w_sparks.append((sp, ang))
        _attach_to_bone([s for s, _ in w_sparks], rig, "root")
        visible.extend([s for s, _ in w_sparks])

        def update_wow(phase: float) -> None:
            pop = 0.5 - 0.5 * cos(phase)
            _reset_pose_quats(rig, base_quats)
            rig.location.z = base_rig_z + 0.06 * pop
            # Both arms raised WIDE beside cheeks so both golden star-eyes stay 100% clear!
            _aim_bone_armature_dir(rig, "upperarm.l", Vector((0.98, -0.32, 0.14 + 0.14 * pop)))
            _aim_bone_armature_dir(rig, "lowerarm.l", Vector((0.20, -0.44, 0.96)))
            _aim_bone_armature_dir(rig, "upperarm.r", Vector((-0.98, -0.32, 0.14 + 0.14 * pop)))
            _aim_bone_armature_dir(rig, "lowerarm.r", Vector((-0.20, -0.44, 0.96)))
            _aim_bone_armature_dir(rig, "head", Vector((0.0, 0.06 + 0.10 * pop, 1.0)))

            # Physically pop Mage_Hat straight upward cleanly
            dz_hat = 0.36 * (pop ** 0.85)
            for i, rv in enumerate(hat_rest_verts):
                hat_obj.data.vertices[i].co = Vector((rv.x, rv.y, rv.z + dz_hat))
            hat_obj.data.update()

            es = 0.90 + 0.34 * pop
            star_l.scale = Vector((es, es, es))
            star_r.scale = Vector((es, es, es))
            star_l.rotation_euler = Euler((0.0, 0.32 * sin(phase), 0.0))
            star_r.rotation_euler = Euler((0.0, -0.32 * sin(phase), 0.0))
            for k, (sp, ang) in enumerate(w_sparks):
                dist = 0.84 + 0.34 * pop
                sp.location = Vector((cos(ang) * dist, -0.18, 1.88 + sin(ang) * dist * 0.92))
                sc_v = 0.45 + 0.80 * (0.5 + 0.5 * sin(phase + k * 1.05))
                sp.scale = Vector((sc_v, sc_v, sc_v))
            bpy.context.view_layer.update()

        return visible, EmoteController("wow", rig, base_quats, base_rig_z, update_wow)

    # -----------------------------------------------------------------------
    # RESPECT: Base Knight — Crisp visor salute + noble nod, golden laurel wreath & honor glint
    # -----------------------------------------------------------------------
    visible = _show_bust_meshes("knight", {"Knight_Helmet"}, sc)
    bust = _build_bust_base("Respect", "FFC21A", "2C486C")
    _attach_to_bone(bust, rig, "root")
    visible.extend(bust)

    # Golden + mint laurel half-wreath connected by curved golden stem arcs so it reads crisply at 64 px
    laurel_objs: list[bpy.types.Object] = []
    for side in (-1.0, 1.0):
        pts = []
        for k in range(5):
            ang = -0.35 + k * 0.28
            lx = side * (0.58 + 0.14 * sin(ang * 1.4))
            lz = 0.48 + k * 0.14
            pts.append((lx, -0.05, lz))
            leaf = _ico(f"Resp_Leaf_{side:+.0f}_{k}", (lx, -0.05, lz), (0.105, 0.044, 0.064), mat_gold if k % 2 == 0 else mat_mint, sub=1)
            leaf.rotation_euler = Euler((0.0, side * (0.55 - k * 0.12), 0.0))
            laurel_objs.append(leaf)
        for k in range(4):
            stem = _pill(f"Resp_Stem_{side:+.0f}_{k}", pts[k], pts[k + 1], 0.024, 0.022, mat_gold, segs=8)
            laurel_objs.append(stem)
    _attach_to_bone(laurel_objs, rig, "root")
    visible.extend(laurel_objs)

    glint_visor = _star4("Respect_Glint", (-0.32, -0.68, 1.92), 0.19, 0.052, 0.042, mat_cream)
    honor_a = _star4("Respect_HonorA", (0.62, -0.22, 2.26), 0.15, 0.052, 0.036, mat_gold)
    honor_b = _star4("Respect_HonorB", (-0.68, -0.22, 2.18), 0.12, 0.044, 0.032, mat_gold)
    _attach_to_bone([glint_visor, honor_a, honor_b], rig, "root")
    visible.extend([glint_visor, honor_a, honor_b])

    def update_respect(phase: float) -> None:
        salute = 0.5 - 0.5 * cos(phase)
        _reset_pose_quats(rig, base_quats)
        rig.location.z = base_rig_z + 0.025 * sin(phase)
        # Right armored arm executes crisp visor salute touching right helmet brow!
        _aim_bone_armature_dir(rig, "upperarm.r", Vector((-0.82, -0.58, 0.34 + 0.12 * salute)))
        _aim_bone_armature_dir(rig, "lowerarm.r", Vector((0.36, -0.48, 0.90)))
        # Left fist placed honorably across chest rosette
        _aim_bone_armature_dir(rig, "upperarm.l", Vector((0.52, -0.58, -0.58)))
        _aim_bone_armature_dir(rig, "lowerarm.l", Vector((-0.78, -0.42, 0.36)))
        # Dignified noble nod
        _aim_bone_armature_dir(rig, "head", Vector((0.0, -0.20 * salute, 1.0)))

        gs = 0.38 + 1.02 * (salute ** 1.4)
        glint_visor.scale = Vector((gs, gs, gs))
        glint_visor.location = Vector((-0.34 + 0.22 * salute, -0.68, 1.94 - 0.04 * salute))
        hs_a = 0.55 + 0.65 * (0.5 + 0.5 * sin(phase))
        hs_b = 0.55 + 0.65 * (0.5 + 0.5 * sin(phase + pi))
        honor_a.scale = Vector((hs_a, hs_a, hs_a))
        honor_b.scale = Vector((hs_b, hs_b, hs_b))
        bpy.context.view_layer.update()

    return visible, EmoteController("respect", rig, base_quats, base_rig_z, update_respect)
