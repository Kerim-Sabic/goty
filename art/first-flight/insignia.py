"""Hand-built brass airfoils and the First Flight compass badge. Local front is -Y."""
from math import sin, cos, pi, tau
from sculpt import ball, box, ring, layers, place, solid, disc, rod

G = "*FFAE20"
EDGE = "*FFDC67"
BRONZE = "*A54616"
W = "=FFF6D8"
NAVY = "=102459"
BLUE = "=1153C5"
SKY = "=06BDE0"
RED = "=EB2242"
RUBY = "9A0B38"
GLOW = "!FFE994"
ICE = "!87FFFF"
SIDES = (-1, 1)


def enamel(c, x, y, z, shape, depth, radius=.009):
    # Side profiles are traced in the XZ plane. Keep the front cap normal towards the lens.
    if sum(a*v-b*u for (a, b), (u, v) in zip(shape, shape[1:]+shape[:1])) < 0:
        shape = shape[::-1]
    layers(c, [[(x+u, y+d, z+v) for u, v in shape] for d in (depth/2, -depth/2)], radius)


def bezel(c, x, y, z, radius, width):
    with place(x, y, z, rx=pi/2):
        ring(c, 0, 0, 0, radius, width, 36)


def jewel(x, y, z, r, tint=SKY):
    bezel(G, x, y, z, r, .19*r)
    ball(tint, x, y-.02*r, z, .93*r, .52*r, .93*r, detail=3)
    ball("!F4FFFD", x-.28*r, y-.43*r, z+.32*r, .15*r)


def compass(x, y, z, r, c=EDGE, center=True):
    with place(x, y, z, s=r):
        edge = [(sin(i*pi/4)*(.37 if i%2 else .82),
                 cos(i*pi/4)*(.37 if i%2 else 1)) for i in range(8)]
        enamel(c, 0, 0, 0, edge, .23, .034)
        # Eight shallow triangular bevels catch alternate directions of the light.
        solid(c, [(u, -.11, v) for u, v in edge]+[(0, -.46, 0)],
              [((i+1)%8, i, 8) for i in range(8)])
        if center:
            jewel(0, -.4, 0, .264)


def feather(s, x, y, z, length, h, slope, tint):
    path = [(0, 0), (.10, -.43), (.33, -.50), (.62, -.28), (.88, .26),
            (1, .96), (.64, .52), (.27, .52), (.09, .39)]
    with place(x, y, z, ry=-s*slope):
        coords = [(s*u*length, v*h) for u, v in path]
        enamel(G, 0, 0, 0, coords, .48*h, .085*h)
        if tint != G:
            enamel(tint, s*.032*length, -.19*h, .018*h,
                   [(u*.903, v*.75) for u, v in coords], .19*h, .049*h)


def wing(s, x, y, z, length, tilt, colors=(W, W, SKY)):
    with place(x, y, z, s=length, ry=-s*tilt):
        for i in range(3):
            feather(s, 0, -.026*i, .06-.078*i, 1-i*.115, .245, .28-.237*i, colors[i])
        ball(G, s*.07, -.052, 0, .162, .109, .159)
        jewel(s*.076, -.151, .009, .084, RED)


def seal(x, y, z, r):
    with place(x, y, z, s=r):
        for s in SIDES:
            wing(s, .33*s, 0, 0, 1.02, .04, (EDGE, G, W))
        with place(0, -.14, 0, rx=pi/2):
            disc(NAVY, 0, 0, 0, .56, .16, n=24, edge=.032)
        bezel(G, 0, -.283, 0, .56, .092)
        compass(0, -.39, 0, .557)
