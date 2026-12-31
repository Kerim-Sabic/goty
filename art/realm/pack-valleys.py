"""Pack the 24 rendered valley cells. No processing of the main landmarks."""
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[2]
for page in range(3):
    sheet=Image.new("RGBA",(1024,512))
    for i in range(8):
        src=root/f'.cache/models/realm/valleys/{page*2+i//4}-{i%4}.webp'
        with Image.open(src) as im:
            assert im.size==(512,512)
            assert im.getchannel("A").getbbox()
            sheet.paste(im.resize((256,256),Image.Resampling.LANCZOS),(i%4*256,i//4*256))
    out=root/f'assets/realm/atlas/valley-{page}.webp'
    sheet.save(out,quality=95,method=6)
    print(out.name,out.stat().st_size)
