"""Test the checked-in feature and optionally the two locally rendered studies."""
import json
from math import dist
from pathlib import Path
import sys
import unittest

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'.cache/quality/amrudin/feature'
FEATURE = ROOT/'store/art/feature.png'
PROOFS = '--proofs' in sys.argv
if PROOFS:
    sys.argv.remove('--proofs')


class Feature(unittest.TestCase):
    def test_play_asset(self):
        png=FEATURE.read_bytes()
        self.assertLess(len(png),3_000_000)
        self.assertEqual(png[24:26],bytes((8,2)))  # 8 bits per channel, RGB
        with Image.open(FEATURE) as im:
            self.assertEqual((im.format,im.size,im.mode),('PNG',(1024,500),'RGB'))
            self.assertNotIn('transparency',im.info)
            self.assertFalse(im.getexif())
            self.assertFalse(im.text)
            im.load()
            for strip in [(0,0,1024,1),(0,499,1024,500),(0,0,1,500),(1023,0,1024,500)]:
                self.assertGreater(len(set(im.crop(strip).tobytes())),32)
        print(f'{len(png):,} bytes, full RGB, 1024 x 500, 24 bit')

    @unittest.skipUnless(PROOFS,'rebuild both local masters first')
    def test_master_and_sheet(self):
        with Image.open(OUT/'contact.png') as sheet, Image.open(FEATURE) as actual:
            self.assertEqual(sheet.size,(1328,1048))
            for idx,key in enumerate(['day','festival']):
                y=16+516*idx
                with Image.open(OUT/(key+'.png')) as source:
                    self.assertEqual((source.size,source.mode),((2048,1000),'RGB'))
                    full=source.resize((1024,500),Image.Resampling.LANCZOS)
                self.assertEqual(sheet.crop((16,y,1040,y+500)).tobytes(),full.tobytes())
                small=full.resize((256,125),Image.Resampling.LANCZOS)
                self.assertEqual(sheet.crop((1056,y+188,1312,y+313)).tobytes(),small.tobytes())
                if key=='day':
                    self.assertEqual(actual.tobytes(),full.tobytes())
                    with Image.open(OUT/'small.png') as proof:
                        self.assertEqual(proof.tobytes(),small.tobytes())

    @unittest.skipUnless(PROOFS,'requires Blender projection records')
    def test_staging(self):
        for key in ('day','festival'):
            data=json.loads((OUT/(key+'.json')).read_text(encoding='utf8'))
            x0,y0,x1,y1=data['bounds']
            # Local stress checks only. Play may vary crops and video overlays.
            self.assertGreater(min(x0,1024-x1,y0,500-y1),50)
            self.assertGreater(y1-y0,210)
            eyes=data['eyeL'],data['eyeR']
            nearest=min(dist(p,(512,250)) for p in eyes)
            self.assertGreater(nearest,80)
            self.assertGreater(dist(*eyes)/4,10)
            lifted,*planted=data['pawHeights']
            if key=='day':
                self.assertGreater(lifted,.08)
            self.assertLess(max(abs(p) for p in planted),.01)
            print(key,'bounds',data['bounds'],'eye spacing at 256 px',round(dist(*eyes)/4,1),
                  'px, nearest eye to center',round(nearest,1),'px, paws',data['pawHeights'])


if __name__=='__main__':
    unittest.main(verbosity=2)
