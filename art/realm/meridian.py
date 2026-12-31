"""Meridian. Brass mechanisms and the stepped silhouettes of an emerald city."""
from horizons import *

LEFT=(0,3,6)
TEAL='=087F76'
GREEN='=07524D'
WINDOW='!FFE994'
STEEL='*374363'
BRIGHT='!6EFFF6'

def floor(k):
    for c,r,z,h in ((DEEP,.917,-.233,.134),(GOLD,.958,-.158,.039),(GREEN,.978,-.122,.068),
                    (BRASS,.99,-.081,.046),(GILT,1,-.049,.035),('~09655F',.985,-.026,.03)):
        disc(c,0,0,z,r,h,n=6,a=pi/2,edge=.007)
    for j in range(1,5):
        with place(rz=(j-2.5)*pi/3):
            box(GILT,0,-.816,.005,.938,.019,.009,.002)
            for i in range(9):
                x=(i-4)*.105
                if i%3==1:
                    disc(BRASS,x,-.784,-.204,.048,.143,n=10)
                    disc(GILT,x,-.784,-.169,.055,.025,n=10)
                else:
                    box(DEEP,x,-.78,-.184,.074,.137,.113,.005)
                    box(WINDOW,x,-.853,-.147,.016,.011,.047,.003)
            for i in (-1,1):
                box(GOLD,.389*i,-.749,.009,.04,.039,.02,.004)
    disc(DEEP,0,.063,.006,.644,.045,n=48,ratio=.883)
    disc(TEAL,0,.063,.037,.613,.032,n=48,ratio=.892)
    for j in range(32):
        with place(0,.063,0,rz=tau*j/32):
            box(GILT,0,.666,.009,.016,.096 if j%4==0 else .057,.017,.004)
    with place(0,.063,.06,s=.79):
        cog(BRASS,.613,28,.036,.849,0)
        disc(DEEP,0,0,.004,.513,.035,n=32)
        ring(GILT,0,0,.048,.527,.012)
    for s in (-1,1):
        for j in range(3):
            x,y,h=s*(.574+.094*(j%2)),.283-.109*j,rand(.094,.218)
            box(GREEN,x,y,0,.102,.127,h)
            box(BRASS,x,y,h-.023,.102,.13,.028)
            box(GILT,x,y,h,.064,.09,.031)
            for a in (-1,1):
                box(GLOW,x+a*.019,y-.066,h*.26,.015,.009,h*.513,.002)

def flutes(x,y,z,w,h,col,glow=GLOW,n=5):
    for j in range(n):
        t=(j+.5)/n-.5
        box(col,x+w*t,y,z,w/n*.82,.021,h,.004)
        box(glow,x+w*t,y-.012,z+.015,w/n*.391,.014,h-.033,.003)

def express(k):
    from flight import skin
    with place(0,.033,.072,rz=-.552):
        for x in (-.391,.38):
            box(BRASS,x,0,.011,.126,.321,.213,.019,1.35)
            box(GILT,x,0,.159,.263,.405,.075,.017)
        box(DEEP,0,0,.219,1.424,.367,.061,.018)
        for sign in (-1,1):
            box(GOLD,0,.141*sign,.269,1.423,.031,.042)
        with place(0,0,.527,ry=.012):
            sections=[(-.633,0,0,.015,.021),(-.59,0,0,.189,.208),
                      (-.484,0,0,.218,.239),(.17,0,0,.227,.258),
                      (.398,0,-.011,.213,.25),(.603,0,-.051,.181,.163),
                      (.689,0,-.076,.102,.096),(.723,0,-.074,.003,.007)]
            skin(coat(k),sections)
            for sign in (-1,1):
                # A raised stripe sweeps down the nose of the engine.
                sweep(GILT,[(-.587,sign*.19,-.069),(-.146,sign*.238,-.032),
                       (.492,.219*sign,-.062),(.648,.142*sign,-.116)],[.027,.028,.032,.016])
                for i in range(4):
                    x=-.428+i*.174
                    with place(x,.202*sign,.088,rx=-sign*.39):
                        box(GILT,0,0,-.061,.136,.036,.141,.011)
                        box(DEEP,0,.021*sign,-.049,.112,.022,.116,.008)
                        box('!81F4FF',0,.034*sign,.027,.103,.013,.021,.004)
                for x in (-.45,-.22,.23,.452):
                    boss(IRON,x,sign*.192,-.193,.08,.054)
                    boss(BRASS,x,sign*.214,-.193,.042,.033)
            with place(.482,0,.138,ry=.686):
                box(GILT,0,0,-.02,.264,.354,.046,.019)
                box(DEEP,0,0,.013,.227,.328,.042,.018)
                box(GILT,0,0,.049,.237,.018,.013)
            for i in range(3):
                box(rim(k),-.27+.12*i,0,.226,.079,.212,.05,.009)
            rod(GILT,(.668,0,-.032),(.731,0,-.032),.07)
            ball(WARM,.734,0,-.031,.034,.055,.056)
            faceplate(GILT,[(-.398,.29),(-.173,.43),(-.053,.43),(-.181,.29)],-.027,.04)
            box(BRASS,-.186,0,.422,.327,.045,.025)

