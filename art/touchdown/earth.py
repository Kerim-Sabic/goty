"""Bake the borderless relief texture from the original Natural Earth raster.
Run with py -3.12 art/touchdown/earth.py. The coordinate transform is unchanged.
"""
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from urllib.request import urlretrieve
from hashlib import sha256

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'touchdown'
CACHE = ROOT / '.cache' / 'touchdown'
CACHE.mkdir(exist_ok=True, parents=True)
OUT.mkdir(exist_ok=True, parents=True)
SOURCE = 'https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip'
src = CACHE / 'water.zip'
if not src.exists():
    urlretrieve(SOURCE, src)
assert sha256(src.read_bytes()).hexdigest() == '7e0e07089b699a3cccad98dd1b2446390d8e3f8c5006359d477a329cebcafaa9'
with ZipFile(src) as archive:
    raw = Image.open(BytesIO(archive.read('NE2_50M_SR_W/NE2_50M_SR_W.tif')))
    assert raw.size == (10800,5400)
    raster = raw.resize((4096,2048),Image.Resampling.LANCZOS)
    raw.close()

def mix(a,b,t):
    return a + (b-a)*t

def ramp(x):
    return np.clip(x,0.,1.)

# The source already has bathymetry, ice and shaded relief. Preserve each
# landform, lifting chroma for the small mobile globe and brightening shoals.
rgb = np.asarray(raster,dtype=np.float32)
r,g,b = rgb.transpose(2,0,1)
sea = ramp((b-r-31)/14)*ramp((b-g-12)/10)
def blur(x,radius):
    mask = Image.fromarray(np.uint8(ramp(x)*255))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(radius)),dtype=np.float32)/255

shelf = (1-blur(sea,12))*.74 + (1-blur(sea,3))*1.14
edge = blur(sea,1.3)
shade = np.clip((g-147)/57,-1.,1.)
dry = ramp((r-g+11)/23)
snow = ramp((b-153)/56)*ramp((r-154)/42)*ramp((34-r+b)/24)
value = (g-182)*1.30
new = []
for j in range(3):
    land = mix([75,189,90][j],[226,143,53][j],dry)+value
    land = mix(land,[220,240,250][j]+(g-230)*.65,snow)
    land += (edge-.03)*[100,85,20][j]
    ocean = [18,110,194][j] + shade*[23,71,57][j] + shelf*[12,100,57][j]
    new.append(np.clip(mix(land,ocean,sea),0,255).astype('uint8'))
earth = Image.fromarray(np.stack(new,axis=2)).filter(ImageFilter.UnsharpMask(radius=1.15,percent=72,threshold=4))
earth.save(OUT/'earth.webp',quality=91,method=6)
# A prefiltered distant level keeps bright ridges and small islands from
# sparkling as they rotate on displays without image-shader mipmaps.
overview = earth.resize((1024,512), Image.Resampling.LANCZOS)
overview.save(OUT/'overview.webp',quality=96,method=6)
earth.resize((1080,540),Image.Resampling.LANCZOS).save(CACHE/'texture.png')
print('Natural Earth',earth.size,(OUT/'earth.webp').stat().st_size,'bytes')
