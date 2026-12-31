"""Four all-original ultra-legendary celestial hero ensembles with real 3D mesh deformation.

Each build returns (visible_objects, CelestialAnimator):
  - knight    = Radiant Ivory (Seraph of the White Star: 6-tier feathered wings, sunburst astrolabe halo, twin crescent moons)
  - mage      = Ultramarine   (Archon of the Deep Firmament: 4-lobe nebula crystal wings, armillary halo, 3 moons + staff orrery)
  - rogue     = Aurora        (Phantom of the Boreal Veil: angular crystal-pinion wings + aurora veils, eclipse halo, helical comets)
  - barbarian = Rose Sun      (Titan of the Solar Dawn: armored solar-ray flame wings, 12-ray corona, ringed dwarf-moon + solar axe)

All dynamic wings, ribbons/veils, and comet trails deform actual 3D vertices every frame
over a strictly periodic 16-frame half-open phase (phase = tau * f / 16).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from materials import (  # noqa: E402
    make_celestial_material,
    make_gradient_emissive_material,
    modulate_material_emission,
)


def _attach_to_bone(objs: list[bpy.types.Object], rig: bpy.types.Object, bone_name: str) -> None:
    """Lock world-authored objects onto a pose bone using verified Blender 5.2 transform math."""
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


def _attach_to_world_origin(obj: bpy.types.Object, sc: bpy.types.Scene) -> bpy.types.Object:
    sc.collection.objects.link(obj)
    return obj


def _new_mesh_obj(
    name: str,
    verts: list[tuple[float, float, float]],
    faces: list[tuple[int, ...]],
    mat: bpy.types.Material,
    *,
    smooth: bool = True,
    uvs: list[tuple[float, float]] | None = None,
    mat_indices: list[int] | None = None,
    extra_mats: list[bpy.types.Material] | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces, shade_flat=not smooth)
    mesh.materials.append(mat)
    if extra_mats:
        for em in extra_mats:
            mesh.materials.append(em)
    if mat_indices:
        mesh.polygons.foreach_set("material_index", mat_indices)
    if uvs is not None:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                uv_layer.data[li].uv = uvs[vi]
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _build_torus_obj(
    name: str,
    radius: float,
    thickness: float,
    mat: bpy.types.Material,
    *,
    major_seg: int = 48,
    minor_seg: int = 10,
    arc: float = tau,
    taper_ends: bool = False,
) -> bpy.types.Object:
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, int, int, int]] = []
    closed = arc >= tau - 1e-4
    ring_count = major_seg if closed else major_seg + 1
    for i in range(ring_count):
        u = i / major_seg
        a = -arc * 0.5 + arc * u
        t_local = thickness * (0.20 + 0.80 * sin(u * pi)) if taper_ends else thickness
        for j in range(minor_seg):
            b = j * tau / minor_seg
            r = radius + t_local * cos(b)
            verts.append((r * cos(a), t_local * sin(b), r * sin(a)))
    for i in range(major_seg):
        ni = (i + 1) % ring_count
        if not closed and i + 1 >= ring_count:
            break
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            a0 = i * minor_seg + j
            b0 = ni * minor_seg + j
            b1 = ni * minor_seg + nj
            a1 = i * minor_seg + nj
            faces.append((a0, b0, b1, a1))
    if not closed:
        faces.append(tuple(reversed(range(minor_seg))))
        end_base = major_seg * minor_seg
        faces.append(tuple(end_base + j for j in range(minor_seg)))
    return _new_mesh_obj(name, verts, faces, mat, smooth=True)


def _build_crescent_moon(
    name: str,
    radius: float,
    max_thickness: float,
    mat: bpy.types.Material,
    *,
    arc: float = pi * 1.46,
    major_seg: int = 28,
    minor_seg: int = 10,
) -> bpy.types.Object:
    """Sculpt a sleek plump 3D crescent moon with pointed horn tips in the XZ plane."""
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, int, int, int]] = []
    for i in range(major_seg + 1):
        u = i / major_seg
        a = -arc * 0.5 + arc * u + pi * 0.15
        belly = max(0.05, sin(u * pi) ** 0.88)
        r_mid = radius
        rad_w = max_thickness * belly
        rad_y = max_thickness * 0.72 * belly
        for j in range(minor_seg):
            b = j * tau / minor_seg
            rr = r_mid + rad_w * cos(b)
            yy = rad_y * sin(b)
            verts.append((rr * cos(a), yy, rr * sin(a)))
    for i in range(major_seg):
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            a0 = i * minor_seg + j
            b0 = (i + 1) * minor_seg + j
            b1 = (i + 1) * minor_seg + nj
            a1 = i * minor_seg + nj
            faces.append((a0, b0, b1, a1))
    faces.append(tuple(reversed(range(minor_seg))))
    eb = major_seg * minor_seg
    faces.append(tuple(eb + j for j in range(minor_seg)))
    return _new_mesh_obj(name, verts, faces, mat, smooth=True)


def _build_star_octa(name: str, rx: float, rz: float, mat: bpy.types.Material) -> bpy.types.Object:
    verts = [
        (rx, 0, 0),
        (0, rx * 0.65, 0),
        (-rx, 0, 0),
        (0, -rx * 0.65, 0),
        (0, 0, rz),
        (0, 0, -rz),
    ]
    faces = [
        (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4),
        (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5),
    ]
    return _new_mesh_obj(name, verts, faces, mat, smooth=False)


def _build_icosphere(name: str, radius: float, mat: bpy.types.Material, sub: int = 2) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
    bm.verts.index_update()
    verts = [tuple(v.co) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return _new_mesh_obj(name, verts, faces, mat, smooth=True)


def _build_sun_ray_ring(
    name: str,
    inner_r: float,
    long_r: float,
    short_r: float,
    count: int,
    base_half_w: float,
    depth: float,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Build beveled alternating-length sunburst spikes around the XZ plane."""
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    for k in range(count):
        ang = k * tau / count
        out_r = long_r if k % 2 == 0 else short_r
        hw = base_half_w * (1.0 if k % 2 == 0 else 0.72)
        dp = depth * (1.0 if k % 2 == 0 else 0.75)
        ca, sa = cos(ang), sin(ang)
        tx, tz = -sa, ca
        base_idx = len(verts)
        # 4 base diamond-profile points + 1 sharp tip
        verts.append((inner_r * ca + hw * tx, 0.0, inner_r * sa + hw * tz))
        verts.append((inner_r * ca, dp, inner_r * sa))
        verts.append((inner_r * ca - hw * tx, 0.0, inner_r * sa - hw * tz))
        verts.append((inner_r * ca, -dp, inner_r * sa))
        verts.append((out_r * ca, 0.0, out_r * sa))
        faces.append((base_idx + 0, base_idx + 1, base_idx + 4))
        faces.append((base_idx + 1, base_idx + 2, base_idx + 4))
        faces.append((base_idx + 2, base_idx + 3, base_idx + 4))
        faces.append((base_idx + 3, base_idx + 0, base_idx + 4))
        faces.append((base_idx + 3, base_idx + 2, base_idx + 1, base_idx + 0))
    return _new_mesh_obj(name, verts, faces, mat, smooth=False)


# ---------------------------------------------------------------------------
# Live 3D Deforming Primitives (Wings, Ribbons/Veils, Orbiting Comets, Halos)
# ---------------------------------------------------------------------------

