"""Signed-distance sculpting toolkit for the Witlands scale-chain miniatures.

Pure numpy. Shapes are callables returning a signed distance for an (N, 3) float32
array of points, each with a conservative bounding box so a Sculpt only evaluates a
shape on the block of voxels it can touch. Meshing uses the OpenVDB module bundled
with Blender 5.2 (dense array -> level set -> quads).

Conventions: +X forward, +Y left, +Z up, ground at z = 0, distances in model units.
"""
import numpy as np

F = np.float32
BIG = 1.0e3


# --------------------------------------------------------------------------- frames
def rot(rx=0.0, ry=0.0, rz=0.0):
    """Rotation matrix from XYZ euler angles in degrees (columns = local axes)."""
    ax, ay, az = np.radians([rx, ry, rz])
    cx, sx, cy, sy, cz, sz = np.cos(ax), np.sin(ax), np.cos(ay), np.sin(ay), np.cos(az), np.sin(az)
    mx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    my = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    mz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return mz @ my @ mx


class Frame:
    """Rigid placement: world = local @ R.T + t."""

    def __init__(self, R=None, t=(0.0, 0.0, 0.0)):
        self.R = np.eye(3) if R is None else np.asarray(R, float)
        self.t = np.asarray(t, float)

    def local(self, P):
        P = np.asarray(P)
        return (P - self.t.astype(P.dtype)) @ self.R.astype(P.dtype)

    def world(self, Q):
        return np.asarray(Q, float) @ self.R.T + self.t

    def dir(self, v):
        return np.asarray(v, float) @ self.R.T

    def __matmul__(self, other):
        return Frame(self.R @ other.R, self.R @ other.t + self.t)


# --------------------------------------------------------------------------- shapes
class Shape:
    def __init__(self, fn, lo, hi, frame=None, tag=None):
        self.fn, self.frame, self.tag = fn, frame, tag
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        if frame is not None and np.all(np.isfinite(lo)) and np.all(np.isfinite(hi)):
            c = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
            w = frame.world(c)
            lo, hi = w.min(0), w.max(0)
        self.lo, self.hi = lo, hi

    def __call__(self, P):
        if self.frame is not None:
            P = self.frame.local(P)
        return self.fn(P)

    def tagged(self, tag):
        self.tag = tag
        return self


def _len(v):
    return np.sqrt(np.einsum("ij,ij->i", v, v))


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sphere(c, r, frame=None, tag=None):
    c = np.asarray(c, F)
    return Shape(lambda P: _len(P - c) - F(r), c - r, c + r, frame, tag)


def ellipsoid(c, radii, R=None, frame=None, tag=None):
    """Ellipsoid (bound-corrected approximation, good near the surface)."""
    c, r = np.asarray(c, F), np.asarray(radii, F)
    Rm = None if R is None else np.asarray(R, F)

    def fn(P):
        Q = P - c
        if Rm is not None:
            Q = Q @ Rm
        k0 = _len(Q / r)
        k1 = _len(Q / (r * r))
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)

    ext = r if Rm is None else np.sqrt(((Rm * r) ** 2).sum(1))
    return Shape(fn, c - ext, c + ext, frame, tag)


def cone(a, b, ra, rb, frame=None, tag=None):
    """Capsule with linearly varying radius between two points."""
    a, b = np.asarray(a, F), np.asarray(b, F)
    ba = b - a
    l2 = float(ba @ ba)

    def fn(P):
        pa = P - a
        t = np.clip((pa @ ba) / l2, 0.0, 1.0)
        return _len(pa - t[:, None] * ba) - (ra + (rb - ra) * t)

    m = max(ra, rb)
    return Shape(fn, np.minimum(a, b) - m, np.maximum(a, b) + m, frame, tag)


def tube(points, radii, frame=None, tag=None):
    """Smooth tube through a polyline; radii per point."""
    pts = np.asarray(points, F)
    rad = np.broadcast_to(np.asarray(radii, F), (len(pts),)).copy()

    def fn(P):
        d = np.full(len(P), BIG, F)
        for i in range(len(pts) - 1):
            a, ba = pts[i], pts[i + 1] - pts[i]
            l2 = float(ba @ ba)
            if l2 < 1e-12:
                continue
            pa = P - a
            t = np.clip((pa @ ba) / l2, 0.0, 1.0)
            d = np.minimum(d, _len(pa - t[:, None] * ba) - (rad[i] + (rad[i + 1] - rad[i]) * t))
        return d

    m = float(rad.max())
    return Shape(fn, pts.min(0) - m, pts.max(0) + m, frame, tag)


