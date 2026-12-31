"""Winter Survey. Four pairs of hand-timed foley performances."""
from kiln import Foley, center, run

NAMES = ('Fjord Ranger', 'Snow Archivist', 'Glacier Skater', 'Cabin Builder')
MARKS = (
    ((1, 'fringe'), (4, 'floe'), (5, 'seal'), (8, 'towel')),
    ((2, 'page'), (3, 'vole'), (5, 'stamp'), (8, 'powder')),
    ((2, 'first edge'), (5, 'cross'), (7, 'return edge'), (10, 'stop')),
    ((2, 'lift'), (5, 'roof'), (7, 'puff'), (10, 'paws')),
)


def perform(i, j):
    s = Foley(59897 + 31*i + j)
    a, b, c, d = (center(f) for f, _ in MARKS[i])
    if i == 0:
        # Cotton fringe lifting, seal landing belly first, a questioning snort.
        s.rub(a, 67, 370, 2130, .098, .31)
        s.rub(a+51, 110, 176, 865, .094)
        s.rub(b-112, 98, 870, 2980, .055, .4)
        s.rub(b-28, 58, 370, 1030, .121, .35)
        s.knock(b, 230-18*j, 52, .77)
        s.knock(b+25+j*21, 575, 18, .26, True)
        s.flick(c, 91, (187, 256+70*j, 391, 266), .286, .184)
        if j:
            s.flick(c+115, 60, (328, 274, 187), .19, .23)
        s.rub(d, 81, 286, 1470, .107, .32)
        s.rub(d+61, 73, 1020, 2790, .046, .5)
        s.knock(d+20, 218, 24, .29)
        s.rub(1450, 72, 275, 904, .048)
    elif i == 1:
        # Flexing book cover, tiny breath at the top of the hop, snow compresses
        # into the page and crumbles around the toe impressions.
        s.rub(a-106, 83, 580, 2310, .069, .74)
        s.knock(a, 326+13*j, 22, .26)
        s.rub(a, 32, 350, 2060, .092, .41)
        s.flick(b, 52+j*23, (732, 995, 1197+82*j, 744), .107, .13)
        s.rub(c-80, 47, 310, 1930, .068, .32)
        s.knock(c, 238+21*j, 25, .595)
        s.rub(c+11, 46, 550, 2630, .131, .59)
        s.scatter(c+24, 43, 605, 13, .134)
        if j:
            s.rub(c+110, 22, 665, 3400, .085, .45)
            s.knock(c+112, 388, 15, .23)
        s.rub(d, 93, 1110, 3820, .056, .71)
        s.scatter(d+4, 36, 1130, 8+2*j, .129)
        s.rub(1433, 75, 380, 1470, .038, .45)
    elif i == 2:
        # Two arcing passes. Edge resonance rises as the blade steers out
        # of each turn. Softer paw chatter as the ermine crosses the tracks.
        for k, at in enumerate([a, c]):
            dur = 134 + (k == j)*42
            s.rub(at-66, dur, 464, 1400, .069, .41)
            s.rub(at, 92, 1210, 2730, .064, .36)
            s.flick(at, dur+17, (610, 728+74*k, 1052-158*j, 924, 585), .093, .26)
            if k == j:
                s.scatter(at+123, 33, 715, 5, .122)
            s.rub(at+109, 85, 306, 883, .071)
        for k, off in enumerate([-61, 0, 43+j*29]):
            s.knock(b+off, 485-k*57, 18, [.175, .31, .172][k])
            s.rub(b+off, 16, 721, 2300, .06, .21)
        s.rub(d, 49, 475, 2600, .103, .56)
        s.scatter(d, 37, 685, 5, .137)
        s.knock(d+7, 337, 27, .37)
    else:
        # Cedar skid and two edges seating. An air pocket pops in the chimney.
        s.rub(a-59, 125, 219, 1250, .075, .55)
        s.knock(a, 374-37*j, 37, .41)
        s.knock(a+64, 412, 17, .23)
        s.rub(b-127, 102, 350, 1910, .066, .36)
        s.knock(b, 312+17*j, 55, .693)
        s.knock(b+29+22*j, 548, 29, .339)
        if j:
            s.knock(b+98, 311, 21, .17)
        s.flick(c, 67, (456, 364, 244, 166), .296, .077)
        s.rub(c+26, 117+j*42, 170, 729, .159)
        s.rub(c+89, 145, 550, 1930, .053, .2)
        s.knock(d, 269, 23, .344)
        s.rub(d+4, 32, 370, 1870, .071, .24)
        s.knock(d+42+j*23, 318, 23, .21)
    return s.finish()


if __name__ == '__main__':
    run('winter', NAMES, MARKS, perform)