def _append_sculpted_blade(
    verts: list[tuple[float, float, float]],
    faces: list[tuple[int, ...]],
    meta: list[tuple[float, float, int, float]],
    uvs: list[tuple[float, float]],
    mat_indices: list[int],
    *,
    side: float,
    root: Vector,
    tip: Vector,
    arch_vec: Vector,
    chord_vec: Vector,
    max_width: float,
    thickness: float,
    segs: int,
    layer_idx: int,
    mat_idx: int,
    tip_sharpness: float = 0.72,
    shape_mode: str = "feather",
) -> None:
    """Append one subdivided 3D airfoil/feather/crystal-blade mesh with full bending resolution."""
    base_vi = len(verts)
    span_dir = tip - root
    normal = span_dir.cross(chord_vec)
    if normal.length < 1e-5:
        normal = Vector((0.0, 1.0, 0.0))
    normal.normalize()
    cdir = chord_vec.normalized()
    # 6 cross-section ring points (leading edge, upper-front, upper-back, trailing edge, lower-back, lower-front)
    prof = [
        (0.0, 1.0),
        (0.85, 0.42),
        (0.85, -0.42),
        (0.0, -1.0),
        (-0.78, -0.40),
        (-0.78, 0.40),
    ]
    n_p = len(prof)
    for s in range(segs + 1):
        u = s / segs
        center = root.lerp(tip, u) + arch_vec * sin(u * pi)
        if shape_mode == "feather":
            w = max_width * (0.28 + 0.72 * sin(u * pi * 0.88)) * (1.0 - (u ** 3.2) * tip_sharpness)
        elif shape_mode == "moth":
            w = max_width * (0.22 + 0.95 * (sin(u * pi * 0.92) ** 0.72)) * (1.0 - 0.55 * (u ** 3.0))
        elif shape_mode == "crystal":
            w = max_width * (0.35 + 0.65 * (1.0 - abs(2.0 * u - 0.72) * 0.75)) * (1.0 - 0.92 * (u ** 2.6))
        else:  # flame blade
            w = max_width * (0.32 + 0.80 * sin(u * pi * 0.86)) * (1.0 - 0.88 * (u ** 2.2))
        w = max(0.008, w)
        t = max(0.006, thickness * (1.0 - 0.68 * u))
        for p_idx, (ny, cw) in enumerate(prof):
            v_pt = center + cdir * (cw * w) + normal * (ny * t)
            verts.append((v_pt.x, v_pt.y, v_pt.z))
            meta.append((u, cw, layer_idx, side))
            uvs.append((u, p_idx / n_p))
    for s in range(segs):
        for p_idx in range(n_p):
            np_idx = (p_idx + 1) % n_p
            a0 = base_vi + s * n_p + p_idx
            b0 = base_vi + (s + 1) * n_p + p_idx
            b1 = base_vi + (s + 1) * n_p + np_idx
            a1 = base_vi + s * n_p + np_idx
            faces.append((a0, b0, b1, a1))
            mat_indices.append(mat_idx)
    # Root and tip caps
    faces.append(tuple(base_vi + p_idx for p_idx in reversed(range(n_p))))
    mat_indices.append(mat_idx)
    tip_base = base_vi + segs * n_p
    faces.append(tuple(tip_base + p_idx for p_idx in range(n_p)))
    mat_indices.append(mat_idx)


@dataclass
class DeformingWing:
    obj: bpy.types.Object
    rest_verts: list[Vector]
    meta: list[tuple[float, float, int, float]]  # (u_span, v_chord, layer_idx, side)
    pivot_l: Vector
    pivot_r: Vector
    flap_amp: float
    flex_y: float
    flex_z: float
    tip_flutter: float
    layer_lag: float

    def update(self, phase: float) -> float:
        mesh = self.obj.data
        max_disp = 0.0
        for i, rv in enumerate(self.rest_verts):
            u, _vc, layer, side = self.meta[i]
            piv = self.pivot_l if side > 0 else self.pivot_r
            lag = layer * self.layer_lag
            # 1) Hinge flap rotation around Z-axis (sweeps wing forward/back smoothly)
            ang_z = side * self.flap_amp * sin(phase - lag)
            ca, sa = cos(ang_z), sin(ang_z)
            dx, dy, dz = rv.x - piv.x, rv.y - piv.y, rv.z - piv.z
            rx = piv.x + dx * ca - dy * sa
            ry = piv.y + dx * sa + dy * ca
            rz = piv.z + dz
            # 2) Continuous spanwise whip bend + secondary tip harmonic flutter
            bend = u ** 1.55
            flut = u ** 2.15
            ry += self.flex_y * bend * sin(phase - 1.25 * u - lag)
            rz += self.flex_z * bend * cos(phase - 1.15 * u - lag)
            ry += self.tip_flutter * flut * sin(2.0 * phase - 2.6 * u - lag)
            nv = mesh.vertices[i].co
            nv.x, nv.y, nv.z = rx, ry, rz
            d = (nv - rv).length
            if d > max_disp:
                max_disp = d
        mesh.update()
        return max_disp


@dataclass
class DeformingRibbon:
    obj: bpy.types.Object
    rest_verts: list[Vector]
    us: list[float]
    amp_x: float
    amp_y: float
    amp_z: float
    wave_freq: float
    phase_offset: float

    def update(self, phase: float) -> float:
        mesh = self.obj.data
        max_disp = 0.0
        for i, rv in enumerate(self.rest_verts):
            u = self.us[i]
            env = u ** 1.25
            arg = self.wave_freq * u - phase + self.phase_offset
            nx = rv.x + self.amp_x * env * sin(arg)
            ny = rv.y + self.amp_y * env * cos(arg * 1.0 + 0.6)
            nz = rv.z + self.amp_z * env * sin(arg * 2.0) * 0.45
            nv = mesh.vertices[i].co
            nv.x, nv.y, nv.z = nx, ny, nz
            d = (nv - rv).length
            if d > max_disp:
                max_disp = d
        mesh.update()
        return max_disp


def _make_ribbon(
    name: str,
    ctrl_pts: list[Vector],
    widths: list[float],
    thickness: float,
    mat: bpy.types.Material,
    *,
    segs: int = 18,
    phase_offset: float = 0.0,
    amp_x: float = 0.14,
    amp_y: float = 0.12,
    amp_z: float = 0.08,
    wave_freq: float = 4.6,
    ribbon_normal: Vector = Vector((0.0, 1.0, 0.0)),
) -> DeformingRibbon:
    """Build a thick subdivided 3D ribbon/aurora curtain with U=0 root -> U=1 fading tip."""
    def sample_poly(pts, vals, u):
        f = u * (len(pts) - 1)
        idx = min(len(pts) - 2, int(f))
        t = f - idx
        p = pts[idx].lerp(pts[idx + 1], t)
        w = vals[idx] * (1.0 - t) + vals[idx + 1] * t
        return p, w

    verts: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    us: list[float] = []
    faces: list[tuple[int, int, int, int]] = []
    n_dir = ribbon_normal.normalized()
    for s in range(segs + 1):
        u = s / segs
        u_next = min(1.0, u + 0.02)
        p, w = sample_poly(ctrl_pts, widths, u)
        pn, _ = sample_poly(ctrl_pts, widths, u_next)
        tang = (pn - p) if (pn - p).length > 1e-5 else Vector((0, 0, -1))
        tang.normalize()
        side = tang.cross(n_dir)
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        bn = side.cross(tang).normalized()
        th = thickness * (1.0 - 0.65 * u)
        ring_pts = [
            p + side * w + bn * th,
            p + side * w - bn * th,
            p - side * w - bn * th,
            p - side * w + bn * th,
        ]
        for j, rp in enumerate(ring_pts):
            verts.append((rp.x, rp.y, rp.z))
            uvs.append((u, j / 4.0))
            us.append(u)
    for s in range(segs):
        for j in range(4):
            nj = (j + 1) % 4
            a0 = s * 4 + j
            b0 = (s + 1) * 4 + j
            b1 = (s + 1) * 4 + nj
            a1 = s * 4 + nj
            faces.append((a0, b0, b1, a1))
    faces.append((3, 2, 1, 0))
    eb = segs * 4
    faces.append((eb + 0, eb + 1, eb + 2, eb + 3))
    obj = _new_mesh_obj(name, verts, faces, mat, smooth=True, uvs=uvs)
    rest = [Vector(v) for v in verts]
    return DeformingRibbon(obj, rest, us, amp_x, amp_y, amp_z, wave_freq, phase_offset)


