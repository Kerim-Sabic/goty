"""Harbor Crew. Fresh performances for the paired Sunken Crown cheer poses."""
from keeper import Water
from kiln import center, run

NAMES = ('Buoy Warden', 'Reef Botanist', 'Shell Scout', 'Dockmaster')
# Zero-based pose indices in art/sunken-wear/fauna.py and tide.py.
MARKS = (
    ((1, 'buoy'), (4, 'balance'), (6, 'wings'), (9, 'head dip')),
    ((2, 'fronds'), (4, 'shoot'), (6, 'leaf'), (8, 'crown')),
    ((3, 'satchel'), (5, 'shell'), (8, 'claw'), (10, 'return')),
    ((2, 'rope'), (4, 'bill'), (7, 'net'), (10, 'retrieve')),
)


def perform(i, j):
    s = Water(122821 + 47*i + j)
    a, b, c, d = (center(f) for f, _ in MARKS[i])
    if i == 0:
        # A hollow float heaves up. Its contents rock back twice, then
        # quiet as the sandpiper spreads its wings and looks down.
        s.rub(a-34, 78, 177, 683, .096, .23)
        s.knock(a, 222+25*j, 56, .657)
        s.bead(a+17, 424, 21, .226)
        s.spray(a+74, 101, 10, 729, .113)
        s.rub(a+235, 80, 170, 780, .072)
        s.knock(b+3, 379-16*j, 24, .323)
        s.knock(b+36+24*j, 456, 18, .19)
        s.bead(b+18, 529, 13, .138)
        for t in ([-98, 7, 131] if j else [-130, -57, 9, 95]):
            s.rub(c+t, 31, 370, 1550, .06 if t>25 or t<0 else .12, .26)
            s.rub(c+t+16, 25, 1290, 2870, .039)
        s.flick(d+9, 68+14*j, (1265, 1520, 1090-190*j, 790), .134, .22)
        if not j:
            s.flick(d+115, 45, (1320, 1135, 860), .092)
    elif i == 1:
        # Central shoot, then two pairs of fronds. Use damp unfolding
        # surfaces and small trapped bubbles instead of a pitched flourish.
        s.rub(a-85, 115, 198, 788, .066, .23)
        s.spray(a, 44, 7+j, 757, .131)
        s.knock(a, 418, 27, .28)
        s.rub(b, 58, 440, 1670, .07, .25)
        s.bead(b+3, 336+52*j, 24, .414, .64)
        s.bead(b+42+35*j, 896, 13, .152)
        for k, mark in enumerate([c, (c+d)/2, d]):
            s.rub(mark-26, 51, 244, 1040, .051, .27)
            s.rub(mark+8, 21, 580, 2543, .091 if k!=1 else .046, .46)
            s.knock(mark+5, [501, 394, 468][k], 16, [.304, .158, .262][k])
            if j == k or k == 2:
                s.spray(mark+48, 37, 4, 977, .083)
        if j:
            s.rub(d+93, 23, 775, 1880, .073, .56)
            s.bead(d+104, 880, 17, .116)
        s.rub(d+145, 93, 191, 763, .047, .19)
        s.bead(d+185, 479, 16, .142)
    elif i == 2:
        # Leather pulls taut. The spiral shell seats on the crab, with
        # a hollow body resonance and the little click of a harder lip.
        s.rub(a-164, 85, 251, 997, .061, .48)
        s.rub(a+3, 36, 483, 1680, .098, .28)
        s.knock(a+4, 531+24*j, 16, .332)
        s.flick(a+79, 82, (339, 451, 580+105*j, 355), .105, .33)
        s.knock(b, 346+13*j, 46, .537)
        s.knock(b+11, 732, 29, .211, True)
        s.knock(b+50+23*j, 491, 16, .207)
        for t in ([-143, -102, -5, 49] if j else [-166, 3, 34, 92]):
            s.knock(c+t, s.rng.uniform(606, 722), 8, .231 if abs(t)<10 else .137, True)
            s.rub(c+t+4, 9, 745, 3030, .049, .44)
        s.rub(c+10, 44, 450, 1583, .044, .41)
        s.rub(d-28, 72, 270, 998, .081, .38)
        s.knock(d+2, 297, 34, .466)
        s.scatter(d+7, 21, 566, 4, .097)
    else:
        # Tension in the sling, a long bill opening, a tumbling paper
        # parcel, a weighted catch and a small elastic recoil on retrieval.
        s.rub(a-103, 91, 247, 943, .074, .4)
        s.rub(a+2, 42, 553, 1910, .083, .55)
        s.knock(a+2, 358, 28, .333)
        s.rub(b-61, 75, 259, 1070, .048)
        s.knock(b, 429-47*j, 30, .403)
        s.knock(b+18+16*j, 715, 18, .188)
        if j:
            s.knock(b+95, 396, 22, .247)
        s.rub(b+63, 58, 378, 1579, .059)
        for t in ([-257, -132, -48] if j else [-187, -65]):
            s.rub(c+t, 33, 851, 2520, .051, .29)
        s.knock(c, 215+18*j, 49, .791)
        s.rub(c+12, 31, 397, 2237, .123, .45)
        s.flick(c+32, 82, (356, 251, 167, 233), .229, .13)
        s.knock(c+97+j*33, 274, 29, .259)
        s.rub(d-62, 105, 332, 1452, .051, .33)
        s.knock(d+2, 406, 29, .343)
        s.rub(d+6, 24, 681, 2036, .082, .39)
    return s.finish()


if __name__ == '__main__':
    run('harbor', NAMES, MARKS, perform)
