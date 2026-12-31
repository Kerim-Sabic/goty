"""Moon Sanctuary. A luminous crescent, pearl owl and a starlit spring."""
from capital import *

def crescent(t):
    # The broad outer and tight inner arcs meet at a pair of common tips.
    # Bridge them with a convex cross-section, silver edges and an inlaid fillet.
    R=.526
    arc=2.016
    offset=.269
    z=R*sin(arc)
    reach=offset+R*cos(arc)
    r=sqrt(reach**2+z**2)
    inner=atan2(z,reach)
    def section(u,w,y):
        a=(u*2-1)*arc
        b=(u*2-1)*inner
        x=-R*cos(a)*(1-w)+(offset-r*cos(b))*w
        z= R*sin(a)*(1-w)+r*sin(b)*w
        return Vector((x,y*(.023+.977*sin(pi*u)**.599),z))
    profile=[(0,.008),(.053,-.044),(.144,-.069),(.235,-.084),(.47,-.094),(.756,-.081),
             (.877,-.069),(.961,-.044),(1,.009),(.923,.071),(.5,.104),(.076,.074)]
    tones=[MOONSTONE,GLACIER,MOONSTONE,'=DBFAFF','=E6FAFF',MOONSTONE,FROST,
           GLACIER,MOONSTONE,COSMOS,COSMOS,MOONSTONE]
    n=54
    for j,col in enumerate(tones):
        pts=[section(i/n,*profile[k]) for i in range(n+1) for k in (j,(j+1)%len(profile))]
        faces=[(i,i+2,i+3,i+1) for i in range(0,2*n,2)]
        solid(col,pts,faces,smooth=True)
    for w,y,col,radius in ((.129,-.071,MOONSTONE,.012),(.225,-.084,COLD,.007),(.773,-.082,HONEY,.008)):
        tube(col,[section(i/n,w,y) for i in range(n+1)],
             [radius*(.145+.855*sin(i*pi/n)) for i in range(n+1)],8)
    for i in range(9):
        u=.193+i*.077
        pos=section(u,.491,-.099)
        size=(.049 if i%2==0 else .019)*(.609+.391*sin(pi*u))
        with place(*pos,rx=PITCH):
            compass_star(COSMOS if i%2==0 else GLACIER,(0,0,0),size,.18*sin(t+i),FROST)
    for j in (-1,1):
        tip=section(.016 if j<0 else .984,.477,0)
        ball(FROST,*tip,.026)

def owl(t):
    # The owl bobs independently of the stone. The wing tips and the
    # feathers around the eye sockets follow the moving head with a lag.
    for d in (-1,1):
        for j in range(3):
            ball(HONEY,d*.091+.03*(j-1),-.059,.031,.023,.064,.027)
    ball(COSMOS,0,.011,.19,.195,.162,.189,3)
    ball(MOONSTONE,0,-.037,.184,.172,.151,.177,3)
    ball(MILK,0,-.092,.173,.149,.101,.139,3)
    for d in (-1,1):
        with place(.15*d,0,.22,ry=-d*(.115+.163*sin(t+.63))):
            for i in range(4):
                p=(-.017*d,.043-i*.028,.056-i*.018)
                q=((.169-.029*i)*d,.076-.039*i,-.003-.046*i)
                feather(p,q,.054,(.028*d,-.029,-.04),MOONSTONE if i%2==0 else GLACIER,FROST)
        for j in range(2):
            ball('95A6DE',d*(.057+j*.018),-.188,.127+.044*j,.022,.009,.014)
    with place(0,-.003,.375,rz=-.147+.177*sin(t+.432),ry=.075*sin(t-.351)):
        for d in (-1,1):
            # Feathered ear tufts continue the eye contours.
            with place(d*.169,.018,.117,ry=d*.35):
                disc(MOONSTONE,0,0,0,.118,.189,.009,n=8,ratio=.84)
                faceplate(COSMOS,[(-.076,.015),(.074,.015),(0,.164)],-.058,.029,.011)
                ball(HONEY,0,0,.191,.023)
        ball('DCE4FF',0,0,.006,.276,.193,.214,3)
        blink=.955*((1+cos(t-5.498))*.5)**38
        for d in (-1,1):
            x=d*.116
            ball(MILK,x,-.131,.019,.143,.106,.139,3)
            wheel(HONEY,x,-.204,.024,.12,.012)
            if blink<.72:
                ball('=218BB9',x,-.223,.025,.098,.029,.103*(1-blink)+.003,3)
                ball('090D32',x,-.243,.028,.079,.026,.089*(1-blink)+.003,3)
            else:
                sweep(NIGHT,[(x-.072,-.243,.029),(x-.039,-.256,.061),(x+.042,-.256,.057),
                               (x+.07,-.243,.026)],[.006,.015,.013,.006])
            ball('FF9AB8',x+d*.041,-.213,-.068,.035,.011,.016)
            with place(x,-.265,.029):
                if blink<.72:
                    ball('FFFFFF',-.024,-.002,.031,.026*(1-blink))
                    ball(COLD,.027*d,-.003,-.029,.011*(1-blink))
            sweep(MILK,[(0,-.169,.129),(.068*d,-.243,.176),(.169*d,-.189,.181),
                        (.244*d,-.109,.132)],[.017,.031,.033,.011])
        faceplate(HONEY,[(-.049,-.042),(0,-.118),(.049,-.042),(0,-.01)],-.237,.089,.014)
        with place(0,-.162,.156,ry=.02):
            cut_gem(HONEY,0,0,0,.074)
            cut_gem('=1D67DB',0,-.024,0,.053)
            compass_star(FROST,(0,-.065,0),.026)
    ring(AUREATE,0,0,.249,.19,.018)
    compass_star(HONEY,(0,-.208,.237),.068,0,GLACIER)