@dataclass
class OrbitingComet:
    body_obj: bpy.types.Object
    tail_obj: bpy.types.Object
    center: Vector
    u_axis: Vector
    v_axis: Vector
    rx: float
    ry: float
    phi0: float
    speed_mult: int  # integer for exact loop periodicity
    arc_len: float
    tail_segs: int
    tail_r0: float
    extra_ring: bpy.types.Object | None = None
    body_rot_speed: float = 0.0

    def _eval_pos(self, phi: float) -> Vector:
        return self.center + self.u_axis * (self.rx * cos(phi)) + self.v_axis * (self.ry * sin(phi))

    def update(self, phase: float) -> float:
        phi = self.phi0 + self.speed_mult * phase
        head_p = self._eval_pos(phi)
        self.body_obj.location = head_p
        # Orient moon/body gently and keep strictly periodic
        self.body_obj.rotation_euler = Euler((0.28 * sin(phase), self.body_rot_speed * phase, phi * 0.0))
        if self.extra_ring is not None:
            self.extra_ring.location = head_p
            self.extra_ring.rotation_euler = Euler((1.12, 0.35, phase))

        # Rebuild deforming 3D curved comet-tail tube vertices directly
        mesh = self.tail_obj.data
        sides = 6
        max_disp = 0.0
        for s in range(self.tail_segs + 1):
            u = s / self.tail_segs
            s_phi = phi - u * self.arc_len
            p = self._eval_pos(s_phi)
            p_prev = self._eval_pos(s_phi - 0.04)
            tang = (p - p_prev).normalized()
            up = Vector((0, 0, 1))
            if abs(tang.dot(up)) > 0.9:
                up = Vector((0, 1, 0))
            n1 = tang.cross(up).normalized()
            n2 = tang.cross(n1).normalized()
            shimmer = 1.0 + 0.16 * sin(3.0 * phase - 6.0 * u)
            rad = self.tail_r0 * ((1.0 - u) ** 1.35) * shimmer
            rad = max(0.004, rad)
            for j in range(sides):
                b = j * tau / sides
                off = n1 * (rad * cos(b)) + n2 * (rad * sin(b))
                idx = s * sides + j
                co = mesh.vertices[idx].co
                old_x, old_y, old_z = co.x, co.y, co.z
                co.x, co.y, co.z = p.x + off.x, p.y + off.y, p.z + off.z
                if s == 0 and j == 0:
                    max_disp = sqrt((co.x - old_x) ** 2 + (co.y - old_y) ** 2 + (co.z - old_z) ** 2)
        mesh.update()
        return max_disp


def _make_orbiting_comet(
    name: str,
    body_obj: bpy.types.Object,
    tail_mat: bpy.types.Material,
    *,
    center: Vector,
    tilt_euler: tuple[float, float, float],
    rx: float,
    ry: float,
    phi0: float,
    speed_mult: int = 1,
    arc_len: float = 1.65,
    tail_segs: int = 18,
    tail_r0: float = 0.075,
    extra_ring: bpy.types.Object | None = None,
    body_rot_speed: float = 0.0,
) -> OrbitingComet:
    rmat = Euler(tilt_euler).to_matrix()
    u_axis = (rmat @ Vector((1, 0, 0))).normalized()
    v_axis = (rmat @ Vector((0, 1, 0))).normalized()
    sides = 6
    verts = [(0.0, 0.0, 0.0)] * ((tail_segs + 1) * sides)
    uvs = []
    for s in range(tail_segs + 1):
        u = s / tail_segs
        for j in range(sides):
            uvs.append((u, j / sides))
    faces = []
    for s in range(tail_segs):
        for j in range(sides):
            nj = (j + 1) % sides
            a0 = s * sides + j
            b0 = (s + 1) * sides + j
            b1 = (s + 1) * sides + nj
            a1 = s * sides + nj
            faces.append((a0, b0, b1, a1))
    faces.append(tuple(reversed(range(sides))))
    eb = tail_segs * sides
    faces.append(tuple(eb + j for j in range(sides)))
    tail_obj = _new_mesh_obj(f"{name}_Tail", verts, faces, tail_mat, smooth=True, uvs=uvs)
    oc = OrbitingComet(
        body_obj=body_obj,
        tail_obj=tail_obj,
        center=center,
        u_axis=u_axis,
        v_axis=v_axis,
        rx=rx,
        ry=ry,
        phi0=phi0,
        speed_mult=speed_mult,
        arc_len=arc_len,
        tail_segs=tail_segs,
        tail_r0=tail_r0,
        extra_ring=extra_ring,
        body_rot_speed=body_rot_speed,
    )
    oc.update(0.0)
    return oc


@dataclass
class HaloSpinner:
    obj: bpy.types.Object
    base_euler: Euler
    axis: str  # 'x', 'y', 'z'
    steps: int  # integer multiples of tau/symmetry -> exact wrap!
    symmetry: int = 1
    bob_amp: float = 0.0
    base_loc: Vector = field(default_factory=lambda: Vector((0, 0, 0)))

    def update(self, phase: float) -> None:
        ang = phase * self.steps / max(1, self.symmetry)
        e = self.base_euler.copy()
        setattr(e, self.axis, getattr(e, self.axis) + ang)
        self.obj.rotation_euler = e
        if self.bob_amp > 0.0:
            self.obj.location = self.base_loc + Vector((0.0, 0.0, self.bob_amp * sin(phase)))


@dataclass
class CelestialAnimator:
    wings: list[DeformingWing] = field(default_factory=list)
    ribbons: list[DeformingRibbon] = field(default_factory=list)
    comets: list[OrbitingComet] = field(default_factory=list)
    halos: list[HaloSpinner] = field(default_factory=list)
    pulse_mats: list[tuple[bpy.types.Material, float, float]] = field(default_factory=list)  # (mat, base, amp)
    orb_groups: list[tuple[bpy.types.Object, Vector, float, float]] = field(default_factory=list)  # (obj, rest, amp_z, phase_off)
    mini_orbits: list[tuple[bpy.types.Object, Vector, float, float, float]] = field(default_factory=list)  # (obj, center, r, phi0, mult)

    def update(self, frame_idx: int, total_frames: int = 16) -> float:
        phase = tau * (frame_idx / total_frames)
        max_deform = 0.0
        for w in self.wings:
            d = w.update(phase)
            if d > max_deform:
                max_deform = d
        for rb in self.ribbons:
            d = rb.update(phase)
            if d > max_deform:
                max_deform = d
        for cm in self.comets:
            cm.update(phase)
        for hl in self.halos:
            hl.update(phase)
        for mat, base_s, amp in self.pulse_mats:
            modulate_material_emission(mat, base_s, 1.0 + amp * sin(phase))
        for obj, rest, amp_z, poff in self.orb_groups:
            obj.location = rest + Vector((0.0, 0.0, amp_z * sin(phase + poff)))
        for obj, ctr, r, phi0, mult in self.mini_orbits:
            a = phi0 + mult * phase
            obj.location = ctr + Vector((r * cos(a), r * sin(a) * 0.45, r * sin(a) * 0.25))
        return max_deform


def _show_hero_meshes(hero: str, keep: set[str], sc: bpy.types.Scene, hide: set[str] | None = None) -> list[bpy.types.Object]:
    prefix = hero.capitalize() + "_"
    hide = hide or set()
    visible: list[bpy.types.Object] = []
    for obj in sc.objects:
        if obj.type != "MESH":
            continue
        if obj.name == "Icosphere" or obj.name in hide:
            obj.hide_render = True
            continue
        show = obj.name in keep or (
            obj.name.startswith(prefix)
            and obj.name not in (f"{prefix}Helmet", f"{prefix}Hat")
        )
        if obj.name in keep:
            show = True
        obj.hide_render = not show
        if show:
            visible.append(obj)
    return visible


def _parent_to_rig_group(objs: list[bpy.types.Object], rig: bpy.types.Object, bone_name: str, visible: list[bpy.types.Object]) -> None:
    _attach_to_bone(objs, rig, bone_name)
    visible.extend(objs)


def _create_centered_halo_part(obj: bpy.types.Object, world_pos: Vector, rot_euler: tuple[float, float, float]) -> bpy.types.Object:
    obj.location = world_pos
    obj.rotation_euler = Euler(rot_euler)
    return obj


# ---------------------------------------------------------------------------
# Hero 1: KNIGHT — Radiant Ivory (Seraph of the White Star)
# ---------------------------------------------------------------------------