def pendulum(k):
    with place(0,.035,.094,rz=.055):
        box(rim(k),0,0,0,.396,.291,.657,.023,.682)
        for i in (-1,1):
            box(GILT,i*.166,-.141,.055,.024,.028,.451,.005)
            for j in range(4):
                length=.628-j*.082
                with place(.147*i,0,.677-j*.098,ry=-.195*i):
                    faceplate(coat(k),[(0,0),(length*i,.034),((length-.068)*i,-.057),(0,-.094)],-.044,.106)
                    rod(GILT,(0,-.103,0),(length*i,-.103,.036),.015)
            disc(BRASS,.172*i,0,.742,.056,.19,.016)
        for j in range(3):
            box(GOLD if j!=1 else coat(k),0,0,j*.043,.594-j*.078,.416-j*.051,.046)
        clock(0,-.159,.72,.311,coat(k))
        rod(GILT,(0,-.166,.44),(.061,-.177,.248),.02)
        boss(GOLD,.062,-.227,.231,.086,.056)
        boss(GLOW,.062,-.234,.231,.044,.033)
        star(GILT,0,-.059,1.058,.103)

def dynamo(k):
    with place(0,.032,.088,rz=.108):
        for c,r,z,h in ((GOLD,.417,.015,.097),(rim(k),.343,.098,.142),
                        (BRASS,.36,.23,.039),(DEEP,.312,.263,.048)):
            disc(c,0,0,z,r,h,n=20)
        for j in range(12):
            with place(rz=tau*j/12):
                box(GLOW,0,-.345,.124,.067,.027,.08)
        for side in (-1,1):
            with place(.412*side,0,.257,ry=.149*side):
                disc(DEEP,0,0,0,.058,.443)
                for j in range(5):
                    disc(BRASS,0,0,.048+j*.068,.096,.041,n=20)
                ball(coat(k),0,0,.427,.099)
                ring(GOLD,0,0,.427,.102,.016)
        ball(coat(k),0,0,.611,.279,detail=3)
        for j in range(2):
            with place(0,0,.611,rx=.28+j*1.055,ry=.429,rz=.56):
                ring(GILT if j!=1 else light(k),0,0,0,.344,.022)
                ball(GLOW,.344,0,0,.046)
        faceplate(WARM,[(.071,.847),(-.139,.586),(-.03,.586),(-.099,.403),
                        (.139,.665),(.023,.665),(.115,.847)],-.376,.062,.008)
        for s in (-1,1):
            tube(BRIGHT,[(s*.448,0,.725),(s*.375,-.06,.911),(s*.344,-.064,.843),
                         (s*.255,-.084,1.008),(s*.142,-.081,.941)],.014,7)