def box(c, half, r=0.0, R=None, frame=None, tag=None):
    c, h = np.asarray(c, F), np.asarray(half, F)
    Rm = None if R is None else np.asarray(R, F)

    def fn(P):
        Q = P - c
        if Rm is not None:
            Q = Q @ Rm
        q = np.abs(Q) - (h - r)
        return _len(np.maximum(q, 0.0)) + np.minimum(q.max(1), 0.0) - r

    ext = h if Rm is None else np.abs(Rm) @ h
    return Shape(fn, c - ext, c + ext, frame, tag)


def torus(c, R_major, r_minor, frame=None, tag=None):
    """Torus around the local Z axis."""
    c = np.asarray(c, F)

    def fn(P):
        Q = P - c
        q = np.hypot(np.hypot(Q[:, 0], Q[:, 1]) - R_major, Q[:, 2])
        return q - r_minor

    e = np.array([R_major + r_minor, R_major + r_minor, r_minor])
    return Shape(fn, c - e, c + e, frame, tag)


def _sd_polygon(p, poly):
    """Signed distance from 2D points p (N, 2) to a closed polygon (negative inside)."""
    v = np.asarray(poly, F)
    d = np.full(len(p), BIG, F)
    s = np.ones(len(p), F)
    n = len(v)
    for i in range(n):
        j = (i - 1) % n
        e = v[j] - v[i]
        w = p - v[i]
        t = np.clip((w @ e) / float(e @ e), 0.0, 1.0)
        b = w - t[:, None] * e
        d = np.minimum(d, np.einsum("ij,ij->i", b, b))
        c1 = p[:, 1] >= v[i, 1]
        c2 = p[:, 1] < v[j, 1]
        c3 = e[0] * w[:, 1] > e[1] * w[:, 0]
        flip = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        s = np.where(flip, -s, s)
    return s * np.sqrt(d)


def lathe(profile, r=0.0, c=(0, 0, 0), frame=None, tag=None):
    """Solid of revolution around local Z. profile = closed polygon of (radius, z)."""
    prof = np.asarray(profile, F)
    c = np.asarray(c, F)

    def fn(P):
        Q = P - c
        q = np.stack([np.hypot(Q[:, 0], Q[:, 1]), Q[:, 2]], 1)
        return _sd_polygon(q, prof) - r

    rm = float(prof[:, 0].max()) + r
    lo = np.array([-rm, -rm, float(prof[:, 1].min()) - r])
    hi = np.array([rm, rm, float(prof[:, 1].max()) + r])
    return Shape(fn, c + lo, c + hi, frame, tag)


def extrude(poly, half, r=0.0, c=(0, 0, 0), frame=None, tag=None):
    """Polygon in local XY extruded +-half along local Z, with edge rounding r."""
    pl = np.asarray(poly, F)
    c = np.asarray(c, F)

    def fn(P):
        Q = P - c
        d2 = _sd_polygon(Q[:, :2], pl) + r
        dz = np.abs(Q[:, 2]) - (half - r)
        return np.minimum(np.maximum(d2, dz), 0.0) + np.hypot(np.maximum(d2, 0.0), np.maximum(dz, 0.0)) - r

    lo = np.array([float(pl[:, 0].min()), float(pl[:, 1].min()), -half])
    hi = np.array([float(pl[:, 0].max()), float(pl[:, 1].max()), half])
    return Shape(fn, c + lo, c + hi, frame, tag)


def slab(c, hw, hh, half, rad=0.0, r=0.0, frame=None, tag=None):
    """Rounded rectangle (half sizes hw x hh, corner radius rad) in local XY, extruded
    +-half along local Z, with its rims rounded by r."""
    c = np.asarray(c, F)

    def fn(P):
        Q = P - c
        qx = np.abs(Q[:, 0]) - (hw - rad)
        qy = np.abs(Q[:, 1]) - (hh - rad)
        d2 = np.hypot(np.maximum(qx, 0.0), np.maximum(qy, 0.0)) + np.minimum(np.maximum(qx, qy), 0.0) - rad + r
        dz = np.abs(Q[:, 2]) - (half - r)
        return np.minimum(np.maximum(d2, dz), 0.0) + np.hypot(np.maximum(d2, 0.0), np.maximum(dz, 0.0)) - r

    e = np.array([hw, hh, half])
    return Shape(fn, c - e, c + e, frame, tag)


FRONT = Frame(rot(rx=90.0))  # local XY = world XZ, local Z = world -Y (towards the sprite camera)