def _build_knight(rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], CelestialAnimator]:
    visible = _show_hero_meshes("knight", {"Knight_Helmet", "1H_Sword", "Badge_Shield"}, sc)
    anim = CelestialAnimator()

    mat_ivory = make_celestial_material(
        "K_IvoryFeather", "FFF2DA",
        roughness=0.22, coat=0.78, coat_tint="FFD87A",
        thin_film_nm=340.0, thin_film_ior=1.45,
        fresnel_rim_hex="FFB830", fresnel_strength=1.65, fresnel_power=0.38,
    )
    mat_gold = make_celestial_material(
        "K_SovereignGold", "FFC933",
        metallic=0.88, roughness=0.18, coat=0.52,
        thin_film_nm=240.0, thin_film_ior=1.55,
        emission_hex="FFB21E", emission_strength=0.50,
        fresnel_rim_hex="FFF8CC", fresnel_strength=1.1,
    )
    mat_lapis = make_celestial_material(
        "K_Lapis", "1E46D4",
        metallic=0.28, roughness=0.24, coat=0.70,
        fresnel_rim_hex="78C4FF", fresnel_strength=1.4,
    )
    mat_star = make_celestial_material(
        "K_WhiteStar", "FFFDF4",
        roughness=0.14, emission_hex="FFE994", emission_strength=2.9,
        fresnel_rim_hex="FFFFFF", fresnel_strength=1.4,
    )
    mat_tail = make_gradient_emissive_material(
        "K_CometTail", "FFE278", "5CA4FF",
        base_emission=2.7, tip_emission=0.85, alpha_head=0.98, alpha_tail=0.16,
    )
    mat_sash = make_gradient_emissive_material(
        "K_SashRibbon", "1E4AD4", "FFD44C",
        base_emission=0.65, tip_emission=1.25, alpha_head=0.98, alpha_tail=0.42,
    )
    anim.pulse_mats.append((mat_star, 2.9, 0.22))

    # 1) 6-tier Archangel Feathered Wings (high soaring silhouette x ≈ ±1.58, z ≈ 0.85..2.75)
    verts, faces, meta, uvs, midx = [], [], [], [], []
    for side in (-1.0, 1.0):
        # Tier 0: soaring primary feathers
        primaries = [
            (Vector((side * 0.24, 0.28, 1.18)), Vector((side * 1.56, 0.62, 2.58)), Vector((0.0, 0.14, 0.26)), 0.19, 0.052),
            (Vector((side * 0.26, 0.30, 1.14)), Vector((side * 1.62, 0.56, 2.18)), Vector((0.0, 0.12, 0.16)), 0.19, 0.050),
            (Vector((side * 0.27, 0.32, 1.10)), Vector((side * 1.50, 0.52, 1.76)), Vector((0.0, 0.10, 0.10)), 0.18, 0.048),
            (Vector((side * 0.26, 0.33, 1.05)), Vector((side * 1.32, 0.48, 1.36)), Vector((0.0, 0.08, 0.05)), 0.17, 0.045),
        ]
        # Tier 1: royal secondary feathers
        secondaries = [
            (Vector((side * 0.24, 0.36, 1.02)), Vector((side * 1.10, 0.54, 1.02)), Vector((0.0, 0.08, 0.04)), 0.16, 0.042),
            (Vector((side * 0.22, 0.36, 0.96)), Vector((side * 0.90, 0.52, 0.72)), Vector((0.0, 0.06, -0.02)), 0.15, 0.040),
        ]
        # Tier 2: inner upper seraphic coverts (gold accented)
        coverts = [
            (Vector((side * 0.20, 0.24, 1.20)), Vector((side * 0.96, 0.44, 2.02)), Vector((0.0, 0.08, 0.16)), 0.15, 0.052),
            (Vector((side * 0.22, 0.25, 1.12)), Vector((side * 0.92, 0.42, 1.58)), Vector((0.0, 0.07, 0.09)), 0.14, 0.048),
        ]
        for root, tip, arch, w, th in primaries:
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root, tip=tip, arch_vec=arch,
                chord_vec=Vector((0.12 * side, -0.15, 0.98)),
                max_width=w, thickness=th, segs=10, layer_idx=0, mat_idx=0, shape_mode="feather",
            )
            # Slender gold quill spine along leading edge
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root + Vector((0, -0.03, 0.02)), tip=tip * 0.92 + root * 0.08 + Vector((0, -0.02, 0.02)),
                arch_vec=arch, chord_vec=Vector((0, 0, 1)),
                max_width=0.042, thickness=0.032, segs=8, layer_idx=0, mat_idx=1, shape_mode="crystal",
            )
        for root, tip, arch, w, th in secondaries:
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root, tip=tip, arch_vec=arch,
                chord_vec=Vector((0.1 * side, -0.15, 0.95)),
                max_width=w, thickness=th, segs=8, layer_idx=1, mat_idx=0, shape_mode="feather",
            )
        for root, tip, arch, w, th in coverts:
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root, tip=tip, arch_vec=arch,
                chord_vec=Vector((0.12 * side, -0.18, 0.96)),
                max_width=w, thickness=th, segs=8, layer_idx=2, mat_idx=1, shape_mode="feather",
            )
    wings_obj = _new_mesh_obj(
        "K_SeraphWings", verts, faces, mat_ivory, smooth=True, uvs=uvs,
        mat_indices=midx, extra_mats=[mat_gold],
    )
    anim.wings.append(
        DeformingWing(
            wings_obj, [Vector(v) for v in verts], meta,
            pivot_l=Vector((0.22, 0.28, 1.12)), pivot_r=Vector((-0.22, 0.28, 1.12)),
            flap_amp=0.14, flex_y=0.22, flex_z=0.14, tip_flutter=0.09, layer_lag=0.45,
        )
    )
    _parent_to_rig_group([wings_obj], rig, "chest", visible)

    # 2) Double-Ring Sunburst Astrolabe Halo behind helmet
    halo_ctr = Vector((0.0, 0.56, 2.02))
    h_inner = _create_centered_halo_part(_build_torus_obj("K_HaloInner", 0.56, 0.045, mat_gold, major_seg=48), halo_ctr, (0.0, 0.0, 0.0))
    h_rays = _create_centered_halo_part(_build_sun_ray_ring("K_HaloRays", 0.56, 0.92, 0.72, 12, 0.055, 0.028, mat_star), halo_ctr, (0.0, 0.0, 0.0))
    h_outer = _create_centered_halo_part(_build_torus_obj("K_HaloOuter", 0.88, 0.036, mat_lapis, major_seg=56), halo_ctr, (0.0, 0.0, 0.0))
    h_nodes = _create_centered_halo_part(_build_sun_ray_ring("K_HaloNodes", 0.86, 1.06, 0.92, 8, 0.048, 0.028, mat_gold), halo_ctr, (0.0, 0.0, 0.0))
    _parent_to_rig_group([h_inner, h_rays, h_outer, h_nodes], rig, "head", visible)
    anim.halos.append(HaloSpinner(h_rays, Euler((0, 0, 0)), "y", steps=1, symmetry=6))
    anim.halos.append(HaloSpinner(h_nodes, Euler((0, 0, 0)), "y", steps=-1, symmetry=4))

    # 3) Seraphic Winged Crown-Diadem + Star Crest on Helmet + Weapon Upgrades
    crest_objs: list[bpy.types.Object] = []
    diadem = _create_centered_halo_part(_build_torus_obj("K_Diadem", 0.48, 0.040, mat_gold, major_seg=32), Vector((0.0, -0.02, 2.26)), (pi / 2 + 0.12, 0.0, 0.0))
    brow_gem = _create_centered_halo_part(_build_star_octa("K_BrowStar", 0.095, 0.16, mat_star), Vector((0.0, -0.52, 2.34)), (0, 0, 0))
    apex_star = _create_centered_halo_part(_build_star_octa("K_ApexStar", 0.14, 0.28, mat_star), Vector((0.0, -0.02, 2.74)), (0, 0, 0))
    crest_objs.extend([diadem, brow_gem, apex_star])
    for s in (-1.0, 1.0):
        winglet = _create_centered_halo_part(_build_sun_ray_ring(f"K_HelmWing_{s:+.0f}", 0.0, 0.38, 0.26, 3, 0.055, 0.025, mat_ivory), Vector((s * 0.48, -0.02, 2.26)), (0.0, s * -0.45, 0.0))
        crest_objs.append(winglet)
    _parent_to_rig_group(crest_objs, rig, "head", visible)

    # Shield Sun-Aegis star crest + Luminous Sword Aura Blade
    shield_star = _create_centered_halo_part(_build_sun_ray_ring("K_ShieldSun", 0.06, 0.28, 0.18, 8, 0.04, 0.025, mat_gold), Vector((0.84, 0.04, 0.68)), (0.0, pi / 2, 0.0))
    shield_core = _create_centered_halo_part(_build_icosphere("K_ShieldCore", 0.095, mat_star), Vector((0.87, 0.04, 0.68)), (0, 0, 0))
    _parent_to_rig_group([shield_star, shield_core], rig, "handslot.l", visible)

    sword_aura = _create_centered_halo_part(_build_star_octa("K_SwordAura", 0.078, 0.56, mat_star), Vector((-0.56, -0.96, 0.64)), (pi / 2, 0.0, 0.0))
    _parent_to_rig_group([sword_aura], rig, "handslot.r", visible)

    # 4) Billowing ivory-lapis royal sashes behind cape
    for idx, side in enumerate((-1.0, 1.0)):
        ctrl = [
            Vector((side * 0.34, 0.26, 1.18)),
            Vector((side * 0.56, 0.50, 0.86)),
            Vector((side * 0.72, 0.64, 0.46)),
            Vector((side * 0.66, 0.76, 0.12)),
        ]
        rb = _make_ribbon(f"K_Sash_{idx}", ctrl, [0.095, 0.12, 0.11, 0.02], 0.024, mat_sash, phase_offset=idx * pi * 0.65, amp_x=0.16, amp_y=0.14)
        anim.ribbons.append(rb)
        _parent_to_rig_group([rb.obj], rig, "chest", visible)

    # 5) Twin orbiting gilded crescent moons + curved 3D comet trails (sweeping cleanly wide of torso & face)
    m1 = _build_crescent_moon("K_MoonA", 0.23, 0.090, mat_gold)
    m2 = _build_crescent_moon("K_MoonB", 0.18, 0.072, mat_star)
    c1 = _make_orbiting_comet("K_CometA", m1, mat_tail, center=Vector((0.0, 0.42, 1.15)), tilt_euler=(0.14, -0.34, 0.0), rx=1.46, ry=1.04, phi0=-pi * 0.56, speed_mult=1, arc_len=1.40, tail_r0=0.064)
    c2 = _make_orbiting_comet("K_CometB", m2, mat_tail, center=Vector((0.0, 0.48, 1.62)), tilt_euler=(-0.16, 0.38, 0.0), rx=1.40, ry=0.96, phi0=pi * 0.44, speed_mult=1, arc_len=1.35, tail_r0=0.054)
    anim.comets.extend([c1, c2])
    _parent_to_rig_group([m1, c1.tail_obj, m2, c2.tail_obj], rig, "root", visible)

    return visible, anim


