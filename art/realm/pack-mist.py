"""Build a native-size 4 by 2 Skia sprite sheet from the eight Blender shots."""
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[2]
sheet=Image.new('RGBA',(1024,512))
for i in range(8):
    with Image.open(root/f'.cache/models/realm/mist/{i}.webp') as shot:
        assert shot.size==(512,512)
        x,y,w,h=shot.getchannel("A").getbbox()
        assert min(x,y,512-w,512-h)>3
        sheet.paste(shot.resize((256,256),Image.Resampling.LANCZOS),(i%4*256,i//4*256))
sheet.save(root/'assets/realm/atlas/mist.webp',quality=94,method=6)

