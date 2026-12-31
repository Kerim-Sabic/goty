"""Run after art/launcher/render.py and pack.py. Inspect the actual PNG exports."""
from pathlib import Path
import unittest
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'.cache/quality/amrudin/launcher'
KEYS = ('pip','keep','compass')


def read(key,name,mode,size=1024):
    with Image.open(OUT/key/(name+'.png')) as im:
        im.load()
        if (im.format,im.mode,im.size)!=('PNG',mode,(size,size)):
            raise ValueError(f'Unexpected {key}/{name} {im.format} {im.mode} {im.size}')
        return im.copy()


def geometry(alpha):
    y,x = np.nonzero(alpha)
    # Include pixel corners, even the low-alpha resampling fringe.
    side=alpha.shape[0]
    radius=np.hypot(abs(x+.5-side/2)+.5,abs(y+.5-side/2)+.5).max()
    return radius,np.array([np.ptp(x)+1,np.ptp(y)+1])*108/side


class Launcher(unittest.TestCase):
    def test_masters(self):
        for key in KEYS:
            with self.subTest(key=key):
                self.assertTrue((OUT/key/(key+'.blend')).stat().st_size>0)
                for name in ['matte','subject','sky']:
                    a=np.asarray(read(key,name,'RGBA',1600))[:,:,3]
                    if name=='sky':
                        self.assertEqual(a.min(),255)
                    else:
                        self.assertFalse(a[[0,-1],:].any() or a[:,[0,-1]].any())
                for name in ['ios','background']:
                    rgb=np.asarray(read(key,name,'RGB'))
                    self.assertGreater(rgb.std(),10)
                    self.assertGreater(rgb[[0,-1],:,:].max(2).min(),20)

    def test_adaptive(self):
        for key in KEYS:
            for name in ['foreground','monochrome']:
                with self.subTest(key=key,layer=name):
                    im=np.asarray(read(key,name,'RGBA'))
                    a=im[:,:,3]
                    self.assertEqual((a.min(),a.max()),(0,255))
                    radius,dp=geometry(a)
                    print(f'{key} {name}  extent {dp[0]:.2f} x {dp[1]:.2f} dp  radius {radius:.2f} px')
                    self.assertLessEqual(radius,1024*33/108)
                    self.assertTrue(np.all((dp>=48)&(dp<=66)))
                    if name=='foreground':
                        solid=a>230
                    else:
                        self.assertTrue((im[:,:,:3]==255).all())
                        holes=1-(a[solid]>127).mean()
                        self.assertGreater(holes,.06)
                        self.assertLess(holes,.65)
                        for size in (24,48):
                            sample=np.asarray(Image.fromarray(a).resize((size,size),Image.Resampling.LANCZOS))
                            self.assertGreater((sample>127).mean(),.04)
                            self.assertTrue(((sample<75)&(np.asarray(Image.fromarray(solid.astype('uint8')*255)
                                            .resize((size,size),Image.Resampling.LANCZOS))>180)).any())

    def test_pip(self):
        ios=read('pip','ios','RGB')
        play=read('pip','play','RGBA',512)
        favicon=read('pip','favicon','RGB',64)
        self.assertEqual(play.info.get('srgb'),0)
        self.assertEqual(play.getchannel('A').getextrema(),(255,255))
        length=(OUT/'pip/play.png').stat().st_size
        self.assertLess(length,1024000)
        for im in (favicon,play):
            self.assertEqual(im.convert('RGB').tobytes(),ios.resize(im.size,Image.Resampling.LANCZOS).tobytes())
        splash=read('pip','splash','RGBA')
        r,d=geometry(np.asarray(splash)[:,:,3])
        self.assertLess(r,1024/3)
        self.assertEqual(splash.getchannel('A').getextrema(),(0,255))
        # Inspect the difference from the full bleed backdrop under a 30% corner radius.
        diff=abs(np.asarray(ios,dtype=int)-np.asarray(read('pip','background','RGB')))
        z=np.maximum(0,np.abs(np.arange(1024)+.5-512)-.2*1024)
        clipped=((diff.max(2)>5)&(np.hypot(z[:,None],z)>.3*1024)).sum()
        print(f'Pip splash {196*d[0]/108:.1f} px wide, Play {length} bytes, clipped pixels {clipped}')
        self.assertEqual(clipped,0)

    def test_runtime_matches_selection(self):
        folder=ROOT/'assets/identity/pip'
        for key in ['ios','background','foreground','monochrome','splash','favicon','play']:
            expected=ROOT/'store/art/play-icon.png' if key=='play' else folder/(key+'.png')
            self.assertTrue(expected.read_bytes()==(OUT/'pip'/(key+'.png')).read_bytes(),key)

    def test_proofs(self):
        for key,size in [('comparison',(1056,920)),('masters',(1280,320)),('selected',(640,224))]:
            with Image.open(OUT/(key+'.png')) as im:
                self.assertEqual(im.size,size)
                im.verify()


if __name__=='__main__':
    unittest.main(verbosity=2)