# ---------------------------------------------------------------------------
# Hero 2: MAGE — Ultramarine (Archon of the Deep Firmament)
# ---------------------------------------------------------------------------

def _build_mage(rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], CelestialAnimator]:
    visible = _show_hero_meshes("mage", {"Mage_Hat", "2H_Staff", "Spellbook"}, sc)
    anim = CelestialAnimator()

    mat_nebula = make_celestial_material(
        "M_NebulaWing", "1D4BE0",
        metallic=0.35, roughness=0.18, coat=0.85, coat_tint="7AF0FF",
        thin_film_nm=480.0, thin_film_ior=1.52,
        emission_hex="1D6BFF", emission_strength=0.65,
        fresnel_rim_hex="66F4FF", fresnel_strength=2.3, fresnel_power=0.42,
        alpha=0.92,
    )
    mat_gold = make_celestial_material(
        "M_StarGold", "FFD64C",
        metallic=0.86, roughness=0.18, coat=0.45,
        emission_hex="FFB820", emission_strength=0.42,
        fresnel_rim_hex="FFF5B4", fresnel_strength=0.95,
    )
    mat_cyan = make_celestial_material(
        "M_StarCyan", "7BF2FF",
        roughness=0.12, emission_hex="4EE6FF", emission_strength=2.8,
        fresnel_rim_hex="FFFFFF", fresnel_strength=1.5,
    )
    mat_pearl = make_celestial_material(
        "M_SilverMoon", "E8F2FF",
        metallic=0.42, roughness=0.16, coat=0.80,
        thin_film_nm=360.0,
        emission_hex="99D8FF", emission_strength=0.85,
        fresnel_rim_hex="FFFFFF", fresnel_strength=1.5,
    )
    mat_tail = make_gradient_emissive_material(
        "M_CometTail", "6CF2FF", "3E48FF",
        base_emission=2.8, tip_emission=0.85, alpha_head=0.98, alpha_tail=0.16,
    )
    mat_stole = make_gradient_emissive_material(
        "M_StarStole", "1B4CE6", "5EEBFF",
        base_emission=0.75, tip_emission=1.85, alpha_head=0.98, alpha_tail=0.40,
    )
    anim.pulse_mats.append((mat_cyan, 2.8, 0.25))

    # 1) 4-Lobe Astral Moth / Nebula Crystal Wings framed in gold constellation ribs
    verts, faces, meta, uvs, midx = [], [], [], [], []
    for side in (-1.0, 1.0):
        # Upper broad sweeping nebula crescent lobe
        _append_sculpted_blade(
            verts, faces, meta, uvs, midx,
            side=side, root=Vector((side * 0.22, 0.34, 1.18)), tip=Vector((side * 1.62, 0.68, 2.28)),
            arch_vec=Vector((0.0, 0.14, 0.34)), chord_vec=Vector((0.18 * side, -0.10, 0.96)),
            max_width=0.50, thickness=0.056, segs=12, layer_idx=0, mat_idx=0, shape_mode="moth",
        )
        # Gold leading rib framing upper lobe
        _append_sculpted_blade(
            verts, faces, meta, uvs, midx,
            side=side, root=Vector((side * 0.20, 0.29, 1.26)), tip=Vector((side * 1.68, 0.62, 2.42)),
            arch_vec=Vector((0.0, 0.12, 0.38)), chord_vec=Vector((0, 0, 1)),
            max_width=0.052, thickness=0.044, segs=10, layer_idx=0, mat_idx=1, shape_mode="crystal",
        )
        # Lower swallowtail astral fin
        _append_sculpted_blade(
            verts, faces, meta, uvs, midx,
            side=side, root=Vector((side * 0.24, 0.38, 1.02)), tip=Vector((side * 1.26, 0.66, 0.44)),
            arch_vec=Vector((0.0, 0.12, -0.06)), chord_vec=Vector((0.15 * side, -0.08, 0.92)),
            max_width=0.34, thickness=0.046, segs=10, layer_idx=1, mat_idx=0, shape_mode="moth",
        )
        # Inner glowing cyan vein rib
        _append_sculpted_blade(
            verts, faces, meta, uvs, midx,
            side=side, root=Vector((side * 0.24, 0.33, 1.08)), tip=Vector((side * 1.28, 0.56, 1.56)),
            arch_vec=Vector((0.0, 0.10, 0.16)), chord_vec=Vector((0, 0, 1)),
            max_width=0.036, thickness=0.038, segs=8, layer_idx=0, mat_idx=2, shape_mode="crystal",
        )
    wings_obj = _new_mesh_obj(
        "M_NebulaWings", verts, faces, mat_nebula, smooth=True, uvs=uvs,
        mat_indices=midx, extra_mats=[mat_gold, mat_cyan],
    )
    anim.wings.append(
        DeformingWing(
            wings_obj, [Vector(v) for v in verts], meta,
            pivot_l=Vector((0.22, 0.34, 1.14)), pivot_r=Vector((-0.22, 0.34, 1.14)),
            flap_amp=0.16, flex_y=0.24, flex_z=0.16, tip_flutter=0.10, layer_lag=0.55,
        )
    )
    _parent_to_rig_group([wings_obj], rig, "chest", visible)

    # 2) 3-Axis Interlocking Armillary Sphere Halo behind hat spire (clears 1.05 hat brim!)
    arm_ctr = Vector((0.0, 0.62, 2.26))
    r_outer = _create_centered_halo_part(_build_torus_obj("M_ArmOuter", 1.00, 0.040, mat_gold, major_seg=56), arm_ctr, (0.0, 0.0, 0.0))
    r_zodiac = _create_centered_halo_part(_build_sun_ray_ring("M_ArmNodes", 0.98, 1.18, 1.04, 12, 0.044, 0.025, mat_cyan), arm_ctr, (0.0, 0.0, 0.0))
    r_mid = _create_centered_halo_part(_build_torus_obj("M_ArmMid", 0.80, 0.036, mat_cyan, major_seg=48), arm_ctr, (0.58, 0.35, 0.0))
    r_inner = _create_centered_halo_part(_build_torus_obj("M_ArmInner", 0.62, 0.030, mat_gold, major_seg=40), arm_ctr, (-0.42, 0.62, 0.25))
    r_core = _create_centered_halo_part(_build_star_octa("M_ArmStar", 0.14, 0.24, mat_cyan), arm_ctr + Vector((0.0, -0.05, 0.68)), (0, 0, 0))
    _parent_to_rig_group([r_outer, r_zodiac, r_mid, r_inner, r_core], rig, "head", visible)
    anim.halos.append(HaloSpinner(r_zodiac, Euler((0, 0, 0)), "y", steps=1, symmetry=6))
    anim.halos.append(HaloSpinner(r_mid, Euler((0.58, 0.35, 0.0)), "z", steps=1, symmetry=1))
    anim.halos.append(HaloSpinner(r_inner, Euler((-0.42, 0.62, 0.25)), "x", steps=-1, symmetry=1))
    anim.orb_groups.append((r_core, r_core.location.copy(), 0.08, 0.0))

    # 3) Constellation Hat Spire Crown + Staff Mini Solar-System Orrery + Spellbook Clasp
    hat_gem = _create_centered_halo_part(_build_crescent_moon("M_HatCrescent", 0.22, 0.052, mat_gold), Vector((0.0, -0.44, 2.24)), (0.28, -pi / 2, 0.0))
    hat_star = _create_centered_halo_part(_build_star_octa("M_HatSpire", 0.10, 0.22, mat_cyan), Vector((0.0, 0.34, 2.90)), (0, 0, 0))
    _parent_to_rig_group([hat_gem, hat_star], rig, "head", visible)

    orr_ctr = Vector((-0.55, -1.36, 0.80))
    orr_planet = _create_centered_halo_part(_build_icosphere("M_OrrPlanet", 0.125, mat_cyan), orr_ctr, (0, 0, 0))
    orr_ring = _create_centered_halo_part(_build_torus_obj("M_OrrRing", 0.22, 0.022, mat_gold, major_seg=32), orr_ctr, (1.1, 0.3, 0.0))
    orr_moon = _create_centered_halo_part(_build_icosphere("M_OrrMoon", 0.048, mat_pearl), orr_ctr + Vector((0.22, 0, 0)), (0, 0, 0))
    _parent_to_rig_group([orr_planet, orr_ring, orr_moon], rig, "handslot.r", visible)
    anim.halos.append(HaloSpinner(orr_ring, Euler((1.1, 0.3, 0.0)), "y", steps=1, symmetry=1))
    anim.mini_orbits.append((orr_moon, orr_ctr, 0.24, 0.6, 1.0))

    # 4) Billowing starry ultramarine stole-ribbons
    for idx, side in enumerate((-1.0, 1.0)):
        ctrl = [
            Vector((side * 0.32, 0.28, 1.15)),
            Vector((side * 0.62, 0.56, 0.86)),
            Vector((side * 0.78, 0.72, 0.44)),
            Vector((side * 0.74, 0.84, 0.08)),
        ]
        rb = _make_ribbon(f"M_Stole_{idx}", ctrl, [0.095, 0.13, 0.12, 0.025], 0.024, mat_stole, phase_offset=idx * pi * 0.8, amp_x=0.18, amp_y=0.14)
        anim.ribbons.append(rb)
        _parent_to_rig_group([rb.obj], rig, "chest", visible)

    # 5) 3 staggered luminous sapphire-silver moons orbiting cleanly behind/beside face & brim!
    moon_a = _build_crescent_moon("M_MoonA", 0.20, 0.080, mat_pearl)
    moon_b = _build_icosphere("M_MoonB", 0.145, mat_cyan)
    moon_c = _build_crescent_moon("M_MoonC", 0.17, 0.072, mat_gold)
    ca = _make_orbiting_comet("M_CometA", moon_a, mat_tail, center=Vector((0.0, 0.36, 1.38)), tilt_euler=(0.14, 0.36, 0.0), rx=1.48, ry=0.98, phi0=-pi * 0.56, speed_mult=1, arc_len=1.45, tail_r0=0.062)
    cb = _make_orbiting_comet("M_CometB", moon_b, mat_tail, center=Vector((0.0, 0.32, 0.98)), tilt_euler=(-0.18, -0.30, 0.0), rx=1.34, ry=0.92, phi0=pi * 0.22, speed_mult=1, arc_len=1.35, tail_r0=0.052)
    cc = _make_orbiting_comet("M_CometC", moon_c, mat_tail, center=Vector((0.0, 0.62, 2.22)), tilt_euler=(0.10, -0.44, 0.0), rx=1.44, ry=0.92, phi0=-pi * 0.08, speed_mult=1, arc_len=1.30, tail_r0=0.048)
    anim.comets.extend([ca, cb, cc])
    _parent_to_rig_group([moon_a, ca.tail_obj, moon_b, cb.tail_obj, moon_c, cc.tail_obj], rig, "root", visible)

    return visible, anim