def plate(xc, zc, hw, hh, y0, y1, rad=0.0, r=0.0, tag=None):
    """Upright rounded-rectangle panel facing the camera: centred at (xc, zc) in world
    XZ, spanning world y0..y1."""
    return slab((xc, zc, -0.5 * (y0 + y1)), hw, hh, 0.5 * (y1 - y0), rad, r, frame=FRONT, tag=tag)


def plane(point, normal, frame=None):
    """Half-space; inside is the side opposite to the normal."""
    p0 = np.asarray(point, F)
    n = np.asarray(normal, float)
    n = (n / np.linalg.norm(n)).astype(F)
    inf = np.array([np.inf] * 3)
    return Shape(lambda P: (P - p0) @ n, -inf, inf, frame)


def union(*shapes, k=0.0, tag=None):
    def fn(P):
        d = shapes[0](P)
        for s in shapes[1:]:
            d = smin(d, s(P), k)
        return d

    lo = np.min([s.lo for s in shapes], 0) - k
    hi = np.max([s.hi for s in shapes], 0) + k
    return Shape(fn, lo, hi, None, tag)


def inter(a, b, k=0.0, tag=None):
    lo, hi = np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi)
    return Shape(lambda P: smax(a(P), b(P), k), lo, hi, None, tag)


def minus(a, b, k=0.0, tag=None):
    return Shape(lambda P: smax(a(P), -b(P), k), a.lo, a.hi, None, tag)


def grow(a, amount, tag=None):
    return Shape(lambda P: a(P) - amount, a.lo - amount, a.hi + amount, None, tag)


