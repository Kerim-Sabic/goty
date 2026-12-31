"""Animal sculpts in local space. Moving parts are separate mesh batches."""
from math import pi
from sculpt import ball, box, place, rod, ring
from companions import eye
from insignia import enamel

W, D, Y, R, P = '=FFF4DB', '191938', '=FF8211', '=FE3745', 'FF938E'
S = (-1,1)


def wing(s,c):
    with place(.22*s,0,.39,ry=s*.78):
        for j in range(3):
            ball(c,.058*s*j,.056*j,.205-j*.073,.085,.115,.292-j*.049,3)
        ball('=70CBFE',0,-.087,.178,.041,.044,.15)


def bird(i):
    puff = i==4
    bread = i==7
    base = '~F7A938' if bread else D if puff else '=174FA1'
    ball(base,0,0,.36,.266,.25,.235,3)
    ball(W,0,-.13,.32,.203,.165,.201)
    ball(base,0,-.05,.566,.323,.277,.28,3)
    for s in S:
        if puff:
            ball(W,.125*s,-.21,.574,.177,.13,.18,3)
        if i==2:
            ball(W,.14*s,-.257,.53,.158,.06,.068)
            rod(D,(0,.146,.4),(.125*s,.56,.6),.081,.006)
        if bread:
            ball('FBE5A5',.249*s,0,.33,.099,.19,.119)
            with place(.09*s,-.09,.812,ry=s*.26,rz=-.43):
                ball('B35E24',0,0,0,.03,.135,.022)
        if i!=2:
            ball(Y,.12*s,-.083,.063,.104,.126,.059)
        eye(.149*s,-.338 if puff else -.294,.603,.048)
    rod(Y,(0,-.283,.528),(0,-.54 if puff else -.451,.47),.121 if puff else .086,.018)
    if puff:
        ball(R,0,-.436,.494,.057,.079,.072)
    if i==2:
        for s in S:
            with place(0,-.428,.474,ry=.71*s):
                box(R,0,0,-.365,.078,.044,.392)
                box(Y,0,0,-.32,.085,.049,.03)


def animal(i):
    if i in (2,4,7):
        bird(i)
        return
    if i==1:
        ball('=6BBE1E',0,0,.26,.264,.227,.191)
        ball('FFF494',0,-.085,.232,.211,.173,.176)
        ball('=8BE227',0,-.048,.438,.36,.282,.202,3)
        for s in S:
            ball('=7DCF21',.184*s,-.099,.586,.156)
            ball(W,.184*s,-.171,.603,.125)
            eye(.184*s,-.285,.618,.069)
            ball(P,.225*s,-.268,.443,.063,.021,.03)
            ball('=4BAD32',.234*s,0,.155,.112,.144,.132)
            for j in range(3):
                ball(Y,(.126+j*.072)*s,-.195,.061,.054,.106,.042)
        ball('8F3654',0,-.328,.429,.059,.011,.026)
        return
    lamb,ferret,glide = i==3,i==5,i==6
    fur = '54323E' if lamb else W if ferret else '905160' if glide else '~AB592C'
    z = .712 if ferret else .584
    ball('~FFF1CA' if lamb else fur,0,0,z*.53,.201 if ferret else .26,.222,z*.49,3)
    if not lamb:
        ball(W,0,-.093,.306,.177,.162,.226)
    if ferret or glide:
        for j in range(9):
            ball('69405B' if j>6 else fur,.11+j*.052,.105+j*.026,.185+j*j*.01,.121+j*.006 if glide else .104)
    for s in S:
        if glide:
            enamel('=FFC078',0,.028,0,[(s*a,b) for a,b in ((.11,.1),(.443,.077),(.531,.52),(.096,.48))],.11,.03)
        ball(fur,.275*s if lamb else .212*s,-.04,z+.099,.17 if lamb else .103,.084,.078 if lamb else .132)
        ball(P,.316*s if lamb else .22*s,-.103,z+.098,.067,.03,.05)
        ball(fur,.127*s,-.066,.078,.096,.129,.073)
        ball(fur,.51*s if glide else .167*s,-.142,.48 if glide else .311,.079,.097,.088)
    ball(fur,0,-.072,z,.321,.289,.266,3)
    for s in S:
        if lamb:
            for j in range(3):
                ball('~FFFBE6',s*.102*j,-.136,z+.243-j*j*.016,.127)
        if ferret:
            ball('99505D',s*.157,-.296,z,.125,.056,.097)
        eye(.158*s,-.336,z+.02,.071 if glide else .051)
        ball('FFDEBB' if lamb else W,.047*s,-.334,z-.066,.089,.072,.072)
        if i==0:
            box(W,.026*s,-.381,z-.174,.05,.035,.084)
    ball(D,0,-.406,z-.023,.063,.047,.043)
    ring(R if i!=5 else '=619BFE',0,-.044,z-.22,.222,.047)
    ball('*FFB121',0,-.275,z-.243,.072)