# ---------------------------------------------------------------------------
# Hero 3: ROGUE — Aurora (Phantom of the Boreal Veil, hooded silhouette)
# ---------------------------------------------------------------------------

def _build_rogue(rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], CelestialAnimator]:
    visible = _show_hero_meshes("rogue", {"Rogue_Head_Hooded", "Knife", "Knife_Offhand"}, sc)
    anim = CelestialAnimator()

    mat_silver = make_celestial_material(
        "R_MoonSilver", "DCEEFF",
        metallic=0.80, roughness=0.18, coat=0.60,
        thin_film_nm=380.0, thin_film_ior=1.48,
        fresnel_rim_hex="78FFE8", fresnel_strength=1.4,
    )
    mat_mint = make_celestial_material(
        "R_AuroraMint", "2CF4C4",
        roughness=0.16, coat=0.70, thin_film_nm=520.0,
        emission_hex="1CE8BA", emission_strength=1.85,
        fresnel_rim_hex="B8FFEE", fresnel_strength=1.8,
    )
    mat_violet = make_celestial_material(
        "R_PrismViolet", "8C5BFF",
        roughness=0.16, coat=0.70, thin_film_nm=440.0,
        emission_hex="7D4CFF", emission_strength=1.65,
        fresnel_rim_hex="E6B8FF", fresnel_strength=1.7,
    )
    mat_veil_mint = make_gradient_emissive_material(
        "R_VeilMint", "2CF8C8", "8E58FF",
        base_emission=2.2, tip_emission=1.2, alpha_head=0.98, alpha_tail=0.28,
    )
    mat_veil_violet = make_gradient_emissive_material(
        "R_VeilViolet", "9E6BFF", "2CF2E4",
        base_emission=2.1, tip_emission=1.1, alpha_head=0.98, alpha_tail=0.28,
    )
    anim.pulse_mats.extend([(mat_mint, 1.85, 0.25), (mat_violet, 1.65, 0.25)])

    # 1) Swept Angular Crystal-Pinion Wings (razor-sharp upward-swept silhouette, thicker for 64 px read!)
    verts, faces, meta, uvs, midx = [], [], [], [], []
    for side in (-1.0, 1.0):
        # Sharp silver pinion frame blades
        pinions = [
            (Vector((side * 0.20, 0.30, 1.18)), Vector((side * 1.48, 0.62, 2.74)), Vector((0.0, 0.08, 0.14)), 0.18, 0.052, 0),
            (Vector((side * 0.22, 0.32, 1.12)), Vector((side * 1.60, 0.64, 2.18)), Vector((0.0, 0.08, 0.06)), 0.16, 0.048, 1),
            (Vector((side * 0.24, 0.34, 1.04)), Vector((side * 1.42, 0.62, 1.54)), Vector((0.0, 0.06, 0.02)), 0.15, 0.044, 2),
            (Vector((side * 0.22, 0.36, 0.96)), Vector((side * 1.08, 0.56, 1.04)), Vector((0.0, 0.04, -0.02)), 0.13, 0.038, 1),
        ]
        for root, tip, arch, w, th, mi in pinions:
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root, tip=tip, arch_vec=arch,
                chord_vec=Vector((0.18 * side, -0.10, 0.96)),
                max_width=w, thickness=th, segs=10, layer_idx=mi, mat_idx=mi, shape_mode="crystal",
            )
    wings_obj = _new_mesh_obj(
        "R_PinionWings", verts, faces, mat_silver, smooth=False, uvs=uvs,
        mat_indices=midx, extra_mats=[mat_mint, mat_violet],
    )
    anim.wings.append(
        DeformingWing(
            wings_obj, [Vector(v) for v in verts], meta,
            pivot_l=Vector((0.20, 0.32, 1.12)), pivot_r=Vector((-0.20, 0.32, 1.12)),
            flap_amp=0.14, flex_y=0.22, flex_z=0.12, tip_flutter=0.11, layer_lag=0.38,
        )
    )
    _parent_to_rig_group([wings_obj], rig, "chest", visible)

    # 2) Flowing Aurora Veil Curtains streaming off both wings (actual 3D rippling sheets!)
    for side_idx, side in enumerate((-1.0, 1.0)):
        for k in range(3):
            z0 = 2.02 - k * 0.42
            x0 = side * (0.86 + k * 0.14)
            ctrl = [
                Vector((x0, 0.44, z0)),
                Vector((x0 + side * 0.24, 0.62, z0 - 0.34)),
                Vector((x0 + side * 0.34, 0.78, z0 - 0.72)),
                Vector((x0 + side * 0.18, 0.92, z0 - 1.08)),
            ]
            vmat = mat_veil_mint if (k + side_idx) % 2 == 0 else mat_veil_violet
            rb = _make_ribbon(
                f"R_AuroraVeil_{side_idx}_{k}", ctrl, [0.11, 0.17, 0.15, 0.03], 0.018, vmat,
                segs=16, phase_offset=(side_idx * 1.4 + k * 1.1),
                amp_x=0.20, amp_y=0.18, amp_z=0.10, wave_freq=5.2,
            )
            anim.ribbons.append(rb)
            _parent_to_rig_group([rb.obj], rig, "chest", visible)

    # 3) Split-Crescent Eclipse Halo + Counter-Spinning Diamond Ring + Breathing Shards
    halo_ctr = Vector((0.0, 0.46, 2.04))
    h_arc = _create_centered_halo_part(_build_crescent_moon("R_EclipseArc", 0.78, 0.082, mat_silver, arc=pi * 1.56), halo_ctr, (0.0, 0.18, 0.0))
    h_ring = _create_centered_halo_part(_build_sun_ray_ring("R_EclipseRing", 0.56, 0.76, 0.64, 6, 0.048, 0.025, mat_mint), halo_ctr, (0.0, 0.0, 0.0))
    h_inner = _create_centered_halo_part(_build_torus_obj("R_EclipseInner", 0.52, 0.030, mat_violet, major_seg=36), halo_ctr, (0.0, 0.0, 0.0))
    _parent_to_rig_group([h_arc, h_ring, h_inner], rig, "head", visible)
    anim.halos.append(HaloSpinner(h_ring, Euler((0, 0, 0)), "y", steps=1, symmetry=3))
    anim.halos.append(HaloSpinner(h_arc, Euler((0.0, 0.18, 0.0)), "y", steps=0, symmetry=1, bob_amp=0.04, base_loc=halo_ctr))

    # 4) Hood Boreal Crescent Brow-Diadem + Twin Crystal Ear-Fins + Prism Daggers
    brow = _create_centered_halo_part(_build_crescent_moon("R_BrowCrescent", 0.18, 0.042, mat_silver, arc=pi * 1.38), Vector((0.0, -0.46, 2.12)), (0.20, -pi / 2, 0.0))
    brow_gem = _create_centered_halo_part(_build_star_octa("R_BrowGem", 0.068, 0.11, mat_mint), Vector((0.0, -0.49, 2.10)), (0, 0, 0))
    head_props = [brow, brow_gem]
    for s in (-1.0, 1.0):
        fin = _create_centered_halo_part(_build_star_octa(f"R_EarFin_{s:+.0f}", 0.075, 0.28, mat_violet if s > 0 else mat_mint), Vector((s * 0.52, -0.06, 2.10)), (0.35, s * 0.58, 0.0))
        head_props.append(fin)
    _parent_to_rig_group(head_props, rig, "head", visible)

    d_r = _create_centered_halo_part(_build_star_octa("R_DaggerR", 0.055, 0.34, mat_mint), Vector((-0.54, -0.62, 0.65)), (pi / 2, 0.0, 0.0))
    d_l = _create_centered_halo_part(_build_star_octa("R_DaggerL", 0.055, 0.34, mat_violet), Vector((0.54, -0.54, 0.65)), (pi / 2, 0.0, 0.0))
    _parent_to_rig_group([d_r], rig, "handslot.r", visible)
    _parent_to_rig_group([d_l], rig, "handslot.l", visible)

    # 5) Twin opposing helical comet trails orbiting behind/around the outer aurora wings (clear of face!)
    cm_a_body = _build_star_octa("R_CometBodyA", 0.15, 0.19, mat_mint)
    cm_b_body = _build_star_octa("R_CometBodyB", 0.14, 0.18, mat_violet)
    ca = _make_orbiting_comet("R_CometA", cm_a_body, mat_veil_mint, center=Vector((0.0, 0.68, 1.18)), tilt_euler=(0.08, -0.32, 0.0), rx=1.42, ry=0.40, phi0=-pi * 0.50, speed_mult=1, arc_len=1.55, tail_r0=0.068, body_rot_speed=1.0)
    cb = _make_orbiting_comet("R_CometB", cm_b_body, mat_veil_violet, center=Vector((0.0, 0.72, 1.72)), tilt_euler=(-0.08, 0.34, 0.0), rx=1.38, ry=0.40, phi0=pi * 0.42, speed_mult=-1, arc_len=1.55, tail_r0=0.064, body_rot_speed=-1.0)
    anim.comets.extend([ca, cb])
    _parent_to_rig_group([cm_a_body, ca.tail_obj, cm_b_body, cb.tail_obj], rig, "root", visible)

    return visible, anim


