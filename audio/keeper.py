"""Canal Keepers. Hand-timed, nonmusical foley from the Petalreach cheer sheets."""
import numpy as np
from kiln import Foley, RATE, TAU, TIMES, center, pulse, run

NAMES = ('Reed Marshal', 'Lotus Cartographer', 'Koi Courier', 'Lockmaster')
# Zero-based cells from art/petalreach/loom.py and the paired, rendered poses.
MARKS = (
    ((1, 'paddle'), (3, 'toes'), (6, 'reeds'), (10, 'landing')),
    ((2, 'chart'), (4, 'trail'), (6, 'bubble'), (9, 'dip')),
    ((1, 'case'), (4, 'tail'), (6, 'turn'), (9, 'wake')),
    ((2, 'key'), (3, 'push'), (6, 'otter'), (10, 'paws')),
)


class Water(Foley):
    """A little resonant air pocket and a spray of smaller independent ones."""
    def bead(self, at, hz, size, level, bend=.66):
        # The cavity pinches off, then quickly loses energy in the water.
        # Integrate the changing frequency to avoid discontinuities.
        t = np.maximum(0, TIMES-at)
        speed = hz * (1 + bend*(1-np.exp(-t/(size*.83))))
        phase = TAU * np.cumsum(speed) / RATE
        body = np.sin(phase) + .14*np.sin(phase*2.17)
        self.x += level * pulse(t, 1.7, size) * body

    def spray(self, at, width, count, size, level):
        self.rub(at, width*.46, 410, 2240, level*.33, .58)
        for _ in range(count):
            r = self.rng.uniform(.58, 1.54)
            self.bead(at+self.rng.uniform(-.27, .94)*width, size/r, 9*r,
                      level*self.rng.uniform(.33, .87), self.rng.uniform(.19, .74))


def perform(i, j):
    s = Water(70361 + 41*i + j)
    a, b, c, d = (center(f) for f, _ in MARKS[i])
    if i == 0:
        # Paddle shank and clasp shift together. Fine separated reed ribs
        # slide past each other as the cape reaches its widest angle.
        s.rub(a-47, 79, 230, 987, .066, .39)
        s.knock(a+6, 361-33*j, 31, .59)
        s.knock(a+27+j*26, 795, 17, .154, True)
        s.knock(b+1, 568, 19, .355)
        s.knock(b+37+j*22, 486, 16, .25)
        s.rub(b+52, 68, 378, 1660, .044, .21)
        for off in ([-170, -109, -63, -26, 4, 19, 57, 131] if j else
                    [-155, -95, -46, -14, 6, 32, 67, 94]):
            s.rub(c+off, 21, 515, 2090, .033, .28)
        s.rub(c, 62, 312, 1086, .057, .19)
        s.scatter(c+2, 12, 583, 4, .138)
        s.knock(c+3, 392, 26, .246)
        if j:
            s.rub(c+224, 38, 831, 2320, .052, .3)
        s.rub(d-54, 85, 227, 940, .043)
        s.knock(d, 410+19*j, 22, .38)
        s.knock(d+27+19*j, 483, 15, .26)
        s.spray(d+12, 51, 4, 1091, .075)
    elif i == 1:
        # Lotus staff rim. Small, glassy air pockets follow the tadpole.
        s.rub(a-90, 97, 317, 1550, .054, .42)
        s.knock(a+4, 625+30*j, 38, .169, True)
        s.knock(a+8, 324, 22, .167)
        if j:
            s.knock(a+53, 754, 27, .128, True)
        s.bead(b+3, 581+84*j, 23, .32)
        s.spray(b+8, 45, 5+j, 1346, .091)
        s.rub(c-84, 132, 340, 1055, .049)
        s.bead(c+6, 392-39*j, 30, .382, .94)
        s.bead(c+40+37*j, 995, 15, .115)
        s.spray(c+11, 51, 6, 862, .076)
        if not j:
            s.bead(c+115, 920, 16, .094)
        s.rub(d, 44, 465, 1470, .052, .42)
        s.bead(d+4, 590, 24, .279, .38)
        s.spray(d+27, 78, 5, 1087, .064)
        s.rub(d+142, 88, 248, 964, .027)
    elif i == 2:
        # Paper trapped in a waterproof tube, followed by a broad fin stroke,
        # a smaller flick at the crest and a foamy downward swish.
        s.rub(a-17, 47, 575, 2380, .067, .51)
        s.knock(a, 302+23*j, 47, .63)
        s.knock(a+38+24*j, 511, 21, .314)
        if j:
            s.rub(a+136, 41, 630, 1920, .086, .54)
            s.rub(a+197, 21, 738, 2135, .049, .39)
        s.rub(b-62, 101, 190, 702, .084)
        s.rub(b+8, 39, 479, 1691, .114, .54)
        s.bead(b+6, 295+44*j, 26, .343)
        s.spray(b+48, 81, 9, 923, .093)
        s.rub(c+17*j, 37, 464, 1704, .078, .39)
        s.bead(c+3, 723, 15, .231)
        if j:
            s.bead(c+56, 1120, 13, .097)
            s.rub(c+76, 24, 768, 2360, .038, .2)
        s.rub(d-67, 109, 185, 793, .086, .23)
        s.spray(d, 49, 11+3*j, 1101, .126)
        s.bead(d+3, 344, 26, .291, .49)
        s.rub(d+76, 118, 420, 2130, .038, .39)
    else:
        # Rope against brass, a short airy chirrup at the top of the hop,
        # two padded contacts and a much smaller return of the key ring.
        s.rub(a-81, 89, 246, 1260, .086, .56)
        s.knock(a, 426+23*j, 60, .304, True)
        s.knock(a+29+j*28, 817, 28, .13, True)
        s.rub(b, 36, 270, 1300, .065, .27)
        s.knock(b+6, 283, 25, .393)
        s.flick(c+9, 92+10*j, (494, 812+76*j, 923, 702, 881, 589), .209, .17)
        if j:
            s.flick(c+123, 57, (728, 821, 448), .117, .14)
        s.rub(d-43, 61, 312, 830, .061, .31)
        s.knock(d, 241-22*j, 33, .59)
        s.knock(d+48-19*j, 294, 24, .376)
        s.knock(d+98, 475, 31, .123, True)
    return s.finish()


if __name__ == '__main__':
    run('keeper', NAMES, MARKS, perform)