def spline(points, n=24):
    """Uniform Catmull-Rom through control points -> n samples."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    segs = len(p) - 3
    out = []
    for u in np.linspace(0.0, segs, n):
        i = min(int(u), segs - 1)
        t = u - i
        p0, p1, p2, p3 = p[i], p[i + 1], p[i + 2], p[i + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                          + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.array(out)


# --------------------------------------------------------------------------- sculpt
class Sculpt:
    """Dense distance field built by adding / cutting shapes, then meshed."""

    KPAD = 0.09

    def __init__(self, lo, hi, voxel):
        self.lo = np.asarray(lo, float)
        self.voxel = float(voxel)
        self.n = np.ceil((np.asarray(hi, float) - self.lo) / voxel).astype(int) + 1
        self.D = np.full(self.n, BIG, F)
        self.parts = []  # (shape, mode) in order, for labelling vertices afterwards

    def _block(self, lo, hi):
        i0 = np.clip(np.floor((lo - self.lo) / self.voxel).astype(int), 0, self.n)
        i1 = np.clip(np.ceil((hi - self.lo) / self.voxel).astype(int) + 1, 0, self.n)
        if np.any(i1 <= i0):
            return None
        ax = [(self.lo[a] + self.voxel * np.arange(i0[a], i1[a])).astype(F) for a in range(3)]
        X, Y, Z = np.meshgrid(*ax, indexing="ij")
        P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
        sl = tuple(slice(i0[a], i1[a]) for a in range(3))
        return sl, P, X.shape

    def _eval(self, shape, pad):
        lo = np.where(np.isfinite(shape.lo), shape.lo - pad, self.lo)
        hi = np.where(np.isfinite(shape.hi), shape.hi + pad, self.lo + self.voxel * self.n)
        blk = self._block(lo, hi)
        if blk is None:
            return None
        sl, P, shp = blk
        out = np.empty(len(P), F)
        step = 2_000_000
        for s in range(0, len(P), step):
            out[s:s + step] = shape(P[s:s + step])
        return sl, out.reshape(shp)

    def add(self, shape, k=0.0):
        r = self._eval(shape, k + self.KPAD + 3 * self.voxel)
        if r is not None:
            sl, d = r
            self.D[sl] = smin(self.D[sl], d, k)
        self.parts.append((shape, "add"))
        return self

    def cut(self, shape, k=0.0):
        r = self._eval(shape, k + 3 * self.voxel)
        if r is not None:
            sl, d = r
            self.D[sl] = smax(self.D[sl], -d, k)
        self.parts.append((shape, "cut"))
        return self

    def keep(self, shape, k=0.0):
        """Intersect the whole field with a shape."""
        full = Shape(shape.fn, [-np.inf] * 3, [np.inf] * 3, shape.frame)
        sl, d = self._eval(full, 0.0)
        self.D[sl] = smax(self.D[sl], d, k)
        return self

    def mesh(self):
        import openvdb as vdb
        band = 3.0 * self.voxel
        g = vdb.FloatGrid(band)
        g.copyFromArray(np.clip(self.D, -band, band))
        g.transform = vdb.createLinearTransform(voxelSize=self.voxel)
        g.gridClass = vdb.GridClass.LEVEL_SET
        pts, tris, quads = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
        co = np.asarray(pts, float) + self.lo
        quads = np.asarray(quads, np.int64)[:, ::-1].copy()  # VDB winds inward
        return co, quads

    def sample(self, P):
        """Trilinear sample of the field at points P (N, 3)."""
        g = np.clip((np.asarray(P, float) - self.lo) / self.voxel, 0.0, self.n - 1.001)
        i = np.floor(g).astype(int)
        f = g - i
        out = np.zeros(len(g))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = ((f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1])
                         * (f[:, 2] if dz else 1 - f[:, 2]))
                    out += w * self.D[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
        return out

    def hit(self, origin, direction, tmax):
        """First surface point along a ray started outside the sculpt (None if it misses)."""
        o, d = np.asarray(origin, float), np.asarray(direction, float)
        d = d / np.linalg.norm(d)
        ts = np.arange(0.0, tmax, self.voxel * 0.5)
        v = self.sample(o[None, :] + ts[:, None] * d[None, :])
        k = np.nonzero(v < 0)[0]
        if len(k) == 0 or k[0] == 0:
            return None
        a, b = v[k[0] - 1], v[k[0]]
        return o + (ts[k[0] - 1] + (ts[k[0]] - ts[k[0] - 1]) * a / (a - b)) * d

    def dist(self, co, tag=None, mode="add"):
        """Distance from points to the union of the shapes carrying a tag."""
        P = np.asarray(co, F)
        d = np.full(len(P), BIG, F)
        for s, m in self.parts:
            if m == mode and (tag is None or s.tag == tag or (isinstance(tag, (tuple, list)) and s.tag in tag)):
                d = np.minimum(d, s(P))
        return d.astype(float)


# --------------------------------------------------------------------------- mesh ops
def quad_edges(quads, nverts):
    q = np.asarray(quads)
    a = np.concatenate([q[:, 0], q[:, 1], q[:, 2], q[:, 3]])
    b = np.concatenate([q[:, 1], q[:, 2], q[:, 3], q[:, 0]])
    lo, hi = np.minimum(a, b), np.maximum(a, b)
    key = np.unique(lo * nverts + hi)
    return np.stack([key // nverts, key % nverts], 1)


def _neigh_mean(val, e, n):
    cnt = np.bincount(e[:, 0], minlength=n) + np.bincount(e[:, 1], minlength=n)
    cnt = np.maximum(cnt, 1)
    if val.ndim == 1:
        acc = np.bincount(e[:, 0], weights=val[e[:, 1]], minlength=n) + np.bincount(e[:, 1], weights=val[e[:, 0]], minlength=n)
        return acc / cnt
    acc = np.empty_like(val)
    for a in range(val.shape[1]):
        acc[:, a] = (np.bincount(e[:, 0], weights=val[e[:, 1], a], minlength=n)
                     + np.bincount(e[:, 1], weights=val[e[:, 0], a], minlength=n))
    return acc / cnt[:, None]


def smooth(co, e, iters=2, lam=0.3, mu=0.0, weight=None):
    """Laplacian smoothing; pass a negative mu for a Taubin inflate step (it can ring
    around sharp carved edges, so the default is plain and gentle).
    weight (0..1 per vertex) limits where it acts."""
    n = len(co)
    co = co.copy()
    for _ in range(iters):
        for f in (lam, mu):
            if f == 0.0:
                continue
            d = _neigh_mean(co, e, n) - co
            if weight is not None:
                d = d * weight[:, None]
            co += f * d
    return co


def blur(val, e, iters=1):
    n = len(val)
    for _ in range(iters):
        val = 0.5 * val + 0.5 * _neigh_mean(val, e, n)
    return val


def normals(co, quads):
    q = np.asarray(quads)
    fn = np.cross(co[q[:, 2]] - co[q[:, 0]], co[q[:, 3]] - co[q[:, 1]])
    n = np.zeros_like(co)
    for i in range(4):
        for a in range(3):
            n[:, a] += np.bincount(q[:, i], weights=fn[:, a], minlength=len(co))
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def curvature(co, e, no):
    """Signed mean-curvature proxy: > 0 on ridges, < 0 in creases (unitless)."""
    n = len(co)
    lap = _neigh_mean(co, e, n) - co
    el = np.linalg.norm(co[e[:, 0]] - co[e[:, 1]], axis=1).mean()
    return -np.einsum("ij,ij->i", lap, no) / el


def whittle(co, no, spacing=0.07, depth=(0.004, 0.009), seed=1, amount=None, tilt=0.10, reach=1.5, gate=None):
    """Knife facets: cut the surface with the lower envelope of small local planes.

    Each seed vertex owns a plane a little below the surface; vertices near a seed
    are pulled back along their normal onto the deepest plane. amount (per vertex)
    scales how deep a seed there cuts; gate (per vertex, 0..1) scales how far a vertex
    may be moved by any seed, so a protected area stays untouched. Returns (co, cut).
    """
    rng = np.random.default_rng(seed)
    lo = co.min(0) - 1e-6
    cell = np.floor((co - lo) / spacing).astype(np.int64)
    dims = cell.max(0) + 1
    key = (cell[:, 0] * dims[1] + cell[:, 1]) * dims[2] + cell[:, 2]
    perm = rng.permutation(len(co))
    _, first = np.unique(key[perm], return_index=True)
    sidx = perm[first]
    sp, sn = co[sidx], no[sidx].copy()
    sn += rng.normal(0.0, tilt, sn.shape)
    sn /= np.linalg.norm(sn, axis=1, keepdims=True)
    d = rng.uniform(depth[0], depth[1], len(sidx))
    if amount is not None:
        d = d * amount[sidx]
    sq = sp - sn * d[:, None]
    grid = np.full(tuple(dims + 2), -1, np.int64)
    sc = cell[sidx] + 1
    grid[sc[:, 0], sc[:, 1], sc[:, 2]] = np.arange(len(sidx))
    t = np.zeros(len(co))
    rmax = spacing * reach
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                s = grid[cell[:, 0] + 1 + dx, cell[:, 1] + 1 + dy, cell[:, 2] + 1 + dz]
                ok = np.nonzero(s >= 0)[0]
                if len(ok) == 0:
                    continue
                si = s[ok]
                v = co[ok]
                h = np.einsum("ij,ij->i", v - sq[si], sn[si])
                c = np.einsum("ij,ij->i", no[ok], sn[si])
                dist = np.linalg.norm(v - sp[si], axis=1)
                win = np.clip((rmax - dist) / (0.4 * rmax), 0.0, 1.0)
                win = win * win * (3 - 2 * win)
                ti = np.where((h > 0) & (c > 0.55), h / np.maximum(c, 0.55), 0.0) * win
                ti = np.minimum(ti, 3.0 * d[si])
                t[ok] = np.maximum(t[ok], ti)
    if gate is not None:
        t = t * gate
    return co - no * t[:, None], t


def carve(S, iters=2, lam=0.3, facets=None, amount=None, settle=0.2, scale=1.0, gate=None):
    """Mesh a sculpt and finish it: scale, smooth, optional knife facets, curvature.

    facets: dict of whittle arguments (in scaled units). amount, gate: per-vertex arrays
    or callables(co, normals) returning one (see whittle).
    Returns (co, quads, normals, curvature)."""
    co, quads = S.mesh()
    co = co * scale
    e = quad_edges(quads, len(co))
    co = smooth(co, e, iters=iters, lam=lam)
    no = normals(co, quads)
    if facets:
        a = amount(co, no) if callable(amount) else amount
        g = gate(co, no) if callable(gate) else gate
        co, _ = whittle(co, no, amount=a, gate=g, **facets)
        if settle:
            co = smooth(co, e, iters=1, lam=settle)
        no = normals(co, quads)
    curv = blur(curvature(co, e, no), e, 1)
    return co, quads, no, curv


def sculpt_of(ops, voxel, margin=0.02):
    """Sculpt sized to its added shapes. ops: (mode, shape, k) with mode add / cut / keep."""
    lo = np.min([s.lo for m, s, k in ops if m == "add"], 0) - margin
    hi = np.max([s.hi for m, s, k in ops if m == "add"], 0) + margin
    S = Sculpt(lo, hi, voxel)
    for m, s, k in ops:
        getattr(S, m)(s, k)
    return S


def sstep(a, b, x):
    """Smoothstep that also accepts a > b (falling edge)."""
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def tri(phi):
    """Triangle wave: 0 at phi = n + 0.5, 1 at integers."""
    return np.abs((phi % 1.0) - 0.5) * 2.0