# ---------------------------------------------------------------------------
# Hero 4: BARBARIAN — Rose Sun (Titan of the Solar Dawn)
# ---------------------------------------------------------------------------

def _build_barbarian(rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], CelestialAnimator]:
    visible = _show_hero_meshes("barbarian", {"Barbarian_Hat", "2H_Axe"}, sc, hide={"Barbarian_Round_Shield"})
    anim = CelestialAnimator()

    mat_rosegold = make_celestial_material(
        "B_RoseGold", "E88870",
        metallic=0.86, roughness=0.19, coat=0.52,
        thin_film_nm=260.0, thin_film_ior=1.52,
        emission_hex="E05B52", emission_strength=0.38,
        fresnel_rim_hex="FFE8C6", fresnel_strength=1.15,
    )
    mat_rose_flame = make_celestial_material(
        "B_RoseFlame", "E62862",
        roughness=0.20, coat=0.68, thin_film_nm=380.0,
        emission_hex="FF4668", emission_strength=1.55,
        fresnel_rim_hex="FFD678", fresnel_strength=2.3, fresnel_power=0.40,
    )
    mat_sun_core = make_celestial_material(
        "B_SunCore", "FFD872",
        roughness=0.14, emission_hex="FFAE3E", emission_strength=3.0,
        fresnel_rim_hex="FFF8D2", fresnel_strength=1.4,
    )
    mat_tail = make_gradient_emissive_material(
        "B_SolarTail", "FFDC76", "F03E72",
        base_emission=2.7, tip_emission=0.85, alpha_head=0.98, alpha_tail=0.16,
    )
    mat_sash = make_gradient_emissive_material(
        "B_DawnSash", "D8245C", "FFBC64",
        base_emission=0.72, tip_emission=1.45, alpha_head=0.98, alpha_tail=0.42,
    )
    anim.pulse_mats.extend([(mat_sun_core, 3.0, 0.25), (mat_rose_flame, 1.45, 0.20)])

    # 1) Monumental Armored Solar-Ray Flame Wings (wide titan silhouette x ≈ ±1.66)
    verts, faces, meta, uvs, midx = [], [], [], [], []
    for side in (-1.0, 1.0):
        # Armored rose-gold upper spur frame
        _append_sculpted_blade(
            verts, faces, meta, uvs, midx,
            side=side, root=Vector((side * 0.26, 0.30, 1.18)), tip=Vector((side * 1.50, 0.56, 2.38)),
            arch_vec=Vector((0.0, 0.14, 0.28)), chord_vec=Vector((0.15 * side, -0.14, 0.96)),
            max_width=0.15, thickness=0.072, segs=10, layer_idx=0, mat_idx=0, shape_mode="crystal",
        )
        # Bold curved solar flame plumes radiating outward
        plumes = [
            (Vector((side * 0.28, 0.34, 1.16)), Vector((side * 1.66, 0.62, 2.16)), Vector((0.0, 0.12, 0.18)), 0.24, 0.062, 1),
            (Vector((side * 0.30, 0.36, 1.08)), Vector((side * 1.62, 0.58, 1.68)), Vector((0.0, 0.10, 0.08)), 0.23, 0.058, 2),
            (Vector((side * 0.28, 0.36, 1.00)), Vector((side * 1.42, 0.54, 1.22)), Vector((0.0, 0.08, 0.02)), 0.20, 0.052, 1),
            (Vector((side * 0.24, 0.38, 0.94)), Vector((side * 1.08, 0.52, 0.78)), Vector((0.0, 0.06, -0.04)), 0.18, 0.046, 2),
        ]
        for root, tip, arch, w, th, mi in plumes:
            _append_sculpted_blade(
                verts, faces, meta, uvs, midx,
                side=side, root=root, tip=tip, arch_vec=arch,
                chord_vec=Vector((0.12 * side, -0.16, 0.96)),
                max_width=w, thickness=th, segs=10, layer_idx=1, mat_idx=mi, shape_mode="flame",
            )
    wings_obj = _new_mesh_obj(
        "B_SolarWings", verts, faces, mat_rosegold, smooth=True, uvs=uvs,
        mat_indices=midx, extra_mats=[mat_rose_flame, mat_sun_core],
    )
    anim.wings.append(
        DeformingWing(
            wings_obj, [Vector(v) for v in verts], meta,
            pivot_l=Vector((0.26, 0.32, 1.12)), pivot_r=Vector((-0.26, 0.32, 1.12)),
            flap_amp=0.14, flex_y=0.22, flex_z=0.15, tip_flutter=0.09, layer_lag=0.42,
        )
    )
    _parent_to_rig_group([wings_obj], rig, "chest", visible)

    # 2) Blazing 12-Ray Rose-Gold Solar Corona Halo
    halo_ctr = Vector((0.0, 0.54, 2.02))
    c_ring = _create_centered_halo_part(_build_torus_obj("B_CoronaRing", 0.68, 0.048, mat_rosegold, major_seg=48), halo_ctr, (0.0, 0.0, 0.0))
    c_rays = _create_centered_halo_part(_build_sun_ray_ring("B_CoronaRays", 0.68, 1.10, 0.86, 12, 0.068, 0.032, mat_sun_core), halo_ctr, (0.0, 0.0, 0.0))
    c_inner = _create_centered_halo_part(_build_torus_obj("B_CoronaInner", 0.52, 0.032, mat_rose_flame, major_seg=40), halo_ctr, (0.0, 0.0, 0.0))
    _parent_to_rig_group([c_ring, c_rays, c_inner], rig, "head", visible)
    anim.halos.append(HaloSpinner(c_rays, Euler((0, 0, 0)), "y", steps=1, symmetry=6))

    # 3) Grand Fluted Rose-Gold Solar Horns cradling a blazing floating Solar Core Orb
    horn_verts, horn_faces, horn_meta, horn_uvs, horn_midx = [], [], [], [], []
    for side in (-1.0, 1.0):
        _append_sculpted_blade(
            horn_verts, horn_faces, horn_meta, horn_uvs, horn_midx,
            side=side, root=Vector((side * 0.42, -0.02, 2.04)), tip=Vector((side * 0.84, 0.02, 2.74)),
            arch_vec=Vector((side * 0.24, -0.06, -0.08)), chord_vec=Vector((0, 1, 0)),
            max_width=0.115, thickness=0.095, segs=10, layer_idx=0, mat_idx=0, shape_mode="crystal",
        )
    horns_obj = _new_mesh_obj("B_SolarHorns", horn_verts, horn_faces, mat_rosegold, smooth=True)
    crown_band = _create_centered_halo_part(_build_torus_obj("B_BrowCrown", 0.49, 0.042, mat_rosegold, major_seg=32), Vector((0.0, -0.03, 1.98)), (pi / 2, 0.0, 0.0))
    solar_orb = _create_centered_halo_part(_build_icosphere("B_SolarOrb", 0.145, mat_sun_core), Vector((0.0, -0.02, 2.86)), (0, 0, 0))
    solar_orb_ring = _create_centered_halo_part(_build_torus_obj("B_SolarOrbRing", 0.24, 0.022, mat_rosegold, major_seg=32), Vector((0.0, -0.02, 2.86)), (1.2, 0.3, 0.0))
    _parent_to_rig_group([horns_obj, crown_band, solar_orb, solar_orb_ring], rig, "head", visible)
    anim.orb_groups.append((solar_orb, solar_orb.location.copy(), 0.075, 0.0))
    anim.orb_groups.append((solar_orb_ring, solar_orb_ring.location.copy(), 0.075, 0.0))
    anim.halos.append(HaloSpinner(solar_orb_ring, Euler((1.2, 0.3, 0.0)), "y", steps=1, symmetry=1))

    # 2H_Axe twin-crescent solar halo around axe head
    axe_halo = _create_centered_halo_part(_build_torus_obj("B_AxeHalo", 0.34, 0.032, mat_sun_core, major_seg=32), Vector((-0.58, -1.16, 0.66)), (0.0, pi / 2, 0.0))
    _parent_to_rig_group([axe_halo], rig, "handslot.r", visible)
    anim.halos.append(HaloSpinner(axe_halo, Euler((0.0, pi / 2, 0.0)), "x", steps=1, symmetry=1))

    # 4) Mantle dawn sashes rippling in 3D behind cape
    for idx, side in enumerate((-1.0, 1.0)):
        ctrl = [
            Vector((side * 0.36, 0.28, 1.18)),
            Vector((side * 0.64, 0.54, 0.84)),
            Vector((side * 0.80, 0.68, 0.44)),
            Vector((side * 0.76, 0.80, 0.08)),
        ]
        rb = _make_ribbon(f"B_DawnSash_{idx}", ctrl, [0.105, 0.135, 0.12, 0.025], 0.024, mat_sash, phase_offset=idx * pi * 0.7, amp_x=0.16, amp_y=0.14)
        anim.ribbons.append(rb)
        _parent_to_rig_group([rb.obj], rig, "chest", visible)

    # 5) Ringed Rose-Gold Dwarf-Moon + opposing Solar Comet with glowing curved 3D trails
    dwarf_moon = _build_icosphere("B_DwarfMoon", 0.17, mat_rose_flame)
    dwarf_ring = _build_torus_obj("B_DwarfRing", 0.30, 0.026, mat_rosegold, major_seg=32)
    sun_comet = _build_star_octa("B_SunComet", 0.16, 0.20, mat_sun_core)
    ca = _make_orbiting_comet("B_CometA", dwarf_moon, mat_tail, center=Vector((0.0, 0.36, 1.24)), tilt_euler=(0.14, 0.34, 0.0), rx=1.46, ry=0.98, phi0=-pi * 0.56, speed_mult=1, arc_len=1.45, tail_r0=0.068, extra_ring=dwarf_ring)
    cb = _make_orbiting_comet("B_CometB", sun_comet, mat_tail, center=Vector((0.0, 0.44, 1.62)), tilt_euler=(-0.18, -0.36, 0.0), rx=1.38, ry=0.94, phi0=pi * 0.40, speed_mult=-1, arc_len=1.40, tail_r0=0.060, body_rot_speed=1.0)
    anim.comets.extend([ca, cb])
    _parent_to_rig_group([dwarf_moon, dwarf_ring, ca.tail_obj, sun_comet, cb.tail_obj], rig, "root", visible)

    return visible, anim


def build_celestial_hero(hero: str, rig: bpy.types.Object, sc: bpy.types.Scene) -> tuple[list[bpy.types.Object], CelestialAnimator]:
    builders = {
        "knight": _build_knight,
        "mage": _build_mage,
        "rogue": _build_rogue,
        "barbarian": _build_barbarian,
    }
    return builders[hero](rig, sc)
