"""Render alternate skies with the original Witlands scenery. See docs/sky-cycle.md."""
import sys
from pathlib import Path
from random import Random
from math import cos, sin, pi, tau, exp, sqrt
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'art/realm'))
import bpy
import realm
import sculpt as s
import sky
import farview
from sky import H, haze, luminous, position

# Zenith, belt, horizon, lower clouds, nadir and lunar scattering.
PALETTES = {
    'cloudbreak':   ('040D32','12376B','357FB3','274B85','0B153E','6AD0FF'),
    'petalreach':   ('10092B','33266A','954477','362166','130C36','F494DD'),
    'meridian':     ('020D28','063556','126773','103455','050E26','57EEC9'),
    'emberfall':    ('0F0927','422055','AD3E4A','4F2143','190B32','FF8037'),
    'sunken-crown': ('010F30','073F69','169A9C','075373','051635','72FFF6'),
    'meadow':       ('1871CD','48BFFD','A7E8FF','BCE9FF','549DDD','FFFAC4'),
    'glacier':      ('154390','4AAEDD','CDF6FF','90CAEF','365BA1','FFFDD6'),
}
# Centre and radius in framing coordinates. Leave air between the title and the peaks.
ORBS = {
    'cloudbreak': (.724,.19,.071), 'petalreach': (.694,.185,.089),
    'meridian': (.264,.184,.064), 'emberfall': (.72,.195,.07),
    'sunken-crown': (.288,.195,.070), 'glacier': (.734,.162,.068), 'meadow': (.695,.184,.071)
}