def owl(k):
    with place(0,.044,.092,rz=.134):
        # Winding key behind the head.
        disc(BRASS,0,.045,.804,.034,.231,n=12)
        for d in (-1,1):
            wheel(GOLD,.083*d,.045,1.018,.081,.027)
            for i in range(3):
                ball(GILT,d*.162+(i-1)*.056,-.148,.069,.043,.11,.057)
        ball(coat(k),0,0,.341,.327,.242,.324,3)
        ball(PEARL,0,-.156,.324,.251,.131,.213)
        for d in (-1,1):
            for j in range(3):
                candy(rim(k) if j%2==0 else coat(k),(d*.305,-.043,.489),
                      (d*(.433-.06*j),-.076-j*.034,.213-j*.044),.069,.092)
            boss(GOLD,d*.302,-.159,.379,.061,.064)
            with place(d*.242,-.045,.754,ry=.428*d):
                disc(coat(k),0,0,0,.119,.214,.01,6,ratio=.671)
        ball(coat(k),0,0,.604,.367,.26,.29,3)
        for d in (-1,1):
            x=d*.176
            boss(BRASS,x,-.241,.628,.185,.151)
            boss(PEARL,x,-.259,.628,.161,.04)
            wheel(GILT,x,-.257,.628,.169,.023)
            eye(x-d*.03,-.294,.643,.084,d)
            rod(GILT,(d*.036,-.292,.749),(d*.293,-.274,.844),.027,.008)
        faceplate(GOLD,[(-.073,.544),(.073,.544),(0,.418)],-.303,.133,.023)
        clock(0,-.295,.281,.11,DEEP,9,1)

def orrery(k):
    with place(0,.04,.097):
        disc(GOLD,0,0,0,.306,.061,n=24)
        disc(rim(k),0,0,.058,.253,.171,.167,18)
        disc(GILT,0,0,.196,.202,.039,n=24)
        disc(BRASS,0,0,.229,.056,.248,n=12)
        with place(0,.08,.58,rx=1.182,ry=-.332):
            cog(GOLD,.407,18,.057,.847,0)
            ring(GILT,0,0,.059,.367,.009)
        with place(0,0,.612,rx=-.292,ry=.321):
            ring(GILT,0,0,0,.557,.014)
            for i,(a,r,col) in enumerate(((.76,.089,BRIGHT),(3.1,.136,'=FFDE77'),
                                         (5.87,.089,'=7C41D7'),(4.74,.053,CREAM))):
                with place(.557*cos(a),.557*sin(a),0):
                    ball(col,0,0,0,r,detail=3)
                    if i==1:
                        ring(BRASS,0,0,0,r*1.37,.018)
        ball(coat(k),0,-.014,.612,.254,detail=3)
        for j in range(12):
            with place(0,-.014,.612,ry=j*tau/12):
                disc(light(k),0,0,.229,.064,.12 if j%2==0 else .085,.004,7)
        star(WINDOW,0,-.266,.641,.134)

def horn(k):
    with place(0,.036,.1,rz=.154):
        box(BRASS,0,0,0,.685,.489,.096,.029)
        box('743140',0,0,.076,.65,.476,.194,.028)
        box(GILT,0,0,.274,.716,.523,.043)
        disc(INK,-.089,-.037,.312,.199,.028,n=36)
        disc(coat(k),-.089,-.037,.341,.075,.014)
        ring(STEEL,-.089,-.037,.342,.145,.009)
        flutes(0,-.242,.083,.39,.182,DEEP,GOLD)
        sweep(BRASS,[(.219,.1,.296),(.322,.068,.483),(.323,.145,.597),(.091,.045,.629)],
              [.053,.048,.064,.088])
        with place(.054,.067,.616,.90,rx=.54,ry=-.787):
            # Hollow fluted horn, with a rolled golden lip.
            n=60
            profile=((0,.057),(.114,.102),(.209,.18),(.311,.337),(.343,.38),
                     (.374,.382),(.374,.35),(.288,.245),(.187,.118),(.113,.065),(0,.016))
            vs=[((r+.012*cos(t*12))*cos(t),(r+.012*cos(t*12))*sin(t),z)
                for z,r in profile for j in range(n) for t in [j*tau/n]]
            fs=[(a,b,b+n,a+n) for i in range(len(profile)-1) for j in range(n)
                for a,b in [(i*n+j,i*n+(j+1)%n)]]
            solid(coat(k),vs,fs)
            ring(GILT,0,0,.371,.375,.027)
            ball(INK,0,0,.114,.074,.074,.036)
        for dx,dz in ((.398,.815),(.578,.622)):
            ball(GOLD,dx,-.076,dz,.066,.052,.054)
            rod(GILT,(dx+.049,-.076,dz),(dx+.049,-.076,dz+.174),.012)
            rod(GOLD,(dx+.049,-.076,dz+.165),(dx+.127,-.076,dz+.118),.024,.01)