def cascade(t,d):
    # The spring crests over a stone lip, accelerates into the fall and
    # divides into droplets below the island. Flow phase wraps at the lip.
    def point(u,offset=0):
        x=(.333+.151*u**.628)*d+.012*sin(t*2-u*8)+offset
        y=-.168-.585*(1-(1-u)**2.579)
        z=.165-.395*u*u*u+.014*cos(u*11-t*2)
        return (x,y,z)
    for k,(col,w,r) in enumerate(((LAPIS,0,.087),(SKY,-.039,.063),(GLACIER,.043,.041),
                                 (COLD,-.074,.027),(FROST,.019,.014),(COLD,-.029,.014))):
        spine=[]
        widths=[]
        for j in range(31):
            u=j/30
            x,y,z=point(u,w)
            spine.append((x,y-.013*k,z+.012*k))
            widths.append(r*(.032+.968*min(1,u*5.7))*(1-.71*u**3))
        tube(col,spine,widths,9)
    for j in range(7):
        x,y,z=point(.112+.045*cos(1.9*j),d*.026*(j-3))
        ball(GLACIER if j%2 else FROST,x,y,z+.064,.026+.012*sin(t*2+j))
    for j in range(6):
        u=(t/tau*2+j/6)%1
        x,y,z=point(u,.039*cos(j*5.97))
        r=.017*sin(pi*u)+.003
        ball(FROST,x,y-.079,z+.067,r,r,r*1.241)
    for j in range(4):
        u=(t/tau*2+j*.25)%1
        x,y,z=point(1)
        z-=.062*u
        ball(COLD,x+.039*sin(j*2.142),y,z,.011,.011,.019*(1-u)+.002)

def spring(t):
    for i in range(12):
        a=i*tau/12
        x,y=.523*cos(a),.477*sin(a)+.084
        if i in (7,8,10,11):
            continue
        disc(COSMOS,x,y,.026,.103,.14,.072,6)
        disc(MOONSTONE,x,y,.145,.079,.029,n=6)
    disc(PEACOCK,0,.085,.027,.558,.13,.528,48)
    disc('=1889EB',0,.085,.156,.538,.019,n=48)
    ring(MOONSTONE,0,.085,.17,.543,.018)
    for j in range(3):
        u=(j/3+t/tau)%1
        ring(COLD,0,.085,.178,.13+.35*u,.002+sin(pi*u)*.007)
    for d in (-1,1):
        for j in range(3):
            x=d*(.643+.064*cos(j*3.21))
            y=.235-j*.186
            with place(x,y,.019,s=.431-.104*j,ry=d*(.031+.139*j)):
                gem((ORCHID,GLACIER,COSMOS)[j],0,0,.0,.942)
                disc(MOONSTONE,0,0,.105,.236,.081,n=6)
            ball(PLASMA,x,y,.085,.028)
        cascade(t,d)
        for j in range(3):
            p=(d*(.212+.157*j),-.519+.073*j,.064)
            compass_star(FROST,p,.022+.013*cos(t+2.07*j))
    cut_gem(MOONSTONE,0,-.66,.106,.119)
    cut_gem(COSMOS,0,-.714,.108,.085)
    compass_star(FROST,(0,-.791,.139),.053,.238*sin(t))

def build(t):
    base(False,t)
    spring(t)
    with place(-.036,.103,.613+.032*sin(t),.919,rx=-PITCH):
        with place(ry=-.314+.068*sin(t+.451),rz=.137*sin(t)):
            crescent(t)
    with place(.203,-.062,.372+.043*sin(t-.458),1.036):
        owl(t)
    def orbit(a):
        return (.697*cos(a),.547*sin(a)-.081,.534+.173*sin(a)+.33*cos(a))
    comet(orbit,t+.106,PLASMA,SOLAR,.096,1.346)
    falling(t,False)