def radiance(sc, name, width, height, sample):
    pts, colors, faces = [], [], []
    for j in range(height+1):
        for i in range(width+1):
            p, rgb = sample(i/width, j/height)
            pts.append(p)
            colors.extend((*rgb, 1))
            if i and j:
                k = len(pts)-1
                faces.append((k-width-2,k-1,k,k-width-1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pts, [], faces)
    color = mesh.color_attributes.new(name='light', domain='POINT', type='FLOAT_COLOR')
    color.data.foreach_set('color', colors)
    obj = bpy.data.objects.new(name, mesh)
    sc.collection.objects.link(obj)
    obj.visible_diffuse = obj.visible_glossy = obj.visible_shadow = False
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    attr = tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'light'
    node = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(attr.outputs[0], node.inputs[0])
    tree.links.new(node.outputs[0], tree.nodes['Material Output'].inputs[0])
    mesh.materials.append(mat)

def canopy(sc, key, day):
    x,y,r = ORBS[key]
    colours = [s.rgb(c)[:3] for c in PALETTES[key]]
    stops = list(zip([0,.185,.321,.626,1], colours))
    def sample(u,v):
        for (a,low),(b,high) in zip(stops,stops[1:]):
            if a<=v<=b:
                t = (v-a)/(b-a)
                base = sky.mix(low,high,t*t*(3-2*t))
                break
        distance = max(0, sqrt((u-x)**2+((v-y)*H)**2)-r)
        glow = (.09*exp(-distance*6)+.21*exp(-distance*35))*(2 if day else 1)
        # Wisps over the horizon with a second, higher bank of interstellar dust.
        mist = sin(88*v+sin(9*u+v*25)+2*u)**6*exp(-abs(v-.285)*20)*.027
        dust = exp(-abs(v-.025-.155*u-.034*sin(5*u))*31)
        if not day:
            glow += dust*(.025+.012*sin(147*v+sin(u*28)))
        return position(u,v,3), [(c+(glow+mist)*l)*(1-.23*(2*u-1)**4)
                                  for c,l in zip(base,colours[-1])]
    radiance(sc, 'Horizon', 190, 360, sample)
    if day:
        with s.place(*position(x,y,2.09),rx=pi/2):
            s.disc(luminous('FFFCE2',1.12),0,0,0,r,.002,n=96,edge=0)
        return
    rand = Random(302+sum(key.encode()))
    for i in range(430):
        u,v = rand.random(),rand.random()*.385
        if (u-x)**2+((v-y)*H)**2 < (r+.014)**2:
            continue
        color = luminous(rand.choice(['BCEFFF','FFF6DE','96C6FF','FFC69D']),1.23)
        if i%31==0:
            sky.star(color,*position(u,v,2.4),rand.uniform(.003,.008))
        else:
            s.ball(color,*position(u,v,2.4),rand.uniform(.00038,.00205),detail=1)
    # A sculpted, side-lit sphere. Earthshine remains on the shaded face.
    warm = key=='emberfall'
    tint = s.rgb('FFD89C' if warm else 'C6FFFC' if key in ('meridian','sunken-crown') else 'FFFAE1')[:3]
    dark = s.rgb('802C41' if warm else '25447F')[:3]
    basins = [(rand.uniform(-.82,.82),rand.uniform(-.79,.79),rand.uniform(.028,.18)) for _ in range(24)]
    def moon(u,v):
        a,b = (u-.5)*pi,(v-.5)*pi
        dx,dz,depth = sin(a)*cos(b),sin(b),cos(a)*cos(b)
        incidence = (.79*dx*(1 if x<.5 else -1)-.55*dz-.436*depth)
        lit = max(0,min(1,incidence*35+.53))
        albedo = .93+.12*incidence+.31*(1-depth)**5
        for px,pz,radius in basins:
            d = ((dx-px)**2+(dz-pz)**2)/radius**2
            if d<1.15:
                albedo *= .82 if d<.85 else 1.04
        return (x-.5+r*dx,2.09-r*depth,(.5-y)*H+r*dz), [
            albedo*(lit*c*1.19+(1-lit)*shadow)+.105*(1-depth)**6 for c,shadow in zip(tint,dark)]
    radiance(sc,'Earthshine',112,112,moon)
    if key=='meridian':
        with s.place(*position(x,y,2.24),rx=pi/2):
            for radius in [1.24,1.72]:
                s.ring(luminous('C69452'),0,0,0,r*radius,.0017,84)
            for i in range(12):
                a = tau*i/12
                s.ball(luminous('FFF2C1'),1.72*r*cos(a),1.72*r*sin(a),0,.006 if i%3==0 else .003)

def meadow(day, margins=False):
    # Windmill and a pair of hanging meadows. A second, much smaller one sits behind.
    layout = [(.881,.35,.265,-1),(.105,.437,.228,1),(.942,.627,.19,-1),(.06,.75,.22,1)]
    if margins:
        layout = [(.21,.47,.26,-1),(.803,.53,.244,1),(.356,.544,.129,-1),(.654,.455,.105,1)]
    for u,v,size,sign in layout:
        with s.place(*position(u,v,.35),size,rx=.19):
            s.disc('564870',0,0,-.56,.125,.56,.58,10,.018)
            for i in range(10):
                a = tau*i/10
                depth = .237+.132*cos(a*3)
                s.disc('675074',.42*cos(a),.398*sin(a),-depth,.04,depth,.17,6)
            s.disc('67BA50',0,0,-.05,.56,.095,.53,12,.02)
            for i in range(7):
                a = pi*i/6
                s.ball('82D64E',.45*cos(a),-.44*sin(a),.018,.134,.13,.083)
            realm.pine(.332*sign,.006,.39,2)
            realm.oak(-.256*sign,.122,.38,2)
            if margins and sign>0 and size>.2:
                realm.pine(.047,.08,.75,2)
                realm.oak(-.063,-.12,.43,2)
                realm.flag(-.289,0,.031,0,.73)
            elif size>.22:
                with s.place(.016*sign,0,.023):
                    s.disc('FFEEBF',0,0,0,.201,.473,.147,14)
                    s.disc('C6333F',0,0,.469,.224,.234,.037,14)
                    s.ball(s.GOLD,0,0,.71,.041)
                    for xx in (-.109,.109):
                        s.box('984130' if day else '!FFCC58',xx,-.163,.136,.06,.038,.105)
                    with s.place(0,-.219,.464,rx=pi/2):
                        for i in range(4):
                            with s.place(rz=i*pi/2+.581):
                                s.box('903F32',0,.229,0,.027,.46,.04)
                                s.box('FFF1D8',.049,.296,0,.083,.301,.026)
                        s.ball(s.GOLD,0,0,.067,.067)
    if margins:
        return
    for x,v,d,radius in [(.14,.308,1.31,.41),(.871,.391,.63,.42),(.03,.518,.05,.34),
                         (.985,.702,-.21,.46),(.081,.893,-.47,.56),(.8,.936,-.48,.66)]:
        sky.cloud(x,v,d,radius,haze('ECFBFF' if day else '3764AD',.34))

def render(key):
    day = key in ('glacier','meadow')
    s.materials.clear()
    sc = s.scene_setup(12)
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 4
    sc.camera.data.ortho_scale = H
    sc.camera.data.shift_y = 0
    sc.camera.location = (0,-5,0)
    sc.camera.rotation_euler = (pi/2,0,0)
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.quality = 86
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = 0
    sc.cycles.max_bounces = 2
    sc.cycles.diffuse_bounces = 1
    sc.render.resolution_x,sc.render.resolution_y = 780,1688
    page = {'petalreach':6,'meridian':7,'emberfall':3,'glacier':4,'sunken-crown':5}.get(key,0)
    sky.rng2.seed(1879*page if page>=6 else page*3991)
    sky.rng.seed(219*page if page>=6 else page*721)
    lights = [((1,.88,.73),298),((.45,.81,1),245),((.55,.78,1),84)] if day else [
        ((.31,.45,1),94),((.33,.85,1),204),((.79,.28,.76),39)]
    for name,(color,energy) in zip(('Sun','Horizon','Lake'),lights):
        lamp = bpy.data.lights[name]
        lamp.energy,lamp.color = energy,color
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.45,.66,.98,1) if day else (.038,.07,.23,1)
    # Advance the original stochastic placement stream past its daytime
    # luminaries, without submitting that geometry. Keep trees and windows still.
    if page:
        (farview.solar if page>=6 else sky.orbs)(page)
        s.data.clear()
    canopy(sc,key,day)
    if page>=6:
        (farview.spring if page==6 else farview.metropolis)()
    elif page:
        sky.clouds(page)
        sky.terrain(page)
        for x,v,size in [(.058,.414,.158),(.929,.493,.123),(.096,.695,.101),(.91,.728,.132)]:
            sky.floating(x,v,-.48,size,page)
    else:
        meadow(day)
    s.finish()
    for label,material in s.materials.items():
        if not label.startswith('Veil'):
            continue
        bs = material.node_tree.nodes['Principled BSDF']
        if day:
            if label.endswith(('346497','29689E')):
                bs.inputs['Base Color'].default_value = s.rgb('AFDFEF')
                bs.inputs['Emission Color'].default_value = s.rgb('89C4ED')
            bs.inputs['Emission Strength'].default_value *= .76
        elif label.endswith(('FFC996','FFDBA1','FFEEE1','FFA273')):
            colour = s.rgb({'petalreach':'8368B8','sunken-crown':'367DB2','emberfall':'9D5779'}[key])
            bs.inputs['Base Color'].default_value = colour
            bs.inputs['Emission Color'].default_value = colour
            bs.inputs['Emission Strength'].default_value = .24
        elif label.endswith(('EF2644','FFBA53')):
            bs.inputs['Emission Strength'].default_value *= 2.4
        elif not label.endswith(('52DADF','33B4E9','7CF9FB','CDFFFF','65F2F7')):
            bs.inputs['Emission Strength'].default_value *= .126
    dest = ROOT/'assets/horizon'
    dest.mkdir(exist_ok=True,parents=True)
    sc.render.filepath = str(dest/(key+'.webp'))
    bpy.ops.render.render(write_still=True)