def plane(k):
    from flight import skin
    with place(0,.031,.086):
        disc(GOLD,0,0,0,.202,.074,n=16)
        disc(BRASS,0,0,.068,.064,.33,.037)
        with place(0,-.007,.42,.916,rz=-.591,ry=-.139,rx=.012):
            skin(coat(k),[(-.668,0,.074,.009,.009),(-.592,0,.066,.072,.068),
                 (-.091,0,.007,.147,.156),(.267,0,0,.175,.183),(.396,0,0,.152,.159),
                 (.44,0,0,.062,.064)])
            rod(GOLD,(.367,0,0),(.451,0,0),.181,.15,28)
            rod(DEEP,(.444,0,0),(.525,0,0),.096,.063)
            ball(GILT,.534,0,0,.067)
            with place(.506,0,0,rx=.467):
                for s in (-1,1):
                    candy(INK,(0,0,0),(0,0,s*.35),.032,.062)
                    candy(GOLD,(0,0,s*.273),(0,0,s*.367),.031,.047)
            ball(DEEP,-.061,0,.142,.122,.102,.069)
            ball('=6AE1FA',.029,0,.162,.076,.099,.076)
            for z,w in ((-.079,1.373),(.321,1.426)):
                box(coat(k),.084,0,z,.267,w,.066,.03)
                for s in (-1,1):
                    box(GILT,.084,(w*.5-.111)*s,z-.004,.27,.061,.074,.011)
                    ball(coat(k),.084,w*.482*s,z+.033,.134,.093,.036)
            for d in (-1,1):
                for e in (-1,1):
                    rod(GOLD,(.083+d*.103,.471*e,-.041),(.083+d*.103,.471*e,.32),.018)
                rod(BRASS,(.231,d*.074,-.032),(.2,d*.19,-.273),.023)
                boss(DEEP,.19,d*.209,-.263,.086,.048)
                boss(GOLD,.19,d*.221,-.263,.039,.032)
            ball(rim(k),-.553,0,.063,.117,.29,.031)
            faceplate(coat(k),[(-.649,.06),(-.655,.306),(-.537,.28),(-.428,.06)],0,.042,.016)

def tower(x,y,z,s,col,glass=GLOW):
    with place(x,y,z,s):
        for i in range(4):
            w=.341-i*.061
            h=(.528,.176,.119,.071)[i]
            off=(0,.514,.679,.792)[i]
            box(col,0,0,off,w,w,h,.01)
            box(GOLD,0,0,off+h-.031,w+.021,w+.021,.028)
            for d in range(4):
                with place(rz=d*tau/4):
                    if h>.091:
                        flutes(0,-w/2,off+.013,w*.678,h-.061,DEEP,glass,max(2,5-i))
        for d in (-1,1):
            for e in (-1,1):
                box(GILT,d*.162,e*.162,0,.028,.026,.554)
        box(GOLD,0,0,.856,.095,.095,.115,.007,.355)
        disc(BRASS,0,0,.959,.016,.109,.009)
        ball(WARM,0,0,1.066,.026)

def skyline(k):
    with place(0,.084,.091,rz=-.219):
        tower(0,.017,0,1.027,coat(k),WARM)
        for d in (-1,1):
            tower(.361*d,.003,0,.583+.071*d,coat(k))
            box(BRASS,.239*d,.032,.204,.301,.146,.096)
            box(GILT,.243*d,.032,.275,.316,.151,.041)
            tower(.241*d,-.234,0,.326,light(k),BRIGHT)
        clock(0,-.221,.257,.133,rim(k))

tiles=(express,pendulum,dynamo,owl,orrery,horn,plane,skyline)