def wings(key):
    """Two transparent groups, one per half. No repeated sun in the wings."""
    sc = s.scene_setup(10)
    s.materials.clear()
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 4
    sc.camera.data.ortho_scale = 1
    sc.camera.data.shift_y = 0
    sc.camera.location = (0,-5,0)
    sc.camera.rotation_euler = (pi/2,0,0)
    sc.render.image_settings.quality = 83
    sc.render.resolution_x,sc.render.resolution_y = 1120,840
    sky.rng2.seed(712)
    sky.rng.seed(137)
    if key=='cloudbreak':
        meadow(True,True)
    if key=='petalreach':
        farview.garden(.203,.465,.15,.238,1)
        farview.garden(.36,.521,.05,.128,0)
        farview.garden(.647,.442,.31,.145,0)
        farview.garden(.805,.494,.17,.222,2)
    if key=='meridian':
        for x,v in [(.25,.465),(.75,.496)]:
            for i in range(6):
                farview.spire(x-.126+i*.051,v+.028*sin(i*2),.3-i*.013,.041,.094+.018*cos(i*3),1)
            if x<.5:
                farview.viaduct(x,v+.026,.036,.363,.127,4)
            else:
                farview.spire(x,v-.063,.08,.119,.123,2)
                with s.place(*position(x,v-.042,-.33),s=.129,rx=pi/2):
                    farview.cog(s.GOLD,.422,14,.031,.67,5)
                    s.disc('!FFDA64',0,0,.04,.1,.04)
            for sign in [-1,1]:
                farview.spire(x+sign*.152,v+.004*sign,-.1,.073,.092,2)
    if key in ('emberfall','frostveil','sunken-crown'):
        p = {'emberfall':3,'frostveil':4,'sunken-crown':5}[key]
        for x,v,size in [(.173,.465,.225),(.356,.53,.109),(.82,.539,.241),(.639,.468,.136)]:
            with s.place(*position(x,v,.13),rx=.13):
                sky.floating(.5,.5,0,size,p)
                if size>.2 and p==3:
                    sky.mountain(.5,.476,-.05,.195,3,True)
                elif size>.2 and p==4:
                    for j in range(3):
                        realm.pine(.062*(j-1),-.042,.082+.038*(j%2),7)
                elif size>.2:
                    for j in range(3):
                        s.disc('FFECC5',-.051+.051*j,-.024,.0,.011,.095,n=12)
                    s.box('FBD797',0,-.024,.095,.16,.04,.021,.004)
    s.finish()
    dest = ROOT/'assets/horizon'
    dest.mkdir(exist_ok=True,parents=True)
    sc.render.filepath = str(dest/('wings-'+key+'.webp'))
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    for name in args or PALETTES:
        if name=='wings':
            for key in ['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']:
                wings(key)
        else:
            render(name)
